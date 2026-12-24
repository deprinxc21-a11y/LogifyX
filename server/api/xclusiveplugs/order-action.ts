import { requireAdmin, listRecords, TABLES, type StoredRecord } from '../_lib/appwrite.js';
import { decryptLogsDelivery, markProviderFailed, releaseProviderReservation, refundCapturedProviderReservation } from '../_lib/provider-wallet.js';

type Res = { status:(code:number)=>Res; setHeader?:(name:string,value:string)=>void; json:(body:unknown)=>void };
type LocalOrder = StoredRecord & { userId:string; kind:string; status:string; amountKobo:number; providerOrderId?:string; deliveryCiphertext?:string; details?:Record<string,unknown> };
const BASE='https://api.xclusiveplugs.com/api/v1';
const cancelled=(s:unknown)=>/^(cancelled|canceled|refunded|expired)$/i.test(String(s??'').trim());
function unwrap(payload:any){let value=payload?.data??payload; if(Array.isArray(value)) value=value.find(x=>x&&typeof x==='object'); if(value&&typeof value==='object'&&(value.order||value.details)) value=value.order??value.details; return value&&typeof value==='object'?value:null;}
async function supplierCall(path:string,method:'GET'|'POST',key:string){const r=await fetch(BASE+path,{method,headers:{Accept:'application/json',Authorization:'Bearer '+key,...(method==='POST'?{'Content-Type':'application/json'}:{})},...(method==='POST'?{body:'{}'}:{}),cache:'no-store',signal:AbortSignal.timeout(15000)});const raw=await r.text();let p:any=null;try{p=JSON.parse(raw)}catch{}if(!r.ok||!p||p.success===false)throw Object.assign(new Error('Supplier request failed.'),{httpStatus:r.status,providerCode:String(p?.code??'INVALID_RESPONSE')});const data=unwrap(p);if(!data)throw new Error('Supplier returned no order details.');return data;}
export default async function handler(request:Request,response:Res){
 response.setHeader?.('Cache-Control','private, no-store, max-age=0');response.setHeader?.('Pragma','no-cache');response.setHeader?.('Vary','Authorization');
 try{await requireAdmin(request)}catch{response.status(403).json({error:'Administrator access is required.'});return}
 if(request.method!=='GET'&&request.method!=='POST'){response.status(405).json({error:'Method not allowed.'});return}
 const url=new URL(request.url),kind=(request.method==='GET'?url.searchParams.get('kind'):null)??'';
 const body:any=request.method==='POST'?await request.json().catch(()=>null):null;
 const actualKind=request.method==='POST'?String(body?.kind??''):kind;
 const id=(request.method==='GET'?url.searchParams.get('id'):body?.id)?.trim();
 if(!['sms','smm'].includes(actualKind)||!id||id.length>100||!/^[A-Za-z0-9_-]+$/.test(id)){response.status(400).json({error:'A valid order type and supplier order ID are required.'});return}
 const key=process.env.XCLUSIVEPLUGS_API_KEY?.trim();if(!key){response.status(503).json({error:'XclusivePlugs provider is not configured.'});return}
 const root=actualKind==='sms'?'/numbers/orders/':'/boost/orders/',path=root+encodeURIComponent(id);
 try{
  let supplier:any=await supplierCall(path,'GET',key);
  let supplierStatus=String(supplier.status??'unknown').toLowerCase();
  const records=await listRecords<LocalOrder>(TABLES.providerOrders);
  const local=records.find(row=>row.providerOrderId===id&&row.kind===(actualKind==='sms'?'sms':'smm'))??null;
  let hasCode=actualKind==='sms'&&Boolean(supplier.code);
  if(local?.deliveryCiphertext){try{const delivery:any=decryptLogsDelivery(local.deliveryCiphertext);hasCode=Boolean(delivery?.code)}catch{hasCode=true}}
  if(request.method==='GET'){
   response.status(200).json({order:{order_id:String(supplier.order_id??id),kind:actualKind,status:supplier.status??null,service_name:supplier.service_name??supplier.serviceName??supplier.details?.serviceName??null,country_name:supplier.country_name??supplier.countryName??null,price:supplier.price??null,currency:supplier.currency??'NGN',quantity:supplier.quantity??null,category:supplier.category??null,progress:supplier.progress??null,remains:supplier.remains??null,cancel:supplier.cancel===true,refunded:supplier.refunded===true,created_at:supplier.created_at??null,customerOrderId:local?.id??null,customerId:local?.userId??null,customerEmail:local?.details?.email??null,localStatus:local?.status??null,customerRefundAvailable:Boolean(local&&!hasCode&&cancelled(supplierStatus)&&['captured','provider_pending','provider_failed','cancelled','expired','released','refunded'].includes(local.status)),codePresent:hasCode}});
   return;
  }
  const action=String(body?.action??'');
  if(!['cancel','refund'].includes(action)){response.status(400).json({error:'Choose cancel or refund.'});return}
  if(!local){response.status(409).json({error:'No matching LogifyX customer wallet order was found for this supplier reference. No refund was issued.'});return}
  if(hasCode){response.status(409).json({error:'An SMS code has been received or delivery could not be verified. Refund is blocked.'});return}
  if(action==='cancel'){
   if(!cancelled(supplierStatus)){
    if(actualKind==='smm'&&(supplier.cancel!==true||Number(supplier.progress)>0)){response.status(409).json({error:'The supplier has started delivery or does not allow cancellation. No refund was issued.'});return}
    if(/^(completed|complete|delivered|success|successful)$/i.test(supplierStatus)&&actualKind==='sms'){response.status(409).json({error:'This SMS order is already completed. Supplier cancellation is unavailable; no refund was issued.'});return}
    await supplierCall(path+'/cancel','POST',key);
    supplier=await supplierCall(path+'/check','POST',key);
    supplierStatus=String(supplier.status??'').toLowerCase();
   }
  }
  if(!cancelled(supplierStatus)){response.status(202).json({status:supplierStatus,refunded:false,message:'Supplier has not confirmed cancellation. Customer funds remain unchanged.'});return}
  if(local.status==='refunded'||local.status==='released'){response.status(200).json({status:'cancelled',refunded:true,alreadyRefunded:true,message:'The customer reservation has already been returned. No second credit was made.'});return}
  if(local.status==='captured') await refundCapturedProviderReservation(local.id,'Admin refund after supplier-confirmed cancellation of order '+id+'.');
  else if(['provider_pending','provider_failed','cancelled','expired'].includes(local.status)){
   if(local.status==='provider_pending') await markProviderFailed(local.id,'Supplier confirmed cancellation of order '+id+'.');
   await releaseProviderReservation(local.id,'Admin processed wallet return after supplier-confirmed cancellation of order '+id+'.');
  }else{response.status(409).json({error:'The LogifyX order is not in a refundable wallet state. No credit was made.'});return}
  response.status(200).json({status:'cancelled',refunded:true,message:'Supplier cancellation is confirmed and the customer wallet has been credited exactly once.'});
 }catch(error){const e:any=error;console.error('[LogifyX admin supplier order action]',{kind:actualKind,orderId:id,httpStatus:e?.httpStatus,providerCode:e?.providerCode,message:error instanceof Error?error.message:'unknown'});response.status(e?.httpStatus>=400&&e?.httpStatus<500?409:502).json({error:'Order details or cancellation could not be verified with the supplier. No unconfirmed refund was issued.'})}
}
