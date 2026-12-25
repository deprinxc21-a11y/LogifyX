import { getRecord, getUserEmailById, listRecords, TABLES, updateRecord, type StoredRecord } from '../_lib/appwrite.js';

type ApiResponse = { status:(code:number)=>ApiResponse; json:(body:unknown)=>void };
type RefundOrder = StoredRecord & { userId?:string; items?:Array<{name?:string}>; amount?:number; refundRequest?:Record<string,any> };
type RetryMeta = { state?:string; attempts?:number; startedAt?:string; nextRetryAt?:string; lastError?:string };

const validEmail=/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/;
const esc=(v:string)=>v.replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]||ch));
const RETRY_LIMIT=3;
const STALE_MS=30*60*1000;
const delayFor=(attempt:number)=>attempt===1?15*60*1000:attempt===2?60*60*1000:6*60*60*1000;

async function sendEmail(to:string,from:string,key:string,subject:string,html:string,idempotencyKey:string){
 const response=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json','Idempotency-Key':idempotencyKey},body:JSON.stringify({from,to:[to],subject,html}),signal:AbortSignal.timeout(15000)});
 const payload:any=await response.json().catch(()=>null);
 if(!response.ok) throw new Error(String(payload?.message??payload?.error??'Resend rejected the notification.'));
 return String(payload?.id??'');
}

function readyForRetry(status:string,meta:RetryMeta,now:number){
 if(status==='accepted'||(Number(meta.attempts)||0)>=RETRY_LIMIT) return false;
 if(meta.state==='sending') return !!meta.startedAt&&now-Date.parse(meta.startedAt)>STALE_MS;
 if(status!==''&&status!=='pending'&&status!=='failed'&&status!=='not_configured') return false;
 return !meta.nextRetryAt||Date.parse(meta.nextRetryAt)<=now;
}

