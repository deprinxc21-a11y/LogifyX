import { randomUUID } from 'node:crypto';
import { getAuthenticatedUser, getRecord, getTablesDB, TABLES, updateRecord, type StoredRecord } from '../_lib/appwrite.js';

type ApiResponse = { status:(code:number)=>ApiResponse; setHeader?:(name:string,value:string)=>void; json:(body:unknown)=>void };
type PricingSettings = StoredRecord & { kind?:string; marginPercent?:number; exchangeRateOverrideNgnPerUsd?:number|null };

const OPay = { bankName:'OPay', accountName:'TIMOTHY CHISOM OGUGBUAJA', accountNumber:'6111768308' };
const BASE_URL = (process.env.ESIMTRADE_BASE_URL || 'https://api.esimtrade.com/api/v1').replace(/\/+$/, '');

async function getRate(settings:PricingSettings|null):Promise<number> {
  const override=settings?.exchangeRateOverrideNgnPerUsd;
  if(typeof override==='number' && Number.isFinite(override) && override>0) return override;
  const sources=[
    {
      url:'https://open.er-api.com/v6/latest/USD',
      parse:(data:any)=>data?.result==='success'?Number(data.rates?.NGN):NaN,
    },
    {
      url:'https://open-rates.currencyfreaks.com/rates',
      parse:(data:any)=>String(data?.base??'').toUpperCase()==='USD'?Number(data.rates?.NGN):NaN,
    },
  ];
  for(const source of sources){
    try{
      const response=await fetch(source.url,{headers:{accept:'application/json'},cache:'no-store',signal:AbortSignal.timeout(8000)});
      if(!response.ok) continue;
      const data=await response.json();
      const rate=source.parse(data);
      if(Number.isFinite(rate)&&rate>0) return rate;
    }catch{
      // Continue to the independent reference-rate source.
    }
  }
  throw new Error('The live USD/NGN reference rate is unavailable.');
}

/**
 * Creates a customer-owned OPay payment intent only. It never calls the
 * eSIMTrade order endpoint and cannot spend the supplier prepaid wallet.
 */
