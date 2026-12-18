import { requireAdmin, listRecords, TABLES, type StoredRecord } from '../_lib/appwrite.js';

type ApiResponse = { status: (code:number)=>ApiResponse; setHeader?: (name:string,value:string)=>void; json:(body:unknown)=>void };
type ProviderLog = StoredRecord & { userId:string; kind:string; status:string; amountKobo:number; details?:Record<string,unknown>; providerOrderId?:string; createdAt?:string; updatedAt?:string };

export default async function handler(request:Request,response:ApiResponse) {
  response.setHeader?.('Cache-Control','private, no-store, max-age=0');
  response.setHeader?.('Pragma','no-cache');
  response.setHeader?.('Vary','Authorization');
  if(request.method!=='GET'){response.status(405).json({error:'Method not allowed.'});return;}
  try { await requireAdmin(request); } catch { response.status(403).json({error:'Administrator access is required.'});return; }
  try {
    const rows=await listRecords<ProviderLog>(TABLES.providerOrders,[
      JSON.stringify({method:'equal',attribute:'kind',values:['logs']}),
    ]);
    const pending=rows.filter(row=>row.kind==='logs' && ['reserved','provider_pending','provider_failed','expired','cancelled'].includes(row.status))
      .sort((a,b)=>String(b.updatedAt??b.createdAt??'').localeCompare(String(a.updatedAt??a.createdAt??'')))
      .slice(0,100)
      .map(row=>({
        id:row.id,userId:row.userId,status:row.status,amountKobo:Number(row.amountKobo)||0,
        productName:String(row.details?.productName??'Social Media Logs'),
        categoryId:Number(row.details?.categoryId)||null,quantity:Number(row.details?.quantity)||0,
        supplierExpectedTotalKobo:Number.isFinite(Number(row.details?.supplierUnitPriceNaira)) && Number(row.details?.supplierUnitPriceNaira)>0 && Number.isSafeInteger(Number(row.details?.quantity)) && Number(row.details?.quantity)>0 ? Math.round(Number(row.details?.supplierUnitPriceNaira)*100)*Number(row.details?.quantity) : null,
        providerOrderId:row.providerOrderId??null,createdAt:row.createdAt??null,updatedAt:row.updatedAt??null,
        hasEncryptedDelivery:typeof (row as any).deliveryCiphertext==='string',
        failureReason:typeof (row as any).failureReason==='string'?(row as any).failureReason:null,
      }));
    const apiKey=process.env.XCLUSIVEPLUGS_API_KEY?.trim();
    if(!apiKey){response.status(503).json({error:'XclusivePlugs provider is not configured.'});return;}
    const upstream=await fetch('https://api.xclusiveplugs.com/api/v1/logs/orders',{method:'GET',headers:{Accept:'application/json',Authorization:'Bearer '+apiKey},cache:'no-store',signal:AbortSignal.timeout(15000)});
    let supplierPayload:any;
    try { supplierPayload=await upstream.json(); } catch { response.status(502).json({error:'Supplier order history returned an invalid response.'});return; }
    if(!upstream.ok || supplierPayload?.success===false){response.status(502).json({error:'Supplier order history could not be loaded. Local pending orders are not changed.'});return;}
    const rawSupplierOrders=Array.isArray(supplierPayload?.data)?supplierPayload.data:[];
    const supplierOrders=rawSupplierOrders.slice(0,100).map((order:any)=>({
      orderId:order?.order_id??null,status:order?.status??null,productId:order?.product_id??null,
      productName:order?.product_name??null,quantity:order?.quantity??null,
      unitPrice:order?.unit_price??null,total:order?.total??null,currency:order?.currency??'NGN',createdAt:order?.created_at??null,
    }));
    response.status(200).json({orders:pending,supplierOrders,matchingPolicy:'Supplier history does not include LogifyX customer references or delivered items. Compare candidates manually; no automatic capture, release, refund, or retry is performed.',counts:{
      reserved:pending.filter(x=>x.status==='reserved').length,
      provider_pending:pending.filter(x=>x.status==='provider_pending').length,
      provider_failed:pending.filter(x=>x.status==='provider_failed').length,
    }});
  } catch {
    response.status(500).json({error:'Social Logs reconciliation queue could not be loaded.'});
  }
}
