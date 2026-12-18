import { getAuthenticatedUser, getRecord, getTablesDB, TABLES } from '../_lib/appwrite.js';
import { captureProviderReservation, decryptLogsDelivery, encryptLogsDelivery, releaseProviderReservation, markProviderFailed, refundCapturedProviderReservation } from '../_lib/provider-wallet.js';
type ApiResponse={status:(code:number)=>ApiResponse;setHeader?:(name:string,value:string)=>void;json:(body:unknown)=>void};
const BASE='https://api.xclusiveplugs.com/api/v1';
export default async function handler(request:Request,response:ApiResponse){
 response.setHeader?.('Cache-Control','private, no-store, max-age=0');
 if(request.method!=='POST'){response.status(405).json({error:'Method not allowed.'});return;}
 let user:any;try{user=await getAuthenticatedUser(request);}catch{response.status(401).json({error:'Please sign in to check this number.'});return;}
 const body:any=await request.json().catch(()=>null);const id=String(body?.orderId||'');
 if(!/^[A-Za-z0-9_-]{16,32}$/.test(id)){response.status(400).json({error:'A valid number order reference is required.'});return;}
 const order:any=await getRecord(TABLES.providerOrders,id);
 if(!order||order.userId!==user.$id||order.kind!=='sms'){response.status(404).json({error:'Number order not found.'});return;}
 if(!order.providerOrderId){response.status(202).json({status:'pending_reconciliation',message:'The supplier order ID is not available yet.'});return;}
 // Historical SMS records without a provider are XclusivePlugs orders. Never route an unknown provider to the wrong supplier.
 const provider=String(order.details?.provider||'xclusiveplugs').toLowerCase();
 if(provider!=='xclusiveplugs'){response.status(503).json({error:'This order provider is not enabled for status checks yet. Your order remains safely recorded.'});return;}
 const apiKey=process.env.XCLUSIVEPLUGS_API_KEY?.trim();if(!apiKey){response.status(503).json({error:'This service is temporarily unavailable. Please try again later.'});return;}
 try{
  const upstreamUrl=BASE+'/numbers/orders/'+encodeURIComponent(order.providerOrderId)+'/check';
  const upstream=await fetch(upstreamUrl,{method:'POST',headers:{Accept:'application/json',Authorization:`Bearer ${apiKey}`},cache:'no-store',signal:AbortSignal.timeout(15000)});
  const raw=await upstream.text();let payload:any=null;try{payload=JSON.parse(raw);}catch{}
  if(!upstream.ok||!payload||payload.success===false){
   const providerCode=String(payload?.code||payload?.error_code||'INVALID_PROVIDER_RESPONSE').slice(0,80);
   console.error('[LogifyX SMS check upstream rejected]',{localOrderId:id,providerOrderId:order.providerOrderId,httpStatus:upstream.status,providerCode,providerMessage:String(payload?.message||payload?.error||'Non-JSON/empty response').slice(0,240)});
   response.status(502).json({code:'SMS_CHECK_UPSTREAM_ERROR',providerCode,providerStatus:upstream.status,error:`SMS check failed at the supplier (HTTP ${upstream.status}, ${providerCode}). Please try again shortly.`});return;
  }
  console.info('[LogifyX SMS check upstream response]',{localOrderId:id,providerOrderId:order.providerOrderId,httpStatus:upstream.status,providerStatus:String((payload.data??payload).status||'unknown'),hasCode:Boolean((payload.data??payload).code),charged:Boolean((payload.data??payload).charged),refunded:Boolean((payload.data??payload).refunded)});
  const result=payload.data??payload;const status=String(result.status||'waiting_for_code');const code=result.code==null?'':String(result.code);
  const prior=order.deliveryCiphertext?decryptLogsDelivery(order.deliveryCiphertext) as any:{};
  const delivery={number:String(result.number||prior?.number||''),code:code||prior?.code||null,providerOrderId:order.providerOrderId};
  const now=new Date().toISOString();
  const updated={...order,deliveryCiphertext:encryptLogsDelivery(delivery),details:{...(order.details||{}),providerStatus:status,refunded:Boolean(result.refunded),charged:Boolean(result.charged),timeLeft:Number(result.time_left)||0},updatedAt:now};
  await getTablesDB().updateRow({databaseId:'logifyx',tableId:TABLES.providerOrders,rowId:id,data:{userId:user.$id,kind:'sms',status:String(order.status),amountKobo:Number(order.amountKobo),providerOrderId:String(order.providerOrderId),payload:JSON.stringify(updated),createdAt:String(order.createdAt||now),updatedAt:now}});
  if(code || result.charged===true){await captureProviderReservation(id,order.providerOrderId);}
  if(result.refunded===true){
   const latest:any=await getRecord(TABLES.providerOrders,id);
   if(latest?.status==='captured') await refundCapturedProviderReservation(id,'Supplier confirmed the SMS activation charge was refunded.');
  } else if(!code && result.charged===false && ['expired','cancelled','canceled','refunded'].includes(status.toLowerCase())){
   const latest:any=await getRecord(TABLES.providerOrders,id);
   if(latest?.status==='provider_pending'){await markProviderFailed(id,'Supplier confirmed SMS activation ended without a charge.');await releaseProviderReservation(id,'Supplier confirmed the SMS activation expired or was cancelled without a charge.');}
  }
  response.status(200).json({orderId:id,status,number:delivery.number,code:delivery.code,charged:Boolean(result.charged),timeLeft:Number(result.time_left)||0,refunded:Boolean(result.refunded)});
 }catch(error){const detail=error instanceof Error?error.message:'Unknown SMS check failure';console.error('[LogifyX SMS check exception]',{localOrderId:id,providerOrderId:order?.providerOrderId||null,errorName:error instanceof Error?error.name:'UnknownError',message:detail.slice(0,240)});response.status(502).json({code:'SMS_CHECK_FAILED',error:'The SMS supplier check could not be completed. Please try again shortly.'});}
}
