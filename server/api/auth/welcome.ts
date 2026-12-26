import { getAuthenticatedUser } from '../_lib/appwrite.js';

type ApiResponse = { status:(code:number)=>ApiResponse; json:(body:unknown)=>void; setHeader?:(name:string,value:string)=>void };
const validEmail=/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/;
const escapeHtml=(value:string)=>value.replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]||ch));

export default async function handler(request:Request,response:ApiResponse) {
  response.setHeader?.('Cache-Control','private, no-store, max-age=0');
  response.setHeader?.('Vary','Authorization');
  if(request.method!=='POST'){response.status(405).json({error:'Method not allowed.'});return;}
  let stage='authentication';
  const log=(event:string,details:Record<string,unknown>={})=>console.info('[LogifyX welcome email]',JSON.stringify({event,stage,...details}));
  try {
    const user=await getAuthenticatedUser(request);
    const email=String(user.email??'').trim();
    const name=String(user.name??'Customer').trim()||'Customer';
    log('authenticated');
    stage='configuration';
    if(!validEmail.test(email)){log('rejected_invalid_account_email');response.status(400).json({sent:false,status:'rejected',error:'A valid account email is required.'});return;}
    const apiKey=process.env.RESEND_API_KEY?.trim();
    const from=process.env.RESEND_FROM_EMAIL?.trim();
    if(!apiKey||!from){log('configuration_missing',{apiKeyPresent:Boolean(apiKey),senderPresent:Boolean(from)});response.status(503).json({sent:false,status:'not_configured',error:'Welcome email service is not configured.'});return;}
    const sender=from.match(/<([^<>]+)>/)?.[1]??from;
    const domain=sender.split('@').pop()?.toLowerCase().trim()||'';
    if(!validEmail.test(sender)){log('invalid_sender_format');response.status(503).json({sent:false,status:'configuration_error',error:'Configured sender address is invalid.'});return;}
    stage='resend_domain_lookup';
    const check=await fetch('https://api.resend.com/domains',{headers:{Authorization:'Bearer '+apiKey,Accept:'application/json'},cache:'no-store',signal:AbortSignal.timeout(10000)});
    if(!check.ok){log('domain_lookup_failed',{providerStatus:check.status});response.status(502).json({sent:false,status:'provider_check_failed',error:'Could not verify the email sender domain.'});return;}
    const domainData:any=await check.json().catch(()=>null);
    const matched=(Array.isArray(domainData?.data)?domainData.data:[]).find((item:any)=>String(item?.name??'').toLowerCase()===domain);
    const verified=String(matched?.status??'').toLowerCase()==='verified';
    if(!verified){log('sender_domain_not_verified',{senderDomainFound:Boolean(matched),senderDomainStatus:String(matched?.status??'not_found')});response.status(409).json({sent:false,status:'sender_not_verified',error:'Email sender domain is not verified.'});return;}
    stage='resend_send';
    const safeName=escapeHtml(name);
    const html='<div style="font-family:Arial,sans-serif;max-width:640px;margin:0 auto;padding:32px;color:#172940;line-height:1.7"><div style="margin-bottom:26px;text-align:center"><img src="https://www.logifyx.xyz/logifyx-logo.svg" width="320" alt="LogifyX — Your Trusted Digital Marketplace" style="display:block;width:100%;max-width:320px;height:auto;margin:0 auto;border:0" /></div><h1 style="font-size:25px;color:#102746">Welcome to LogifyX, '+safeName+'!</h1><p>Thank you for creating your account. Your LogifyX account is ready.</p><p>You can now explore digital products and services, manage your wallet, and track your orders from your dashboard.</p><p style="margin:28px 0"><a href="https://www.logifyx.xyz/" style="background:#102746;color:#fff;text-decoration:none;padding:12px 20px;border-radius:8px">Explore LogifyX</a></p><p>We are glad to have you with us.</p><p>— The LogifyX Team</p></div>';
    const sent=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+apiKey,'Content-Type':'application/json'},body:JSON.stringify({from,to:[email],subject:'Welcome to LogifyX — your account is ready',html}),signal:AbortSignal.timeout(15000)});
    const payload:any=await sent.json().catch(()=>null);
    if(!sent.ok){log('provider_rejected_send',{providerStatus:sent.status});response.status(502).json({sent:false,status:'provider_rejected',error:String(payload?.message??payload?.error??'Resend rejected the welcome email.')});return;}
    log('provider_accepted_send',{providerMessageIdPresent:Boolean(payload?.id)});
    response.status(200).json({sent:true,status:'accepted',providerMessageId:String(payload?.id??'')});
  } catch(error) {
    const message=error instanceof Error?error.message:'Welcome email failed.';
    const code=/Authentication/i.test(message)?401:500;
    log('request_failed',{errorType:error instanceof Error?error.name:'unknown'});
    response.status(code).json({sent:false,status:code===401?'unauthenticated':'failed',error:code===401?'Authentication required.':'Welcome email could not be sent.'});
  }
}
