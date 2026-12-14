import { listRecords, requireAdmin, TABLES, updateRecord, type StoredRecord } from '../_lib/appwrite.js';

type Response = { status:(code:number)=>Response; setHeader?:(name:string,value:string)=>void; json:(body:unknown)=>void };

export default async function handler(request:Request,response:Response) {
  response.setHeader?.('Cache-Control','private, no-store, max-age=0');
  try {
    const admin=await requireAdmin(request);
    if(request.method==='GET') {
      const records=await listRecords<StoredRecord>(TABLES.providerOrders);
      const orders=records.filter(row=>row.kind==='esim').sort((a,b)=>String(b.createdAt??'').localeCompare(String(a.createdAt??''))).map(row=>({
        reference:row.id,userId:row.userId,status:row.status,paymentStatus:row.paymentStatus,
        transferReference:row.transferReference,amountKobo:row.amountKobo,
        details:row.details,createdAt:row.createdAt,transferSubmittedAt:row.transferSubmittedAt,
      }));
      response.status(200).json({orders});
      return;
    }
    if(request.method!=='PATCH') {
      response.status(405).json({error:'Method not allowed.'});
      return;
    }
    const body=await request.json() as Record<string,unknown>;
    const reference=typeof body.reference==='string'?body.reference.trim():'';
    const action=body.action;
    if(!/^ex[a-f0-9]{32}$/i.test(reference) || (action!=='confirm_payment' && action!=='reject_payment')) {
      response.status(400).json({error:'A valid eSIM reference and payment action are required.'});
      return;
    }
    const row=await (await import('../_lib/appwrite.js')).getRecord<StoredRecord>(TABLES.providerOrders,reference);
    if(!row || row.kind!=='esim') { response.status(404).json({error:'eSIM payment request not found.'}); return; }
    if(row.paymentStatus!=='awaiting_verification' || !row.transferReference) {
      response.status(409).json({error:'This eSIM payment is not awaiting verification.'});
      return;
    }
    if(action==='confirm_payment' && row.transferReference){
      const normalized=row.transferReference.replace(/\s+/g,'').toLowerCase();
      const [providerOrders,orders,topups]=await Promise.all([
        listRecords<StoredRecord>(TABLES.providerOrders),
        listRecords<StoredRecord>(TABLES.orders),
        listRecords<StoredRecord>(TABLES.topups),
      ]);
      if([...providerOrders.filter(item=>item.id!==reference),...orders,...topups].some(item=>
        String(item.transferReference??'').replace(/\s+/g,'').toLowerCase()===normalized &&
        item.status!=='payment_rejected' && item.status!=='rejected' && item.paymentStatus!=='rejected'
      )){
        response.status(409).json({error:'This transfer reference is already attached to another payment.'});
        return;
      }
    }
    const now=new Date().toISOString();
    if(action==='reject_payment') {
      await updateRecord(TABLES.providerOrders,reference,{status:'payment_rejected',paymentStatus:'rejected',rejectedAt:now,rejectedBy:admin.email,updatedAt:now},undefined,{paymentStatus:'awaiting_verification',transferReference:row.transferReference});
      response.status(200).json({updated:true,paymentStatus:'rejected'});
      return;
    }
    await updateRecord(TABLES.providerOrders,reference,{status:'payment_confirmed',paymentStatus:'confirmed_manually',paidAt:now,confirmedBy:admin.email,updatedAt:now},undefined,{paymentStatus:'awaiting_verification',transferReference:row.transferReference});
    response.status(200).json({updated:true,paymentStatus:'confirmed_manually',supplierOrderCreated:false,message:'Payment marked as confirmed. No eSIMTrade order was placed and no supplier wallet funds were spent.'});
  } catch(error) {
    const message=error instanceof Error?error.message:'Unable to process eSIM payment review.';
    const status=message.includes('Administrator')?403:message.toLowerCase().includes('authentication')?401:500;
    response.status(status).json({error:status===500?'Unable to process eSIM payment review.':message});
  }
}