export default async function handler(request:Request,response:ApiResponse) {
  response.setHeader?.('Cache-Control','private, no-store, max-age=0');
  if(request.method!=='POST') {
    response.setHeader?.('Allow','POST');
    response.status(405).json({error:'Method not allowed.'});
    return;
  }
  try {
    if (request.url?.includes('/esimtrade/submit-transfer')) {
      const user=await getAuthenticatedUser(request);
      const body=await request.json() as Record<string,unknown>;
      const reference=typeof body.reference==='string'?body.reference.trim():'';
      const transferReference=typeof body.transferReference==='string'?body.transferReference.trim():'';
      if(!/^ex[a-f0-9]{32}$/i.test(reference) || transferReference.length<4 || transferReference.length>100) { response.status(400).json({error:'Enter the eSIM payment reference and valid OPay transfer reference.'}); return; }
      const order=await getRecord<StoredRecord>(TABLES.providerOrders,reference);
      if(!order || order.kind!=='esim') { response.status(404).json({error:'eSIM payment request not found.'}); return; }
      if(order.userId!==user.$id) { response.status(403).json({error:'This payment request belongs to another account.'}); return; }
      if(order.paymentStatus!=='awaiting_customer_transfer') { response.status(409).json({error:'This payment request has already been submitted or processed.'}); return; }
      const normalizedTransfer=transferReference.replace(/\s+/g,'').toLowerCase();
      const appwrite=await import('../_lib/appwrite.js');
      const [previousProviderOrders,previousOrders,previousTopups]=await Promise.all([
        appwrite.listRecords<StoredRecord>(TABLES.providerOrders),
        appwrite.listRecords<StoredRecord>(TABLES.orders),
        appwrite.listRecords<StoredRecord>(TABLES.topups),
      ]);
      const duplicateTransfer=[...previousProviderOrders.filter(row=>row.id!==reference),...previousOrders,...previousTopups].some(row=>
        String(row.transferReference??'').replace(/\s+/g,'').toLowerCase()===normalizedTransfer &&
        row.status!=='payment_rejected' && row.status!=='rejected' && row.paymentStatus!=='rejected'
      );
      if(duplicateTransfer) {
        response.status(409).json({error:'This transfer reference has already been submitted for another payment.'}); return;
      }
      const now=new Date().toISOString();
      await updateRecord(TABLES.providerOrders,reference,{status:'awaiting_verification',paymentStatus:'awaiting_verification',transferReference,transferSubmittedAt:now,updatedAt:now},undefined,{userId:user.$id,paymentStatus:'awaiting_customer_transfer'});
      response.status(200).json({submitted:true,paymentStatus:'awaiting_verification',message:'Transfer reference submitted. Your eSIM will only be ordered after LogifyX independently confirms the payment.'});
      return;
    }
    const user=await getAuthenticatedUser(request);
    const body=await request.json() as Record<string,unknown>;
    const slug=typeof body.slug==='string'?body.slug.trim():'';
    if(!slug || slug.length>180) { response.status(400).json({error:'Choose a valid eSIM package.'}); return; }

    const accessCode=process.env.ESIMTRADE_ACCESS_CODE;
    const secretKey=process.env.ESIMTRADE_SECRET_KEY;
    if(!accessCode || !secretKey) { response.status(503).json({error:'The eSIM supplier catalogue is not configured.'}); return; }

    const [plansResponse, saved] = await Promise.all([
      fetch(`${BASE_URL}/portal/plans`,{
        headers:{'x-access-code':accessCode,'x-secret-key':secretKey,accept:'application/json'},
        cache:'no-store',
        signal:AbortSignal.timeout(12000),
      }),
      getRecord<PricingSettings>(TABLES.providerOrders,'esim_pricing_settings'),
    ]);
    if(!plansResponse.ok) { response.status(502).json({error:'The eSIM supplier could not validate this package. Please try again.'}); return; }
    const payload=await plansResponse.json() as any;
    const raw=payload?.data??payload;
    const sourceGroups:any[]=Array.isArray(raw)?raw:Array.isArray(raw?.plans)?raw.plans:raw?[raw]:[];
    const plans=sourceGroups.flatMap((group:any)=>{
      if(!Array.isArray(group?.packageList)) return [group];
      const {packageList,...groupDetails}=group;
      return packageList.map((item:any)=>({...groupDetails,...item}));
    });
    const plan=plans.find((item:any)=>String(item.slug??'')===slug);
    if(!plan) { response.status(409).json({error:'This eSIM package is no longer available. Refresh the catalogue.'}); return; }

    const currency=String(plan.currencyCode??plan.currency??'').toUpperCase();
    const supplierPrice=Number(plan.price);
    if(currency!=='USD' || !Number.isFinite(supplierPrice) || supplierPrice<=0) {
      response.status(409).json({error:'A valid supplier price is not available for this package.'}); return;
    }
    const margin= saved?.kind==='esim_pricing_settings' && Number.isFinite(Number(saved.marginPercent))
      ? Math.min(99.99,Math.max(0,Number(saved.marginPercent))) : 25;
    const rate=await getRate(saved?.kind==='esim_pricing_settings'?saved:null);
    const amountNgn=Math.ceil((supplierPrice*rate)/(1-margin/100));
    const amountKobo=amountNgn*100;
    if(!Number.isSafeInteger(amountKobo) || amountKobo<=0) { response.status(500).json({error:'The package price could not be calculated safely.'}); return; }

    const reference='ex'+randomUUID().replace(/-/g,'');
    const now=new Date().toISOString();
    const record={
      id:reference,userId:user.$id,kind:'esim',status:'awaiting_customer_transfer',
      amountKobo,details:{
        planSlug:slug,planName:String(plan.name??plan.packageName??slug),
        destination:String(plan.locationName??plan.destination??plan.locationCode??''),
        locationCode:String(plan.locationCode??''),
        data:String(plan.volume??plan.data??''),
        validity:[plan.duration,plan.durationUnit].filter(Boolean).join(' '),
        supplierPriceUsd:supplierPrice,exchangeRateNgnPerUsd:rate,marginPercent:margin,
        currency:'NGN',paymentMethod:'opay_manual_transfer',
      },
      paymentStatus:'awaiting_customer_transfer',createdAt:now,updatedAt:now,
    };
    await getTablesDB().createRow({
      databaseId:'logifyx',
      tableId:TABLES.providerOrders,
      rowId:reference,
      data:{userId:user.$id,kind:'esim',status:'awaiting_customer_transfer',amountKobo,createdAt:now,updatedAt:now,payload:JSON.stringify(record)},
    });
    response.status(200).json({
      reference,amount:amountNgn,amountKobo,currency:'NGN',paymentMethod:'OPay',
      bank:OPay,paymentStatus:'awaiting_customer_transfer',
      message:'Transfer the exact amount using the OPay details. Your eSIM will not be ordered until LogifyX independently confirms your payment.',
    });
  } catch(error) {
    const message=error instanceof Error?error.message:'Unable to create the eSIM payment request.';
    const status=message.toLowerCase().includes('authentication')?401:500;
    response.status(status).json({error:status===401?'Please sign in to continue.':message});
  }
}
