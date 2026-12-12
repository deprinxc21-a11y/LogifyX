import { requireAdmin, listRecords, TABLES, type StoredRecord } from '../_lib/appwrite.js';

type ApiResponse = { status: (code:number)=>ApiResponse; setHeader?: (name:string,value:string)=>void; json:(body:unknown)=>void };
type ProviderLog = StoredRecord & { userId:string; kind:string; status:string; amountKobo:number; details?:Record<string,unknown>; providerOrderId?:string; createdAt?:string; updatedAt?:string };

export default async function handler(request:Request,response:ApiResponse) {
  response.setHeader?.('Cache-Control','no-store, max-age=0');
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
        providerOrderId:row.providerOrderId??null,createdAt:row.createdAt??null,updatedAt:row.updatedAt??null,
        hasEncryptedDelivery:typeof (row as any).deliveryCiphertext==='string',
        failureReason:typeof (row as any).failureReason==='string'?(row as any).failureReason:null,
      }));
    response.status(200).json({orders:pending,counts:{
      reserved:pending.filter(x=>x.status==='reserved').length,
      provider_pending:pending.filter(x=>x.status==='provider_pending').length,
      provider_failed:pending.filter(x=>x.status==='provider_failed').length,
    }});
  } catch {
    response.status(500).json({error:'Social Logs reconciliation queue could not be loaded.'});
  }
}
