import { getAuthenticatedUser, getRecord, getTablesDB, TABLES, type StoredRecord } from '../_lib/appwrite.js';
import { refundCapturedProviderReservation, releaseProviderReservation } from '../_lib/provider-wallet.js';

type ApiResponse={status:(code:number)=>ApiResponse;setHeader?:(name:string,value:string)=>void;json:(body:unknown)=>void};
const BASE='https://api.xclusiveplugs.com/api/v1';
type BoostOrder=StoredRecord&{userId:string;kind:string;status:string;providerOrderId?:string;amountKobo:number;details?:Record<string,unknown>};
function normalizedStatus(value:unknown){return String(value??'').trim().toLowerCase();}
function isCancelled(value:unknown){return /^(cancelled|canceled|refunded|failed)$/i.test(normalizedStatus(value));}
async function supplierRequest(path:string,method:'GET'|'POST',apiKey:string){
 const result=await fetch(BASE+path,{method,headers:{Accept:'application/json',Authorization:'Bearer '+apiKey,...(method==='POST'?{'Content-Type':'application/json'}:{})},...(method==='POST'?{body:'{}'}:{}),cache:'no-store',signal:AbortSignal.timeout(15000)});
 const payload:any=await result.json().catch(()=>null);
 if(!result.ok||!payload||payload.success===false){const code=String(payload?.code??'').toUpperCase();const error=new Error(code==='BOOST_CANCEL_UNAVAILABLE'?'This supplier order is no longer eligible for cancellation.':code==='BOOST_CANCEL_REJECTED'?'The supplier rejected the cancellation request.':'The supplier could not confirm this cancellation.');(error as any).status=result.status;throw error;}
 return payload.data??payload;
}
async function persistSupplierStatus(order:BoostOrder,status:string,extraDetails:Record<string,unknown>={}){
 const now=new Date().toISOString(),next={...order,details:{...(order.details??{}),...extraDetails,supplierStatus:status},updatedAt:now};
 const db=getTablesDB(),tx=await db.createTransaction({ttl:60});
 try{
  await db.updateRow({databaseId:'logifyx',tableId:TABLES.providerOrders,rowId:order.id,data:{userId:order.userId,kind:order.kind,status:order.status,amountKobo:Number(order.amountKobo)||0,payload:JSON.stringify(next),createdAt:String(order.createdAt??now),updatedAt:now},transactionId:tx.$id});
  const stagedAgainst=await getRecord<BoostOrder>(TABLES.providerOrders,order.id);
  if(!stagedAgainst||stagedAgainst.status!==order.status||stagedAgainst.updatedAt!==order.updatedAt){
   throw new Error('The boost order changed before supplier status could be saved.');
  }
  await db.updateTransaction({transactionId:tx.$id,commit:true});
  return next;
 }catch(error){
  try{await db.updateTransaction({transactionId:tx.$id,rollback:true});}catch{/* transaction may already be closed */}
  const latest=await getRecord<BoostOrder>(TABLES.providerOrders,order.id);
  if(latest&&latest.status===order.status&&latest.details?.supplierStatus===status&&latest.details?.cancelRequestedAt){
   return latest;
  }
  throw error;
 }
}
/** Refund/release only after the supplier confirms the cancellation outcome. */
export default async function handler(request:Request,response:ApiResponse){
 response.setHeader?.('Cache-Control','private, no-store, max-age=0');response.setHeader?.('Pragma','no-cache');response.setHeader?.('Vary','Authorization');
 if(request.method!=='POST'){response.status(405).json({error:'Method not allowed.'});return;}
 try{
  const user=await getAuthenticatedUser(request),body:any=await request.json().catch(()=>null);
  const id=String(body?.orderId??''),action=body?.action==='check'?'check':'cancel';
  if(!/^[A-Za-z0-9_-]{12,35}$/.test(id)){response.status(400).json({error:'A valid order reference is required.'});return;}
  const order=await getRecord<BoostOrder>(TABLES.providerOrders,id);
  if(!order||order.userId!==user.$id||order.kind!=='smm'){response.status(404).json({error:'Boost order not found.'});return;}
  if(order.status==='refunded'||order.status==='released'){response.status(200).json({status:'cancelled',refunded:true,message:'The reserved amount has already been returned to your LogifyX wallet.'});return;}
  if(!['provider_pending','captured'].includes(order.status)||!order.providerOrderId){response.status(409).json({error:'This order is not in a state that can be cancelled online. Contact support for assistance.'});return;}
  const apiKey=process.env.XCLUSIVEPLUGS_API_KEY?.trim();if(!apiKey){response.status(503).json({error:'The supplier cancellation service is temporarily unavailable.'});return;}
  let supplier:any;
  if(action==='check'){
   if(!order.details?.cancelRequestedAt){response.status(409).json({error:'No cancellation request is awaiting confirmation.'});return;}
   supplier=await supplierRequest('/boost/orders/'+encodeURIComponent(order.providerOrderId)+'/check','POST',apiKey);
  }else{
   if(order.details?.cancelRequestedAt){response.status(202).json({status:'cancel_pending',refunded:false,message:'A cancellation request is already awaiting supplier confirmation. Check its status before retrying; your wallet reservation remains held.'});return;}
   const current=await supplierRequest('/boost/orders/'+encodeURIComponent(order.providerOrderId),'GET',apiKey);
   const currentStatus=normalizedStatus(current.status),progress=Number(current.progress);
   const stillPending=/^(pending|queued|awaiting)$/i.test(currentStatus),deliveryNotStarted=!Number.isFinite(progress)||progress<=0;
   if(current.cancel!==true||!stillPending||!deliveryNotStarted){response.status(409).json({error:'This order can only be cancelled before the supplier starts delivery.'});return;}
   supplier=await supplierRequest('/boost/orders/'+encodeURIComponent(order.providerOrderId)+'/cancel','POST',apiKey);
  }
  const status=normalizedStatus(supplier.status||supplier.data?.status||'');
  if(!status){response.status(502).json({error:'The supplier response did not include a cancellation status. No wallet refund was issued.'});return;}
  if(isCancelled(status)){
   const confirmed=action==='check'?supplier:await supplierRequest('/boost/orders/'+encodeURIComponent(order.providerOrderId)+'/check','POST',apiKey);
   const confirmedStatus=normalizedStatus(confirmed.status||'');
   if(isCancelled(confirmedStatus)){
    if(order.status==='captured') await refundCapturedProviderReservation(id,'Supplier confirmed Boost Socials cancellation; customer wallet refunded.');
    else await releaseProviderReservation(id,'Supplier confirmed Boost Socials cancellation before completion.');
    response.status(200).json({status:'cancelled',refunded:true,message:'The supplier confirmed cancellation. The full order amount has been returned to your LogifyX wallet.'});return;
   }
   await persistSupplierStatus(order,confirmedStatus||status,{cancelRequestedAt:order.details?.cancelRequestedAt||new Date().toISOString()});
   response.status(202).json({status:confirmedStatus||status,refunded:false,message:'Cancellation is still being confirmed. Your reserved wallet amount remains held until confirmation.'});return;
  }
  await persistSupplierStatus(order,status,action==='cancel'?{cancelRequestedAt:new Date().toISOString()}:{});
  response.status(202).json({status,refunded:false,message:'Cancellation request submitted. The supplier has not confirmed cancellation yet; funds remain reserved.'});
 }catch(error){const message=error instanceof Error?error.message:'',status=Number((error as any)?.status),authentication=message.toLowerCase().includes('authentication');response.status(status>=400&&status<500?409:authentication?401:502).json({error:authentication?'Please sign in to continue.':'The cancellation could not be confirmed. Please try again later.'});}
}