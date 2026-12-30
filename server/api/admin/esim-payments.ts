import { createCipheriv, randomBytes } from 'node:crypto';
import { checkEsimTradeSupplierFunds } from '../_lib/supplier-alerts.js';
import { DATABASE_ID, getRecord, getTablesDB, listRecords, requireAdmin, TABLES, updateRecord, type StoredRecord } from '../_lib/appwrite.js';

type ApiResponse = { status:(code:number)=>ApiResponse; setHeader?:(name:string,value:string)=>void; json:(body:unknown)=>void };
type EsimPayment = StoredRecord & {
  kind?:string; userId?:string; status?:string; paymentStatus?:string; transferReference?:string;
  amountKobo?:number; details?:Record<string,any>; supplierOrderStatus?:string; providerOrderId?:string;
  createdAt?:string; updatedAt?:string;
};
const BASE_URL=(process.env.ESIMTRADE_BASE_URL||'https://api.esimtrade.com/api/v1').replace(/\/+$/,'');

function encryptDelivery(value:unknown):string {
  const key=process.env.ESIM_DELIVERY_ENCRYPTION_KEY?.trim()||'';
  if(!/^[a-f0-9]{64}$/i.test(key)) throw new Error('Secure eSIM delivery is not configured.');
  const iv=randomBytes(12);
  const cipher=createCipheriv('aes-256-gcm',Buffer.from(key,'hex'),iv);
  const encrypted=Buffer.concat([cipher.update(JSON.stringify(value),'utf8'),cipher.final()]);
  return ['v1',iv.toString('base64url'),cipher.getAuthTag().toString('base64url'),encrypted.toString('base64url')].join('.');
}
function hasDelivery(data:Record<string,any>):boolean {
  return ['qrCodeUrl','shortUrl','iccid','activationCode','smdpAddress','matchingId','lpa'].some(key=>typeof data[key]==='string'&&data[key].length>0);
}
function safeError(status:number,payload:any):string {
  if(status===402) return 'Supplier wallet has insufficient funds. No supplier order was placed.';
  if(status===401||status===403) return 'eSIMTrade rejected the supplier credentials or account permissions.';
  if(status===404) return 'The selected eSIM plan is no longer available.';
  if(status===409) return 'The supplier reported an idempotency conflict. Check the supplier order before retrying.';
  return typeof payload?.error==='string'?payload.error.slice(0,220):'The supplier could not complete this eSIM order.';
}

/** Atomically claim the right to submit one eSIM supplier order.
 * Competing transactions stage against the same row; Appwrite rejects the
 * stale commit so only one request can proceed to the external supplier call.
 */
async function claimSupplierOrder(reference:string,row:EsimPayment,adminEmail?:string):Promise<void> {
  const db=getTablesDB();
  const tx=await db.createTransaction({ttl:60});
  const now=new Date().toISOString();
  const next={...row,supplierOrderStatus:'submitting',supplierOrderAttemptedAt:now,
    supplierOrderAttemptedBy:adminEmail||'admin',updatedAt:now};
  const data={
    payload:JSON.stringify(next),
    ...(typeof next.userId==='string'?{userId:next.userId}:{}),
    ...(typeof next.status==='string'?{status:next.status}:{}),
    ...(typeof next.kind==='string'?{kind:next.kind}:{}),
    ...(Number.isSafeInteger(next.amountKobo)?{amountKobo:next.amountKobo}:{}),
    ...(typeof next.providerOrderId==='string'?{providerOrderId:next.providerOrderId.slice(0,100)}:{}),
    ...(typeof next.createdAt==='string'?{createdAt:next.createdAt}:{}),
    updatedAt:now,
  };
  try {
    await db.updateRow({databaseId:DATABASE_ID,tableId:TABLES.providerOrders,rowId:reference,data,transactionId:tx.$id});
    const stagedAgainst=await getRecord<EsimPayment>(TABLES.providerOrders,reference);
    if(!stagedAgainst||stagedAgainst.kind!=='esim'||stagedAgainst.paymentStatus!=='confirmed_manually'||
      stagedAgainst.supplierOrderStatus==='ordered'||stagedAgainst.supplierOrderStatus==='delivered'||
      stagedAgainst.supplierOrderStatus==='submitting'||stagedAgainst.updatedAt!==row.updatedAt) {
      throw new Error('The eSIM order changed before supplier submission could be secured. Refresh its status.');
    }
    await db.updateTransaction({transactionId:tx.$id,commit:true});
  } catch(error) {
    try { await db.updateTransaction({transactionId:tx.$id,rollback:true}); } catch {}
    throw new Error('The eSIM supplier submission could not be safely claimed. Refresh the order status before retrying.');
  }
}

