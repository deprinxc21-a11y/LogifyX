import { requireAdmin, listRecords, TABLES, type StoredRecord } from '../_lib/appwrite.js';

type ApiResponse={status:(code:number)=>ApiResponse;setHeader?:(name:string,value:string)=>void;json:(body:unknown)=>void};
type BoostOrder=StoredRecord & {userId:string;kind:string;status:string;amountKobo:number;details?:Record<string,unknown>;providerOrderId?:string;createdAt?:string;updatedAt?:string};

export default async function handler(request:Request,response:ApiResponse){
 response.setHeader?.('Cache-Control','no-store, max-age=0');
 response.setHeader?.('Pragma','no-cache');
 response.setHeader?.('Vary','Authorization');
 if(request.method!=='GET'){response.status(405).json({error:'Method not allowed.'});return;}
 try{await requireAdmin(request);}catch{response.status(403).json({error:'Administrator access is required.'});return;}
 try{
  const rows=await listRecords<BoostOrder>(TABLES.providerOrders,[JSON.stringify({method:'equal',attribute:'kind',values:['smm']})]);
  const pending=rows.filter(row=>row.kind==='smm'&&['reserved','provider_pending','provider_failed','expired','cancelled'].includes(row.status))
   .sort((a,b)=>String(b.updatedAt??b.createdAt??'').localeCompare(String(a.updatedAt??a.createdAt??''))).slice(0,100)
   .map(row=>({id:row.id,userId:row.userId,status:row.status,amountKobo:Number(row.amountKobo)||0,serviceId:String(row.details?.serviceId??''),serviceName:String(row.details?.serviceName??'Boost Socials'),category:String(row.details?.category??''),quantity:Number(row.details?.quantity)||0,link:String(row.details?.link??''),providerOrderId:row.providerOrderId??null,createdAt:row.createdAt??null,updatedAt:row.updatedAt??null,failureReason:typeof (row as any).failureReason==='string'?(row as any).failureReason:null}));
  const apiKey=process.env.XCLUSIVEPLUGS_API_KEY?.trim();
  if(!apiKey){response.status(503).json({error:'XclusivePlugs provider is not configured.'});return;}
  const upstream=await fetch('https://api.xclusiveplugs.com/api/v1/boost/orders',{headers:{Accept:'application/json',Authorization:'Bearer '+apiKey},cache:'no-store',signal:AbortSignal.timeout(15000)});
  const payload:any=await upstream.json().catch(()=>null);
  if(!upstream.ok||!payload||payload.success===false){response.status(502).json({error:'Supplier Boost order history could not be loaded. Local reservations remain unchanged.'});return;}
  const supplierOrders=(Array.isArray(payload.data)?payload.data:[]).slice(0,100).map((order:any)=>({orderId:order?.order_id??null,status:order?.status??null,serviceName:order?.service_name??null,quantity:order?.quantity??null,price:order?.price??null,currency:order?.currency??'NGN',createdAt:order?.created_at??null}));
  response.status(200).json({orders:pending,supplierOrders,matchingPolicy:'Only an exact saved supplier order ID is considered a match. Matching amount, quantity and currency are displayed for manual review. No automatic capture, release, refund or retry is performed.',counts:{reserved:pending.filter(x=>x.status==='reserved').length,provider_pending:pending.filter(x=>x.status==='provider_pending').length,provider_failed:pending.filter(x=>x.status==='provider_failed').length}});
 }catch{response.status(500).json({error:'Boost Socials reconciliation queue could not be loaded.'});}
}