import { getAuthenticatedUser, getRecord, TABLES } from '../_lib/appwrite.js';

type ApiResponse = { status:(code:number)=>ApiResponse; setHeader?:(name:string,value:string)=>void; json:(body:unknown)=>void };
const BASE='https://api.xclusiveplugs.com/api/v1';

/** Return the authoritative customer-facing retail quote without placing an order. */
export default async function handler(request:Request,response:ApiResponse) {
  response.setHeader?.('Cache-Control','private, no-store, max-age=0');
  if(request.method!=='GET'){response.status(405).json({error:'Method not allowed.'});return;}
  try {
    await getAuthenticatedUser(request);
    const url=new URL(request.url, 'https://logifyx.invalid');
    const serviceId=url.searchParams.get('serviceId')?.trim()??'';
    const quantity=Number(url.searchParams.get('quantity'));
    if(!serviceId||serviceId.length>50||!Number.isSafeInteger(quantity)||quantity<1){
      response.status(400).json({error:'Choose a valid boost service and quantity.'});return;
    }
    const apiKey=process.env.XCLUSIVEPLUGS_API_KEY?.trim();
    if(!apiKey){response.status(503).json({error:'Boost Socials pricing is temporarily unavailable.'});return;}
    const upstream=await fetch(BASE+'/boost/services/'+encodeURIComponent(serviceId),{
      headers:{Accept:'application/json',Authorization:'Bearer '+apiKey},
      cache:'no-store',signal:AbortSignal.timeout(12000),
    });
    const payload:any=await upstream.json().catch(()=>null);
    if(!upstream.ok||!payload||payload.success===false){
      response.status(409).json({error:'This boost service is no longer available. Refresh the catalogue.'});return;
    }
    const service=payload.data??payload;
    const rate=Number(service.rate_per_1000);
    const min=Number(service.min??1),max=Number(service.max??Number.MAX_SAFE_INTEGER);
    if(String(service.service_id??serviceId)!==serviceId||!Number.isFinite(rate)||rate<=0||
       String(service.currency??'NGN').toUpperCase()!=='NGN'||quantity<min||quantity>max){
      response.status(409).json({error:'The selected service price or quantity limits have changed. Refresh and try again.'});return;
    }
    const supplierCostKobo=Math.round(rate*quantity/1000*100);
    const savedMargin=await getRecord<any>(TABLES.providerOrders,'pc_margin_boost').catch(()=>null);
    const marginPercent=savedMargin?.scope==='boost_margin'?Number(savedMargin.marginPercent):NaN;
    if(!Number.isFinite(marginPercent)||marginPercent<0||marginPercent>99.99)throw new Error('Pricing is temporarily unavailable.');
    const amountKobo=Math.ceil(supplierCostKobo/(1-marginPercent/100));
    if(!Number.isSafeInteger(amountKobo)||amountKobo<=0)throw new Error('Pricing is temporarily unavailable.');
    response.status(200).json({serviceId,serviceName:String(service.service_name??''),quantity,amountNaira:amountKobo/100,currency:'NGN'});
  } catch(error) {
    const message=error instanceof Error?error.message:'Could not confirm the boost price.';
    const auth=message.toLowerCase().includes('authentication');
    response.status(auth?401:500).json({error:auth?'Please sign in to continue.':'Could not confirm the boost price. Please try again.'});
  }
}