export default async function handler(request:Request,response:ApiResponse){
 if(request.method!=='GET'&&request.method!=='POST'){response.status(405).json({error:'Method not allowed.'});return;}
 const secret=process.env.CRON_SECRET?.trim();
 if(!secret){response.status(503).json({error:'CRON_SECRET is not configured. No notifications were retried.'});return;}
 if(request.headers.get('authorization')!=='Bearer '+secret){response.status(401).json({error:'Unauthorized.'});return;}
 const apiKey=process.env.RESEND_API_KEY?.trim(),from=process.env.RESEND_FROM_EMAIL?.trim();
 if(!apiKey||!from){response.status(503).json({error:'Resend is not configured. No notifications were retried.'});return;}
 const sender=from.match(/<([^<>]+)>/)?.[1]??from;
 if(!validEmail.test(sender)){response.status(503).json({error:'The configured Resend sender address is invalid.'});return;}

 const now=Date.now(),results:Array<{event:string;reference:string;status:string}>=[];
 let inspected=0;
 try{
  const ledger=await listRecords<StoredRecord>(TABLES.ledger);
  for(const row of ledger){
   if(results.length>=20) break;
   if(row.type!=='refund_request') continue;
   const status=String(row.emailStatus??'');
   const meta=(row.emailRetry??{}) as RetryMeta;
   if(!readyForRetry(status,meta,now)) continue;
   inspected++;
   const attempts=meta.state==='sending'?Math.max(1,Number(meta.attempts)||1):(Number(meta.attempts)||0)+1;
   const startedAt=new Date().toISOString();
   const claim={state:'sending',attempts,startedAt,nextRetryAt:null,lastError:''};
   try{
    await updateRecord(TABLES.ledger,row.id,{emailRetry:claim});
    const customerId=String(row.userId||row.customerId||'');
    const to=await getUserEmailById(customerId);
    if(!to) throw new Error('Customer does not have a verified email address.');
    const orderId=String(row.orderId||row.reference||'');
    const refund=row.refundRequest||{};
    const product=String(refund.product||'LogifyX order');
    const subject='We received your LogifyX refund request';
    const html='<div style="font-family:Arial,sans-serif;max-width:600px;margin:auto;color:#172940;line-height:1.6"><h2>Refund request received</h2><p>We have received your refund request and linked it to the order below. Our team will review it and update you.</p><p><b>Order:</b> '+esc(orderId)+'<br><b>Product:</b> '+esc(product)+'</p><p><b>Your reason:</b><br>'+esc(String(refund.reason||row.reason||''))+'</p><p><b>Important:</b> This confirms receipt only. It does not mean the refund has been approved or credited.</p><p><a href="https://www.logifyx.xyz/">Visit LogifyX</a></p></div>';
    await sendEmail(to,from,apiKey,subject,html,'logifyx-refund-request-'+orderId+'-'+attempts);
    await updateRecord(TABLES.ledger,row.id,{emailStatus:'accepted',emailUpdatedAt:new Date().toISOString(),emailRetry:{...claim,state:'accepted',completedAt:new Date().toISOString()}});
    results.push({event:'refund_request',reference:orderId,status:'accepted'});
   }catch(error){
    const message=error instanceof Error?error.message:'Notification retry failed.';
    const nextRetryAt=attempts<RETRY_LIMIT?new Date(Date.now()+delayFor(attempts)).toISOString():null;
    try{await updateRecord(TABLES.ledger,row.id,{emailStatus:'failed',emailUpdatedAt:new Date().toISOString(),emailRetry:{...claim,state:'failed',lastError:message.slice(0,300),nextRetryAt}});}catch{}
    results.push({event:'refund_request',reference:String(row.orderId||row.reference||row.id),status:'failed'});
   }
  }

  const orders=await listRecords<RefundOrder>(TABLES.orders);
  for(const order of orders){
   if(results.length>=20) break;
   const refund=order.refundRequest;
   if(!refund) continue;
   const events:Array<'refund_review'|'refund_payout'>=[];
   if(['approved_pending_payout','rejected','processed'].includes(String(refund.status||''))) events.push('refund_review');
   if(refund.status==='processed') events.push('refund_payout');
   for(const event of events){
    if(results.length>=20) break;
    const status=String(event==='refund_review'?refund.reviewEmailStatus??'':refund.emailStatus??'');
    const meta=((event==='refund_review'?(refund.reviewEmailRetry??{}):(refund.emailRetry??{}))) as RetryMeta;
    if(!readyForRetry(status,meta,now)) continue;
    inspected++;
    const attempts=meta.state==='sending'?Math.max(1,Number(meta.attempts)||1):(Number(meta.attempts)||0)+1;
    const startedAt=new Date().toISOString();
    const claim={state:'sending',attempts,startedAt,nextRetryAt:null,lastError:''};
    try{
     const claimedRefund={...refund,...(event==='refund_review'?{reviewEmailRetry:claim}:{emailRetry:claim})};
     await updateRecord(TABLES.orders,String(order.id),{refundRequest:claimedRefund,updatedAt:startedAt});
     const userId=String(refund.customerId||order.userId||'');
     const to=await getUserEmailById(userId);
     if(!to) throw new Error('Customer does not have a verified email address.');
     const product=(order.items||[]).map(item=>String(item?.name||'')).filter(Boolean).join(', ')||'LogifyX order';
     let subject='',message='';
     if(event==='refund_review'){
      const approved=refund.status==='approved_pending_payout'||refund.status==='processed';
      subject=approved?'Your LogifyX refund request was approved':'Update on your LogifyX refund request';
      message=approved?'Your refund request has been approved. The wallet credit will be confirmed separately after it is successfully processed.':'Your refund request was reviewed and could not be approved.';
     }else{
      subject='Your LogifyX refund has been credited';
      const amount=Number(refund.amountKobo||order.amount||0)/100;
      message='Your approved refund of '+amount.toLocaleString('en-NG',{style:'currency',currency:'NGN'})+' has been credited to your LogifyX wallet.';
     }
     const html='<div style="font-family:Arial,sans-serif;max-width:600px;margin:auto;color:#172940;line-height:1.6"><h2>'+esc(subject)+'</h2><p>'+esc(message)+'</p><p><b>Order:</b> '+esc(String(order.id))+'<br><b>Product:</b> '+esc(product)+'</p><p><a href="https://www.logifyx.xyz/">Visit LogifyX</a></p></div>';
     await sendEmail(to,from,apiKey,subject,html,'logifyx-'+event+'-'+String(order.id)+'-'+attempts);
     const done={...claim,state:'accepted',completedAt:new Date().toISOString()};
     const latest=await getRecord<RefundOrder>(TABLES.orders,String(order.id));
     const latestRefund=latest?.refundRequest||refund;
     const finalRefund={...latestRefund,...(event==='refund_review'?{reviewEmailStatus:'accepted',reviewEmailUpdatedAt:new Date().toISOString(),reviewEmailRetry:done}:{emailStatus:'accepted',emailUpdatedAt:new Date().toISOString(),emailRetry:done})};
     await updateRecord(TABLES.orders,String(order.id),{refundRequest:finalRefund,updatedAt:new Date().toISOString()});
     results.push({event,reference:String(order.id),status:'accepted'});
    }catch(error){
     const message=error instanceof Error?error.message:'Notification retry failed.';
     const nextRetryAt=attempts<RETRY_LIMIT?new Date(Date.now()+delayFor(attempts)).toISOString():null;
     const failed={...claim,state:'failed',lastError:message.slice(0,300),nextRetryAt};
     try{
      const latest=await getRecord<RefundOrder>(TABLES.orders,String(order.id));
      const latestRefund=latest?.refundRequest||refund;
      const finalRefund={...latestRefund,...(event==='refund_review'?{reviewEmailStatus:'failed',reviewEmailUpdatedAt:new Date().toISOString(),reviewEmailRetry:failed}:{emailStatus:'failed',emailUpdatedAt:new Date().toISOString(),emailRetry:failed})};
      await updateRecord(TABLES.orders,String(order.id),{refundRequest:finalRefund,updatedAt:new Date().toISOString()});
     }catch{}
     results.push({event,reference:String(order.id),status:'failed'});
    }
   }
  }
  response.status(200).json({inspected,retried:results.length,accepted:results.filter(x=>x.status==='accepted').length,failed:results.filter(x=>x.status==='failed').length,results});
 }catch(error){
  response.status(500).json({error:error instanceof Error?error.message:'Refund notification retry failed.'});
 }
}
