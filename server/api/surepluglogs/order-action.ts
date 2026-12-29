import { requireAdmin, listRecords, TABLES, type StoredRecord } from '../_lib/appwrite.js';
import { decryptLogsDelivery, markProviderFailed, releaseProviderReservation, refundCapturedProviderReservation } from '../_lib/provider-wallet.js';

type Res={status:(code:number)=>Res;setHeader?:(name:string,value:string)=>void;json:(body:unknown)=>void};
type Local=StoredRecord&{userId:string;kind:string;status:string;amountKobo:number;providerOrderId?:string;deliveryCiphertext?:string;details?:Record<string,unknown>};
const BASE='https://surepluglogs.com/api/v1';
const terminal=(s:string)=>/^(STATUS_CANCEL|ACCESS_CANCEL|STATUS_CANCELLED|CANCELLED|CANCELED|REFUNDED|EXPIRED)$/i.test(s.trim());
function parse(raw:string){
 const text=raw.trim();let value:any;
 try{value=JSON.parse(text)}catch{value=text}
 if(typeof value==='string'){const token=value.trim();const sms=token.match(/^STATUS_OK\s*:\s*(.+)$/i);return {token:sms?'STATUS_OK':token,data:sms?{code:sms[1].trim()}:{}};}
 const data=value?.data??value?.result??value;
 if(typeof data==='string'){const token=data.trim();const sms=token.match(/^STATUS_OK\s*:\s*(.+)$/i);return {token:sms?'STATUS_OK':token,data:sms?{code:sms[1].trim()}:{}};}
 if(data&&typeof data==='object'){
  const token=String(data.status??data.result??data.message??'').trim();
  const code=data.code==null?'':String(data.code);
  const number=String(data.number??data.phone??'');
  return {token,data:{...data,code,number}};
 }
 return {token:'',data:{}};
}
async function call(action:'status'|'set-status',key:string,id:string,status?:string){
 const url=new URL(BASE+'/'+action);url.searchParams.set('api_key',key);url.searchParams.set('id',id);
 if(status)url.searchParams.set('status',status);
 const r=await fetch(url,{method:'GET',headers:{accept:'application/json'},cache:'no-store',signal:AbortSignal.timeout(15000)});
 const raw=await r.text();const parsed=parse(raw);
 if(!r.ok||!parsed.token||/^(BAD_KEY|NO_ACTIVATION|ERROR)$/i.test(parsed.token))throw Object.assign(new Error('SurePlugLogs status request failed.'),{httpStatus:r.status,providerToken:parsed.token||'INVALID_RESPONSE'});
 return parsed;
}
export default async function handler(request:Request,response:Res){
 response.setHeader?.('Cache-Control','private, no-store, max-age=0');response.setHeader?.('Pragma','no-cache');response.setHeader?.('Vary','Authorization');
 try{await requireAdmin(request)}catch{response.status(403).json({error:'Administrator access is required.'});return}
 if(request.method!=='GET'&&request.method!=='POST'){response.status(405).json({error:'Method not allowed.'});return}
 if(request.method==='POST'){response.status(503).json({code:'SERVER_2_MUTATIONS_DISABLED',error:'SurePlugLogs cancellation and refund actions remain disabled until the provider confirms their exact response and settlement contract. No supplier action or customer wallet change was made.'});return}
 const url=new URL(request.url);const body:any=request.method==='POST'?await request.json().catch(()=>null):null;
 const activationId=String(request.method==='GET'?url.searchParams.get('id')??'':body?.id??'').trim();
 if(request.method==='GET'&&!url.searchParams.get('id')){try{const rows=await listRecords<Local>(TABLES.providerOrders);const orders=rows.filter(row=>row.kind==='sms'&&row.details?.provider==='surepluglogs').map(row=>({order_id:row.providerOrderId||row.id,provider:'surepluglogs',localOrderId:row.id,customerId:row.userId,localStatus:row.status,amountKobo:row.amountKobo,serviceName:row.details?.serviceName??null,countryName:row.details?.countryName??null,createdAt:row.createdAt??null,codePresent:Boolean(row.deliveryCiphertext)}));response.status(200).json({orders});return;}catch{response.status(502).json({error:'SurePlugLogs customer orders could not be loaded.'});return}}
 if(!/^[A-Za-z0-9_-]{1,100}$/.test(activationId)){response.status(400).json({error:'A valid SurePlugLogs activation ID is required.'});return}
 const key=process.env.SUREPLUGLOGS_API_KEY?.trim();if(!key){response.status(503).json({error:'SurePlugLogs is not configured.'});return}
 try{
  const rows=await listRecords<Local>(TABLES.providerOrders);
  const local=rows.find(row=>row.kind==='sms'&&row.details?.provider==='surepluglogs'&&row.providerOrderId===activationId)??null;
  let delivery:any={};
  if(local?.deliveryCiphertext){try{delivery=decryptLogsDelivery(local.deliveryCiphertext) as any}catch{delivery={unverified:true}}}
  const current=await call('status',key,activationId);
  const currentStatus=current.token;
  const hasCode=Boolean(current.data.code||/^STATUS_OK\s*:/i.test(currentStatus)||delivery.code||delivery.unverified);
  if(request.method==='GET'){
   response.status(200).json({order:{order_id:activationId,provider:'surepluglogs',status:currentStatus,number:current.data.number||delivery.number||null,codePresent:hasCode,localOrderId:local?.id??null,customerId:local?.userId??null,localStatus:local?.status??null,amountKobo:local?.amountKobo??null,serviceName:local?.details?.serviceName??null,countryName:local?.details?.countryName??null,customerRefundAvailable:Boolean(local&&!hasCode&&terminal(currentStatus)&&['captured','provider_pending','provider_failed','released','refunded'].includes(local.status))}});
   return;
  }
  const action=String(body?.action??'');
  if(action!=='cancel'&&action!=='refund'){response.status(400).json({error:'Choose cancel or refund.'});return}
  if(!local){response.status(409).json({error:'No matching LogifyX customer wallet order was found. No refund was issued.'});return}
  if(hasCode){response.status(409).json({error:'An SMS code is present or delivery could not be verified. Cancellation and refund are blocked.'});return}
  if(['released','refunded'].includes(local.status)){response.status(200).json({status:'cancelled',refunded:true,alreadyRefunded:true,message:'The customer wallet has already been credited. No second credit was made.'});return}
  if(action==='cancel'&&!terminal(currentStatus)){
   // SurePlugLogs documents status=8 as the cancellation/refund request.
   const requested=await call('set-status',key,activationId,'8');
   if(!/^(ACCESS_CANCEL|STATUS_CANCEL|CANCELLED|CANCELED|REFUNDED)$/i.test(requested.token)){
    response.status(202).json({status:'cancel_pending',refunded:false,providerStatus:requested.token,message:'The supplier has not explicitly confirmed cancellation. Customer funds remain unchanged.'});return;
   }
  }
  const verified=await call('status',key,activationId);
  if(!terminal(verified.token)||verified.data.code||/^STATUS_OK\s*:/i.test(verified.token)){
   response.status(202).json({status:verified.token||'pending',refunded:false,message:'Supplier cancellation is not confirmed by the activation status check. Customer funds remain unchanged.'});return;
  }
  if(local.status==='captured')await refundCapturedProviderReservation(local.id,'SurePlugLogs confirmed cancellation/refund for activation '+activationId+'.');
  else if(['provider_pending','provider_failed'].includes(local.status)){
   if(local.status==='provider_pending')await markProviderFailed(local.id,'SurePlugLogs confirmed cancellation/refund for activation '+activationId+'.');
   await releaseProviderReservation(local.id,'SurePlugLogs confirmed cancellation/refund without SMS delivery.');
  }else{response.status(409).json({error:'The LogifyX wallet record is not in a refundable state. No credit was made.'});return}
  response.status(200).json({status:verified.token,refunded:true,message:'SurePlugLogs status confirms cancellation. The customer wallet has been credited exactly once.'});
 }catch(error:any){
  console.error('[LogifyX SurePlugLogs admin order action]',{activationId,httpStatus:error?.httpStatus,providerToken:error?.providerToken,errorName:error instanceof Error?error.name:'UnknownError'});
  response.status(error?.httpStatus>=400&&error?.httpStatus<500?409:502).json({error:'SurePlugLogs order status could not be verified. No unconfirmed refund was issued.'});
 }
}
