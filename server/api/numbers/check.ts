import { getAuthenticatedUser, getRecord, TABLES } from '../_lib/appwrite.js';
import { captureProviderReservation, decryptLogsDelivery, encryptLogsDelivery, releaseProviderReservation, markProviderFailed, refundCapturedProviderReservation, saveSmsPendingState } from '../_lib/provider-wallet.js';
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
 if(provider==='surepluglogs'){
  // Read-only documented SurePlugLogs status lookup. No set-status calls and
  // no wallet capture/release/refund until billing semantics are verified.
  const apiKey=process.env.SUREPLUGLOGS_API_KEY?.trim();
  if(!apiKey){response.status(503).json({error:'This number order status service is temporarily unavailable.'});return;}
  try{
   const statusUrl=new URL('https://surepluglogs.com/api/v1/status');
   statusUrl.searchParams.set('api_key',apiKey);
   statusUrl.searchParams.set('id',String(order.providerOrderId));
   const upstream=await fetch(statusUrl,{method:'GET',headers:{Accept:'application/json'},cache:'no-store',signal:AbortSignal.timeout(15000)});
   const raw=await upstream.text();let payload:any=null;try{payload=JSON.parse(raw)}catch{payload=raw.trim();}
   if(!upstream.ok||payload==null||/^(BAD_KEY|NO_ACTIVATION|ERROR)$/i.test(String(payload))){
    response.status(502).json({code:'SUREPLUGLOGS_STATUS_UNVERIFIED',error:'The Server 2 supplier status could not be verified. Your order remains safely recorded.'});return;
   }
   const data=typeof payload==='object'?(payload.data??payload.result??payload):{};
   const token=typeof payload==='string'?payload:String(data.status??data.result??data.message??'');
   const sms=token.match(/^STATUS_OK\\s*:\\s*(.+)$/i);
   const code=String(data.code??(sms?sms[1]:'')).trim();
   const number=String(data.number??data.phone??'').trim();
   const status=token||'pending';
   const prior=order.deliveryCiphertext?decryptLogsDelivery(order.deliveryCiphertext) as any:{};
   const delivery={number:number||String(prior?.number||''),code:code||prior?.code||null,providerOrderId:String(order.providerOrderId)};
   await saveSmsPendingState(id,{
    deliveryCiphertext:encryptLogsDelivery(delivery),
    details:{provider:'surepluglogs',serverId:2,providerStatus:status,supplierStatusCheckedAt:new Date().toISOString(),supplierChargeState:'unverified'}
   });
   // Do not infer billing from status/code. Keep the existing wallet state held.
   response.status(200).json({orderId:id,status,number:delivery.number||null,code:delivery.code,charged:null,timeLeft:Number(data.time_left)||0,refunded:null,serverId:2});
   return;
  }catch(error){
   console.error('[LogifyX SurePlugLogs SMS check]',{localOrderId:id,errorName:error instanceof Error?error.name:'UnknownError'});
   response.status(502).json({code:'SUREPLUGLOGS_STATUS_FAILED',error:'The Server 2 supplier status could not be checked. Your order remains safely recorded.'});return;
  }
 }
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
  await saveSmsPendingState(id,{deliveryCiphertext:encryptLogsDelivery(delivery),details:{providerStatus:status,refunded:Boolean(result.refunded),charged:Boolean(result.charged),timeLeft:Number(result.time_left)||0,...(order.details?.cancelConfirmationPending===true?{cancelConfirmationPending:false}: {})}});
  if(code || result.charged===true){await captureProviderReservation(id,order.providerOrderId);}
  const latest:any=await getRecord(TABLES.providerOrders,id);
  if(result.refunded===true){
   if(latest?.status==='captured') await refundCapturedProviderReservation(id,'Supplier confirmed the SMS activation charge was refunded.');
   else if(latest?.status==='provider_pending'){
    await markProviderFailed(id,'Supplier confirmed the SMS activation charge was refunded before code delivery.');
    await releaseProviderReservation(id,'Supplier confirmed the SMS activation was refunded without a code.');
   }
  } else if(!code && result.charged===false && ['expired','cancelled','canceled','refunded'].includes(status.toLowerCase())){
   if(latest?.status==='provider_pending'){
    await markProviderFailed(id,'Supplier confirmed SMS activation ended without a charge.');
    await releaseProviderReservation(id,'Supplier confirmed the SMS activation expired or was cancelled without a charge.');
   }
  }
  response.status(200).json({orderId:id,status,number:delivery.number,code:delivery.code,charged:Boolean(result.charged),timeLeft:Number(result.time_left)||0,refunded:Boolean(result.refunded)});
 }catch(error){const detail=error instanceof Error?error.message:'Unknown SMS check failure';console.error('[LogifyX SMS check exception]',{localOrderId:id,providerOrderId:order?.providerOrderId||null,errorName:error instanceof Error?error.name:'UnknownError',message:detail.slice(0,240)});response.status(502).json({code:'SMS_CHECK_FAILED',error:'The SMS supplier check could not be completed. Please try again shortly.'});}
}
