import { getAuthenticatedUser, getRecord, getTablesDB, DATABASE_ID, TABLES, type StoredRecord } from '../_lib/appwrite.js';

type ApiResponse = { status:(code:number)=>ApiResponse; setHeader?:(name:string,value:string)=>void; json:(body:unknown)=>void };
type Order = StoredRecord & { userId?:string; email?:string; status:string; fulfillmentStatus?:string; amount?:number; createdAt?:string; items?:Array<{name?:string}>; refundRequest?:Record<string,any> };
const escapeHtml=(value:string)=>value.replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]||ch));

export default async function handler(request:Request,response:ApiResponse){
 response.setHeader?.('Cache-Control','private, no-store, max-age=0');
 response.setHeader?.('Vary','Authorization');
 if(request.method!=='POST'){response.status(405).json({error:'Method not allowed.'});return;}
 try{
  const user=await getAuthenticatedUser(request);
  const body:any=await request.json();
  const orderId=String(body?.orderId??'').trim();
  const reason=String(body?.reason??'').trim();
  if(!/^[A-Za-z0-9._-]{1,35}$/.test(orderId)){response.status(400).json({error:'A valid order reference is required.'});return;}
  if(reason.length<10||reason.length>1000){response.status(400).json({error:'Please explain the refund request in 10–1,000 characters.'});return;}
  const order=await getRecord<Order>(TABLES.orders,orderId);
  if(!order || (order.userId!==user.$id && !(user.emailVerification===true && order.email?.toLowerCase()===String(user.email||'').toLowerCase()))){response.status(404).json({error:'Order not found for this account.'});return;}
  const status=String(order.status||'').toLowerCase();
  const fulfillment=String(order.fulfillmentStatus||'').toLowerCase();
  if(!['paid','approved_manually'].includes(String(order.paymentStatus||''))){
   response.status(409).json({error:'Payment for this order has not been confirmed, so no refund is due. If you transferred money, contact support for payment verification.'});return;
  }
  if(!(['cancelled','canceled','failed','payment_rejected'].includes(status)||['cancelled','canceled','failed','refunded'].includes(fulfillment))){
   response.status(409).json({error:'A refund request can only be submitted for an order marked cancelled or failed.'});return;
  }
  if(order.refundRequest){response.status(409).json({error:'A refund request already exists for this order.',refundRequest:order.refundRequest});return;}
  const now=new Date().toISOString();
  const requestRecord={status:'submitted',reason:reason.slice(0,1000),requestedAt:now,customerId:user.$id,customerEmail:String(user.email||order.email||'')};
  const ledgerId=('rr_'+orderId).slice(0,36);
  const db=getTablesDB();
  const tx=await db.createTransaction({ttl:60});
  try{
   await db.createRow({databaseId:DATABASE_ID,tableId:TABLES.ledger,rowId:ledgerId,data:{
    userId:user.$id,status:'pending',amount:0,createdAt:now,
    payload:JSON.stringify({id:ledgerId,userId:user.$id,type:'refund_request',entryType:'refund_request',status:'pending',amount:0,reference:orderId,orderId,customerEmail:requestRecord.customerEmail,reason:requestRecord.reason,createdAt:now,refundRequest:requestRecord})
   },transactionId:tx.$id});
   const next={...order,refundRequest:requestRecord,updatedAt:now};
   await db.updateRow({databaseId:'logifyx',tableId:TABLES.orders,rowId:orderId,data:{
    payload:JSON.stringify(next),
    ...(typeof next.userId==='string'?{userId:next.userId}:{}),
    ...(typeof next.status==='string'?{status:next.status}:{}),
    ...(typeof next.email==='string'?{email:next.email.slice(0,320)}:{}),
    ...(Number.isFinite(next.amount)?{amount:Math.trunc(Number(next.amount))}:{}),
    ...(typeof next.createdAt==='string'?{createdAt:next.createdAt}:{}),
    updatedAt:now,
   },transactionId:tx.$id});
   await db.updateTransaction({transactionId:tx.$id,commit:true});
  }catch(error){
   try{await db.updateTransaction({transactionId:tx.$id,rollback:true});}catch{}
   const latest=await getRecord<Order>(TABLES.orders,orderId);
   if(latest?.refundRequest){response.status(409).json({error:'A refund request already exists for this order.',refundRequest:latest.refundRequest});return;}
   throw error;
  }
  let emailStatus:'accepted'|'not_configured'|'failed'='not_configured';
  const email=String(user.email||order.email||'').trim();
  const apiKey=process.env.RESEND_API_KEY?.trim(),from=process.env.RESEND_FROM_EMAIL?.trim();
  if(user.emailVerification===true && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && apiKey && from){
   const product=(order.items||[]).map(item=>String(item?.name||'')).filter(Boolean).join(', ')||'LogifyX order';
   try{
    const sent=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+apiKey,'Content-Type':'application/json'},body:JSON.stringify({from,to:[email],subject:'We received your LogifyX refund request',html:`<div style="font-family:Arial,sans-serif;max-width:600px;margin:auto;color:#172940;line-height:1.6"><div style="text-align:center;margin:20px 0"><img src="https://www.logifyx.xyz/logifyx-logo.svg" alt="LogifyX" width="240" style="max-width:100%;height:auto"></div><h2>Refund request received</h2><p>We have received your refund request and linked it to the order below. Our team will review it and update you.</p><p><b>Order:</b> ${escapeHtml(orderId)}<br><b>Product:</b> ${escapeHtml(product)}<br><b>Current order status:</b> ${escapeHtml(status)}</p><p><b>Your reason:</b><br>${escapeHtml(reason)}</p><p><b>Important:</b> This email confirms receipt only. It does not mean the refund has been approved or credited.</p><p><a href="https://www.logifyx.xyz/">Visit LogifyX</a></p></div>`}),signal:AbortSignal.timeout(12000)});
    emailStatus=sent.ok?'accepted':'failed';
   }catch{emailStatus='failed';}
  }
  try{
   const current=await getRecord<StoredRecord>(TABLES.ledger,ledgerId);
   if(current) await db.updateRow({databaseId:'logifyx',tableId:TABLES.ledger,rowId:ledgerId,data:{userId:user.$id,status:'pending',amount:0,createdAt:now,payload:JSON.stringify({...current,emailStatus,emailUpdatedAt:new Date().toISOString()})}});
  }catch{/* request is safely stored even if notification history update fails */}
  response.status(201).json({submitted:true,orderId,refundRequest:requestRecord,emailStatus,message:emailStatus==='accepted'?'Your request was submitted and the confirmation email was accepted by Resend.':'Your request was submitted. Email confirmation could not be sent, but your request is safely recorded.'});
 }catch(error){
  const message=error instanceof Error?error.message:'Refund request could not be submitted.';
  const code=/Authentication required/i.test(message)?401:/conflict|already exists/i.test(message)?409:500;
  response.status(code).json({error:code===500?'Refund request could not be submitted. Please try again.':message});
 }
}
