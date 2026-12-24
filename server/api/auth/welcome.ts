import { getAuthenticatedUser } from '../_lib/appwrite.js';

type ApiResponse = { status:(code:number)=>ApiResponse; json:(body:unknown)=>void; setHeader?:(name:string,value:string)=>void };
const validEmail=/^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const escapeHtml=(value:string)=>value.replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]||ch));

export default async function handler(request:Request,response:ApiResponse) {
  response.setHeader?.('Cache-Control','private, no-store, max-age=0');
  response.setHeader?.('Vary','Authorization');
  if(request.method!=='POST'){response.status(405).json({error:'Method not allowed.'});return;}
  try {
    const user=await getAuthenticatedUser(request);
    const email=String(user.email??'').trim();
    const name=String(user.name??'Customer').trim()||'Customer';
    if(!validEmail.test(email)){response.status(400).json({error:'A valid account email is required.'});return;}
    const apiKey=process.env.RESEND_API_KEY?.trim();
    const from=process.env.RESEND_FROM_EMAIL?.trim();
    if(!apiKey||!from){response.status(503).json({sent:false,error:'Welcome email service is not configured.'});return;}
    const sender=from.match(/<([^<>]+)>/)?.[1]??from;
    const domain=sender.split('@').pop()?.toLowerCase().trim()||'';
    if(!validEmail.test(sender)){response.status(503).json({sent:false,error:'Configured sender address is invalid.'});return;}
    const check=await fetch('https://api.resend.com/domains',{headers:{Authorization:'Bearer '+apiKey,Accept:'application/json'},cache:'no-store',signal:AbortSignal.timeout(10000)});
    if(!check.ok){response.status(502).json({sent:false,error:'Could not verify the email sender domain.'});return;}
    const domainData:any=await check.json().catch(()=>null);
    const verified=(Array.isArray(domainData?.data)?domainData.data:[]).some((item:any)=>String(item?.name??'').toLowerCase()===domain&&String(item?.status??'').toLowerCase()==='verified');
    if(!verified){response.status(409).json({sent:false,error:'Email sender domain is not verified.'});return;}
    const safeName=escapeHtml(name);
    const html='<div style="font-family:Arial,sans-serif;max-width:640px;margin:0 auto;padding:32px;color:#172940;line-height:1.7"><div style="font-weight:800;letter-spacing:2px;color:#b58d47;font-size:20px;margin-bottom:24px">LOGIFYX</div><h1 style="font-size:25px;color:#102746">Welcome to LogifyX, '+safeName+'!</h1><p>Thank you for creating your account. Your LogifyX account is ready.</p><p>You can now explore digital products and services, manage your wallet, and track your orders from your dashboard.</p><p style="margin:28px 0"><a href="https://www.logifyx.xyz/" style="background:#102746;color:#fff;text-decoration:none;padding:12px 20px;border-radius:8px">Explore LogifyX</a></p><p>We are glad to have you with us.</p><p>— The LogifyX Team</p></div>';
    const sent=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+apiKey,'Content-Type':'application/json'},body:JSON.stringify({from,to:[email],subject:'Welcome to LogifyX — your account is ready',html}),signal:AbortSignal.timeout(15000)});
    const payload:any=await sent.json().catch(()=>null);
    if(!sent.ok){response.status(502).json({sent:false,error:String(payload?.message??payload?.error??'Resend rejected the welcome email.')});return;}
    response.status(200).json({sent:true,providerMessageId:String(payload?.id??'')});
  } catch(error) {
    const message=error instanceof Error?error.message:'Welcome email failed.';
    const code=/Authentication/.test(message)?401:500;
    response.status(code).json({sent:false,error:code===401?message:'Welcome email could not be sent.'});
  }
}