async function reviewCustomerPayment(
  reference:string,row:EsimPayment,action:'confirm_payment'|'reject_payment',adminEmail:string,now:string,
):Promise<void> {
  if(row.kind!=='esim'||row.paymentStatus!=='awaiting_verification'||!row.transferReference) {
    throw new Error('This eSIM payment is not awaiting verification.');
  }
  const db=getTablesDB();
  const tx=await db.createTransaction({ttl:60});
  try {
    await updateRecord(TABLES.providerOrders,reference,action==='confirm_payment'
      ? {status:'payment_confirmed',paymentStatus:'confirmed_manually',paidAt:now,confirmedBy:adminEmail,updatedAt:now}
      : {status:'payment_rejected',paymentStatus:'rejected',rejectedAt:now,rejectedBy:adminEmail,updatedAt:now},
      tx.$id,{
        kind:'esim',userId:row.userId,status:row.status,paymentStatus:'awaiting_verification',
        transferReference:row.transferReference,updatedAt:row.updatedAt,
      });
    await db.updateTransaction({transactionId:tx.$id,commit:true});
  } catch(error) {
    try { await db.updateTransaction({transactionId:tx.$id,rollback:true}); } catch {}
    throw new Error('This eSIM payment changed during review. Refresh the queue and verify the original transfer reference.');
  }
}

async function placeSupplierOrder(reference:string,row:EsimPayment,adminEmail?:string) {
  if(process.env.VERCEL_ENV && process.env.VERCEL_ENV!=='production') throw new Error('Supplier purchases are locked outside Production.');
  if(row.paymentStatus!=='confirmed_manually') throw new Error('Confirm the customer payment in OPay before placing a supplier order.');
  if(row.supplierOrderStatus==='ordered'||row.supplierOrderStatus==='delivered') {
    return {supplierOrderCreated:true,alreadyCreated:true,supplierOrderStatus:row.supplierOrderStatus};
  }
  if(row.supplierOrderStatus==='submitting') throw new Error('A supplier order attempt is already in progress. Refresh the order before retrying.');
  const accessCode=process.env.ESIMTRADE_ACCESS_CODE;
  const secretKey=process.env.ESIMTRADE_SECRET_KEY;
  if(!accessCode||!secretKey) throw new Error('eSIMTrade supplier credentials are not configured.');
  const slug=String(row.details?.planSlug||'');
  if(!slug) throw new Error('The saved eSIM package reference is missing.');

  const authHeaders={'x-access-code':accessCode,'x-secret-key':secretKey,accept:'application/json'};
  const planResponse=await fetch(BASE_URL+'/portal/plans?slug='+encodeURIComponent(slug),{
    headers:authHeaders,cache:'no-store',signal:AbortSignal.timeout(12000),
  });
  const planPayload:any=await planResponse.json().catch(()=>null);
  if(!planResponse.ok) throw new Error('The supplier could not revalidate the selected eSIM plan.');
  const plan=planPayload?.data??planPayload;
  const currentPrice=Number(plan?.price);
  const oldPrice=Number(row.details?.supplierPriceUsd);
  if(String(plan?.slug||'')!==slug||String(plan?.currencyCode||plan?.currency||'').toUpperCase()!=='USD'||!Number.isFinite(currentPrice)||currentPrice<=0) {
    throw new Error('The selected eSIM plan or supplier price is no longer valid.');
  }
  if(Number.isFinite(oldPrice)&&currentPrice>oldPrice+0.000001) {
    throw new Error('The supplier price increased after customer checkout. Review the price difference before placing this order.');
  }
  const funds=await checkEsimTradeSupplierFunds(currentPrice,{product:String(plan?.name||row.details?.planName||slug),orderReference:reference});
  if(!funds.sufficient) {
    await updateRecord(TABLES.providerOrders,reference,{supplierOrderStatus:'blocked_insufficient_funds',supplierError:'Supplier wallet has insufficient funds.',updatedAt:new Date().toISOString()});
    throw new Error('The eSIMTrade supplier wallet cannot cover this package. No supplier order was placed.');
  }

  await claimSupplierOrder(reference,row,adminEmail);
  const body=JSON.stringify({slug,qty:1,idempotencyKey:reference});
  let upstream:globalThis.Response|null=null;
  let payload:any=null;
  let lastError:unknown=null;
  // eSIMTrade documents idempotencyKey for safe retries. A retry uses the exact same key.
  for(let attempt=0;attempt<2;attempt++) {
    try {
      upstream=await fetch(BASE_URL+'/portal/order',{
        method:'POST',headers:{...authHeaders,'Content-Type':'application/json'},body,
        cache:'no-store',signal:AbortSignal.timeout(20000),
      });
      payload=await upstream.json().catch(()=>null);
      break;
    } catch(error) {
      lastError=error;
      if(attempt===1) break;
    }
  }
  if(!upstream) {
    await updateRecord(TABLES.providerOrders,reference,{supplierOrderStatus:'unknown',supplierError:'Supplier response could not be confirmed. Retry is protected by the same idempotency key.',updatedAt:new Date().toISOString()});
    throw new Error('The supplier response could not be confirmed. The order is marked for reconciliation; do not create a new payment request.');
  }
  if(!upstream.ok) {
    const message=safeError(upstream.status,payload);
    await updateRecord(TABLES.providerOrders,reference,{
      supplierOrderStatus:upstream.status===409?'unknown':'failed',
      supplierError:message,supplierHttpStatus:upstream.status,updatedAt:new Date().toISOString(),
    });
    throw new Error(message);
  }

  const data=(payload?.data&&typeof payload.data==='object')?payload.data:(payload&&typeof payload==='object'?payload:{});
  const providerOrderId=String(data.orderNo??data.orderno??data.providerOrderId??data.esimTranNo??data.orderId??'').slice(0,100);
  const delivered=hasDelivery(data);
  const encrypted=encryptDelivery(data);
  const finishedAt=new Date().toISOString();
  await updateRecord(TABLES.providerOrders,reference,{
    status:delivered?'captured':'supplier_ordered',
    supplierOrderStatus:delivered?'delivered':'ordered',
    supplierOrderCreatedAt:finishedAt,
    supplierOrderCreatedBy:adminEmail||'admin',
    ...(providerOrderId?{providerOrderId}:{}),
    deliveryCiphertext:encrypted,
    supplierError:'',
    supplierHttpStatus:upstream.status,
    updatedAt:finishedAt,
  });
  return {supplierOrderCreated:true,supplierOrderStatus:delivered?'delivered':'ordered',providerOrderId:providerOrderId||null,deliveryAvailable:delivered};
}

