import { getAuthenticatedUser, getRecord, getTablesDB, TABLES } from '../_lib/appwrite.js';
import { checkXclusiveSupplierFunds } from '../_lib/supplier-alerts.js';
import { reserveProviderOrder, markProviderPending, markProviderFailed, releaseProviderReservation } from '../_lib/provider-wallet.js';

type ApiResponse={status:(code:number)=>ApiResponse;setHeader?:(name:string,value:string)=>void;json:(body:unknown)=>void};
const BASE='https://api.xclusiveplugs.com/api/v1';
const keyPattern=/^[A-Za-z0-9_-]{16,32}$/;
const BOOST_SERVER_ID=1;

/** Persist the supplier's accepted order ID immediately so order history can
 * reconcile status and capture/release the wallet reservation later. */
async function persistAcceptedBoostOrder(id:string,providerOrderId:string,supplierStatus:string){
 const current=await getRecord<any>(TABLES.providerOrders,id);
 if(!current||current.kind!=='smm'||current.status!=='provider_pending') throw new Error('Boost reservation changed before supplier receipt could be saved.');
 const now=new Date().toISOString();
 const next={...current,providerOrderId,details:{...(current.details??{}),supplierStatus},updatedAt:now};
 const db=getTablesDB(),tx=await db.createTransaction({ttl:60});
 try{
  await db.updateRow({databaseId:'logifyx',tableId:TABLES.providerOrders,rowId:id,data:{userId:current.userId,kind:current.kind,status:current.status,amountKobo:Number(current.amountKobo)||0,providerOrderId,payload:JSON.stringify(next),createdAt:String(current.createdAt??now),updatedAt:now},transactionId:tx.$id});
  const staged=await getRecord<any>(TABLES.providerOrders,id);
  if(!staged||staged.status!=='provider_pending'||staged.updatedAt!==current.updatedAt) throw new Error('Boost order changed while saving supplier receipt.');
  await db.updateTransaction({transactionId:tx.$id,commit:true});
 }catch(error){
  try{await db.updateTransaction({transactionId:tx.$id,rollback:true});}catch{}
  const latest=await getRecord<any>(TABLES.providerOrders,id);
  if(latest?.providerOrderId===providerOrderId) return;
  throw error;
 }
}

