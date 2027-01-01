import { Users } from 'node-appwrite';
import { getAdminClient, requireAdmin } from '../_lib/appwrite.js';

type ApiResponse = { status: (code:number)=>ApiResponse; json:(body:unknown)=>void; setHeader?:(name:string,value:string)=>void };
const validEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const escapeHtml = (value:string) => value.replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch] || ch));

export default async function handler(request:Request,response:ApiResponse) {
  response.setHeader?.('Cache-Control','private, no-store, max-age=0');
  response.setHeader?.('Vary','Authorization');
  if(request.method!=='POST'){response.status(405).json({error:'Method not allowed.'});return;}
  try{
    await requireAdmin(request);
    const apiKey=process.env.RESEND_API_KEY?.trim();
    const from=process.env.RESEND_FROM_EMAIL?.trim();
    if(!apiKey||!from){response.status(503).json({error:'Resend is not fully configured. No emails were sent.'});return;}
    const sender=from.match(/<([^<>]+)>/)?.[1]??from;
    const senderDomain=sender.split('@').pop()?.toLowerCase().trim()||'';
    if(!validEmail.test(sender)||!senderDomain){response.status(503).json({error:'The configured sender address is invalid. No emails were sent.'});return;}
    const domainsResponse=await fetch('https://api.resend.com/domains',{headers:{Authorization:'Bearer '+apiKey,Accept:'application/json'},cache:'no-store',signal:AbortSignal.timeout(10000)});
    if(!domainsResponse.ok){response.status(502).json({error:'Could not verify the Resend sender domain. No emails were sent.'});return;}
    const domainsPayload:any=await domainsResponse.json().catch(()=>null);
    const domain=(Array.isArray(domainsPayload?.data)?domainsPayload.data:[]).find((item:any)=>String(item?.name??'').toLowerCase()===senderDomain);
    if(String(domain?.status??'').toLowerCase()!=='verified'){response.status(409).json({error:'The sender domain is not verified in Resend. No emails were sent.'});return;}

    const body:any=await request.json();
    const ids=Array.isArray(body?.recipientIds)?[...new Set(body.recipientIds.map((value:unknown)=>String(value).trim()).filter((value:string)=>/^[A-Za-z0-9][A-Za-z0-9._-]{0,35}$/.test(value)))] as string[]:[];
    const subject=String(body?.subject??'').trim();
    const message=String(body?.body??'').trim();
    if(!ids.length||ids.length>50){response.status(400).json({error:'Select between 1 and 50 valid customers.'});return;}
    if(!subject||subject.length>160||!message||message.length>12000){response.status(400).json({error:'Enter a subject (up to 160 characters) and message (up to 12,000 characters).'});return;}

    const usersApi=new Users(getAdminClient());
    const results:Array<{email:string;sent:boolean;providerMessageId?:string;error?:string}>=[];
    for(const id of ids){
      let email='';
      let name='Customer';
      try{
        const customer=await usersApi.get({userId:id});
        email=String(customer.email??'').trim();
        name=String(customer.name??'Customer').trim()||'Customer';
        if(!validEmail.test(email)){results.push({email:email||id,sent:false,error:'Customer has no valid email address.'});continue;}
        const order=body?.orderDetails && String(body.orderDetails.email??'').trim().toLowerCase()===email.toLowerCase() ? body.orderDetails : null;
        if(['order_received','payment_confirmed','order_processing','order_cancelled','order_delivered','wallet_debit','refund_processed'].includes(String(body?.template||'')) && !order){results.push({email,sent:false,error:'Choose a valid order belonging to this customer.'});continue;}
        const productName=Array.isArray(order?.items)?order.items.map((item:any)=>String(item?.name??'')).filter(Boolean).join(', '):'';
        const orderAmount=order ? '₦'+Math.round(Number(order.amount||0)/100).toLocaleString('en-NG') : '';
        const tokens:Record<string,string>={name,email,orderId:order?String(order.id??''):'',productName,orderAmount,orderStatus:order?String(order.status??''):'',orderDate:order?.createdAt?new Date(order.createdAt).toLocaleDateString('en-NG',{day:'numeric',month:'long',year:'numeric'}):''};
        const personalise=(value:string)=>value.replace(/\{\{\s*(name|email|orderId|productName|orderAmount|orderStatus|orderDate)\s*\}\}/gi,(_match,key:string)=>tokens[key]??'');
        const personalised=personalise(message);
        const personalisedSubject=personalise(subject);
        const html='<div style="font-family:Arial,sans-serif;max-width:640px;margin:0 auto;padding:28px;color:#172940;line-height:1.65"><div style="margin-bottom:24px;text-align:center"><img src="https://www.logifyx.xyz/logifyx-logo.svg" width="300" alt="LogifyX — Your Trusted Digital Marketplace" style="display:block;width:100%;max-width:300px;height:auto;margin:0 auto;border:0" /></div><div style="white-space:pre-wrap">'+escapeHtml(personalised)+'</div><hr style="border:0;border-top:1px solid #e7eaf0;margin:28px 0"><p style="font-size:12px;color:#788397">You are receiving this email because you have a LogifyX customer account.</p><a href="https://www.logifyx.xyz/" style="color:#9a742d">Visit LogifyX</a></div>';
        const sent=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+apiKey,'Content-Type':'application/json'},body:JSON.stringify({from,to:[email],subject:personalisedSubject,html}),signal:AbortSignal.timeout(15000)});
        const payload:any=await sent.json().catch(()=>null);
        if(!sent.ok){results.push({email,sent:false,error:String(payload?.message??payload?.error??'Resend rejected this message.')});continue;}
        results.push({email,sent:true,providerMessageId:String(payload?.id??'')});
      }catch(error){
        results.push({email:email||id,sent:false,error:error instanceof Error?error.message:'Could not send this message.'});
      }
    }
    const sent=results.filter(item=>item.sent).length;
    response.status(200).json({sent,failed:results.length-sent,results,message:sent===results.length?'All selected messages were accepted by Resend.':'The send finished with some failures. Review each recipient result.'});
  }catch(error){
    const message=error instanceof Error?error.message:'Email sending failed.';
    const code=/Administrator/.test(message)?403:/Authentication/.test(message)?401:500;
    response.status(code).json({error:code===500?'The email request could not be completed.':message});
  }
}