export default async function handler(request:Request,response:ApiResponse) {
  response.setHeader?.('Cache-Control','private, no-store, max-age=0');
  try {
    const admin=await requireAdmin(request);
    if(request.method==='GET') {
      const records=await listRecords<EsimPayment>(TABLES.providerOrders,[JSON.stringify({method:'equal',attribute:'kind',values:['esim']})]);
      const orders=records.filter(row=>row.kind==='esim').sort((a,b)=>String(b.createdAt??'').localeCompare(String(a.createdAt??''))).map(row=>({
        reference:row.id,userId:row.userId,status:row.status,paymentStatus:row.paymentStatus,
        transferReference:row.transferReference,amountKobo:row.amountKobo,details:row.details,
        createdAt:row.createdAt,transferSubmittedAt:row.transferSubmittedAt,
        supplierOrderStatus:row.supplierOrderStatus||'not_placed',providerOrderId:row.providerOrderId||null,
        supplierError:row.supplierError||'',
      }));
      response.status(200).json({orders});
      return;
    }
    if(request.method!=='PATCH') { response.status(405).json({error:'Method not allowed.'}); return; }
    const body=await request.json() as Record<string,unknown>;
    const reference=typeof body.reference==='string'?body.reference.trim():'';
    const action=body.action;
    if(!/^ex[a-f0-9]{32}$/i.test(reference) || !['confirm_payment','reject_payment','place_supplier_order'].includes(String(action))) {
      response.status(400).json({error:'A valid eSIM reference and payment action are required.'}); return;
    }
    const row=await getRecord<EsimPayment>(TABLES.providerOrders,reference);
    if(!row||row.kind!=='esim') { response.status(404).json({error:'eSIM payment request not found.'}); return; }
    const now=new Date().toISOString();
    if(action==='reject_payment') {
      await reviewCustomerPayment(reference,row,'reject_payment',admin.email,now);
      response.status(200).json({updated:true,paymentStatus:'rejected'}); return;
    }
    if(action==='confirm_payment') {
      await reviewCustomerPayment(reference,row,'confirm_payment',admin.email,now);
      response.status(200).json({updated:true,paymentStatus:'confirmed_manually',supplierOrderCreated:false,message:'Payment confirmed. Supplier funds have not been spent; place the supplier order as a separate approved action.'}); return;
    }
    const result=await placeSupplierOrder(reference,row,admin.email);
    response.status(200).json(result);
  } catch(error) {
    const message=error instanceof Error?error.message:'Unable to process eSIM payment review.';
    const status=message.includes('Administrator')?403:message.toLowerCase().includes('authentication')?401:message.includes('locked outside Production')?403:message.includes('not configured')?503:message.includes('cannot cover')?503:message.includes('increased')||message.includes('no longer valid')?409:message.includes('already in progress')||message.includes('changed during review')?409:500;
    response.status(status).json({error:status===500?'Unable to process eSIM payment review.':message});
  }
}