export default async function handler(request:Request,response:ApiResponse){
 response.setHeader?.('Cache-Control','private, no-store, max-age=0');
 response.setHeader?.('Pragma','no-cache');
 response.setHeader?.('Vary','Authorization');
 if(request.method!=='POST'){response.status(405).json({error:'Method not allowed.'});return;}
 let user:any;
 try{user=await getAuthenticatedUser(request);}catch{response.status(401).json({error:'Please sign in before placing a boost order.'});return;}
 const body:any=await request.json().catch(()=>null);
 const serviceId=String(body?.serviceId??'').trim();
 const link=String(body?.link??'').trim();
 const quantity=Number(body?.quantity);
 const idempotencyKey=String(body?.idempotencyKey??'');
 if(!serviceId||serviceId.length>50||!/^https:\/\//i.test(link)||link.length>2048||!Number.isSafeInteger(quantity)||quantity<1||!keyPattern.test(idempotencyKey)){
  response.status(400).json({error:'Select a valid boost service, public link and quantity.'});return;
 }
 const apiKey=process.env.XCLUSIVEPLUGS_API_KEY?.trim();
 if(!apiKey){response.status(503).json({error:'Boost Socials purchasing is not configured.'});return;}
 const headers={Accept:'application/json',Authorization:'Bearer '+apiKey};
 let dispatched=false;
 try{
  const quoteResponse=await fetch(BASE+'/boost/services/'+encodeURIComponent(serviceId),{headers,cache:'no-store',signal:AbortSignal.timeout(15000)});
  const quotePayload:any=await quoteResponse.json().catch(()=>null);
  if(!quoteResponse.ok||!quotePayload||quotePayload.success===false){response.status(409).json({error:'This boost service is no longer available. Refresh the catalogue and try again.'});return;}
  const service=quotePayload.data??quotePayload;
  const min=Number(service.min??1),max=Number(service.max??Number.MAX_SAFE_INTEGER);
  const rate=Number(service.rate_per_1000);
  if(String(service.service_id??serviceId)!==serviceId||!Number.isFinite(rate)||rate<=0||String(service.currency??'NGN').toUpperCase()!=='NGN'||quantity<min||quantity>max){
   response.status(409).json({error:'The selected service price or quantity limits have changed. Refresh and try again.'});return;
  }
  const supplierCostKobo=Math.round(rate*quantity/1000*100);
  const savedMargin=await getRecord<any>(TABLES.providerOrders,'pc_margin_boost').catch(()=>null);
  const marginPercent=savedMargin?.scope==='boost_margin'?Number(savedMargin.marginPercent):35;
  if(!Number.isFinite(marginPercent)||marginPercent<0||marginPercent>99.99){response.status(503).json({error:'Boost Socials pricing is not configured yet. Please try again later.'});return;}
  const amountKobo=Math.ceil(supplierCostKobo*(1+marginPercent/100));
  if(!Number.isSafeInteger(supplierCostKobo)||supplierCostKobo<=0||!Number.isSafeInteger(amountKobo)||amountKobo<=0)throw new Error('Invalid supplier or retail price.');
  const grossProfitKobo=amountKobo-supplierCostKobo;
  const supplierFunds=await checkXclusiveSupplierFunds(supplierCostKobo,{product:String(service.service_name??serviceId),orderReference:idempotencyKey});
  if(!supplierFunds.sufficient){response.status(503).json({code:'SUPPLIER_INSUFFICIENT_FUNDS',reason:'SUPPLIER_INSUFFICIENT_FUNDS',error:'This service is temporarily unavailable. Your LogifyX wallet has not been charged. Please try again shortly.'});return;}
  await reserveProviderOrder({id:idempotencyKey,userId:user.$id,kind:'smm',amountKobo,details:{serviceId,serviceName:String(service.service_name??''),category:String(service.category??''),link,quantity,supplierRatePerThousand:rate,supplierCostKobo,marginPercent,grossProfitKobo,currency:'NGN'}});
  if(!await markProviderPending(idempotencyKey)){
   response.status(202).json({orderId:idempotencyKey,status:'pending_reconciliation',message:'This boost order is already being processed. Check order history; do not submit it again.'});return;
  }
  dispatched=true;
  const supplierRequest={server_id:BOOST_SERVER_ID,service_id:serviceId,link,quantity,idempotency_key:idempotencyKey};
  let upstream:Response;
  try{
   upstream=await fetch(BASE+'/boost/orders',{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify(supplierRequest),cache:'no-store',signal:AbortSignal.timeout(25000)});
  }catch(error){
   response.status(202).json({orderId:idempotencyKey,status:'pending_reconciliation',message:'The supplier response is not yet confirmed. Your wallet amount remains reserved; do not retry.'});return;
  }
  const rawSupplierBody=await upstream.text().catch(()=> '');
  let payload:any=null;
  try{payload=rawSupplierBody?JSON.parse(rawSupplierBody):null;}catch{}
  if(!upstream.ok||!payload||payload.success===false){
   const code=String(payload?.code??'').toUpperCase();
   if(upstream.status>=400&&upstream.status<500&&['VALIDATION_FAILED','BOOST_SERVICE_NOT_FOUND','BOOST_QUANTITY_REQUIRED','BOOST_QUANTITY_OUT_OF_RANGE','BOOST_LINK_REQUIRED'].includes(code)){
    await markProviderFailed(idempotencyKey,'Supplier explicitly rejected the boost before purchase.');
    await releaseProviderReservation(idempotencyKey,'Supplier confirmed the boost order was not placed.');
    response.status(409).json({error:'The supplier rejected this order before purchase. Your reserved wallet amount has been returned.'});return;
   }
   response.status(202).json({orderId:idempotencyKey,status:'pending_reconciliation',message:'The supplier outcome is uncertain. Your wallet amount remains reserved; do not retry.'});return;
  }
  const order=payload.data??payload;
  const providerOrderId=String(order.order_id??'');
  const charged=Number(order.price);
  const chargedKobo=Number.isFinite(charged)?Math.round(charged*100):-1;
  if(providerOrderId) await persistAcceptedBoostOrder(idempotencyKey,providerOrderId,String(order.status??'pending'));
  if(!providerOrderId||!Number.isSafeInteger(chargedKobo)||chargedKobo!==supplierCostKobo||String(order.currency??'NGN').toUpperCase()!=='NGN'){
   response.status(202).json({orderId:idempotencyKey,status:'pending_reconciliation',message:'The supplier accepted the order but its receipt needs reconciliation. Your reserved balance remains held.'});return;
  }
  response.status(201).json({order:{id:idempotencyKey,providerOrderId,status:String(order.status??'pending'),serviceName:String(order.service_name??service.service_name??''),link:String(order.link??link),quantity,amountKobo,currency:'NGN',createdAt:order.created_at??new Date().toISOString()},walletStatus:'reserved',message:'Your payment is reserved until the supplier confirms completion.'});
 }catch(error){
  console.error('[LogifyX Boost Socials purchase]', error);
  const detail:any=error||{};
  if(!dispatched && (detail.code==='LOW_BALANCE' || /insufficient wallet/i.test(String(detail.message||'')))){response.status(402).json({code:'LOW_BALANCE',reason:'LOW_BALANCE',error:'Insufficient wallet balance.',balanceKobo:Number(detail.balanceKobo)||0,requiredKobo:Number(detail.requiredKobo)||0,balanceNaira:(Number(detail.balanceKobo)||0)/100,requiredNaira:(Number(detail.requiredKobo)||0)/100});return;}
  response.status(dispatched?202:500).json({code:dispatched?'PENDING_RECONCILIATION':'BOOST_PURCHASE_FAILED',error:dispatched?'The supplier outcome is being reconciled. Do not retry this boost order.':(detail.message||'Could not prepare boost checkout.')});
 }
}
