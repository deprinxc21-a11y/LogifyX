import { createRecord, getAdminAlertEmails, getRecord, TABLES, updateRecord } from './appwrite.js';

type Supplier = 'XclusivePlugs' | 'eSIMTrade';
type AlertContext = { product?:string; orderReference?:string };
type WalletCheck = { sufficient:boolean; balance:number; required:number; shortfall:number; currency:'NGN'|'USD'; alertSent:boolean };
const XCLUSIVE_BASE='https://api.xclusiveplugs.com/api/v1';
const ESIM_BASE=(process.env.ESIMTRADE_BASE_URL||'https://api.esimtrade.com/api/v1').replace(/\/+$/,'');

function html(value:string){return value.replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]||char));}
function money(value:number,currency:'NGN'|'USD'){return new Intl.NumberFormat('en-US',{style:'currency',currency,minimumFractionDigits:2,maximumFractionDigits:2}).format(value);}

async function sendAlert(supplier:Supplier,balance:number,required:number,currency:'NGN'|'USD',context:AlertContext):Promise<boolean>{
  const apiKey=process.env.RESEND_API_KEY?.trim();
  const from=process.env.RESEND_FROM_EMAIL?.trim();
  const recipients=getAdminAlertEmails();
  if(!recipients.length) return false;
  if(!apiKey||!from){console.error('[LogifyX supplier alert] RESEND_API_KEY or RESEND_FROM_EMAIL is not configured.');return false;}
  const day=new Date().toISOString().slice(0,10);
  const alertId='swa_'+(supplier==='XclusivePlugs'?'xclusive':'esim')+'_'+day.replace(/-/g,'');
  const existing=await getRecord(TABLES.providerOrders,alertId);
  if(existing?.status==='email_sent') return true;
  if(existing && ['sending','email_failed'].includes(String(existing.status)) && Date.now()-new Date(String(existing.updatedAt||existing.createdAt||0)).getTime()<5*60*1000) return false;
  const now=new Date().toISOString();
  const record={id:alertId,userId:'admin',kind:'supplier_wallet_alert',status:'sending',supplier,balance,required,shortfall:Math.max(0,required-balance),currency,product:String(context.product||'Not specified').slice(0,180),orderReference:String(context.orderReference||'Not available').slice(0,100),createdAt:now,updatedAt:now};
  if(existing) await updateRecord(TABLES.providerOrders,alertId,record);
  else {
    try{await createRecord(TABLES.providerOrders,alertId,record);}
    catch{
      const raced=await getRecord(TABLES.providerOrders,alertId);
      if(raced?.status==='email_sent'||raced?.status==='sending') return raced?.status==='email_sent';
      if(!raced) throw new Error('Supplier alert could not be queued.');
      await updateRecord(TABLES.providerOrders,alertId,record);
    }
  }
  const subject='LogifyX supplier wallet is insufficient — '+supplier;
  const rows=[
    ['Supplier',supplier],
    ['Current wallet balance',money(balance,currency)],
    ['Required supplier amount',money(required,currency)],
    ['Shortfall',money(Math.max(0,required-balance),currency)],
    ['Product / service',String(context.product||'Not specified')],
    ['Order reference',String(context.orderReference||'Not available')],
    ['Detected at',now],
  ];
  const body=rows.map(([label,value])=>'<tr><td style="padding:8px;border-bottom:1px solid #e5e7eb;color:#64748b">'+html(label)+'</td><td style="padding:8px;border-bottom:1px solid #e5e7eb;font-weight:600">'+html(value)+'</td></tr>').join('');
  try{
    const response=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+apiKey,'Content-Type':'application/json'},body:JSON.stringify({from,to:recipients,subject,html:'<div style="font-family:Arial,sans-serif;max-width:620px;margin:auto;color:#172940"><h2>Supplier wallet insufficient</h2><p>LogifyX blocked a supplier order because the supplier wallet could not cover the required cost.</p><table style="width:100%;border-collapse:collapse">'+body+'</table><p style="margin-top:18px;color:#64748b">No supplier purchase was submitted for this blocked attempt.</p></div>'}),signal:AbortSignal.timeout(10000)});
    if(!response.ok){
      const providerBody:any=await response.json().catch(()=>null);
      const providerMessage=String(providerBody?.message||providerBody?.error||'No provider error message returned.').replace(/[\\r\\n\\t]+/g,' ').slice(0,240);
      const providerName=String(providerBody?.name||'unknown').slice(0,80);
      throw new Error('Resend HTTP '+response.status+' ('+providerName+'): '+providerMessage);
    }
    await updateRecord(TABLES.providerOrders,alertId,{status:'email_sent',emailSentAt:new Date().toISOString(),updatedAt:new Date().toISOString()});
    return true;
  }catch(error){
    await updateRecord(TABLES.providerOrders,alertId,{status:'email_failed',emailError:'Email delivery failed.',updatedAt:new Date().toISOString()}).catch(()=>undefined);
    console.error('[LogifyX supplier alert] Email delivery failed:',error);
    return false;
  }
}

export async function checkXclusiveSupplierFunds(requiredKobo:number,context:AlertContext={}):Promise<WalletCheck>{
  const apiKey=process.env.XCLUSIVEPLUGS_API_KEY?.trim();
  if(!apiKey) throw new Error('XclusivePlugs supplier wallet is not configured.');
  if(!Number.isSafeInteger(requiredKobo)||requiredKobo<=0) throw new Error('Invalid supplier amount.');
  const response=await fetch(XCLUSIVE_BASE+'/wallet',{headers:{Accept:'application/json',Authorization:'Bearer '+apiKey},cache:'no-store',signal:AbortSignal.timeout(10000)});
  const payload:any=await response.json().catch(()=>null);
  if(!response.ok||!payload||payload.success===false) throw new Error('Could not verify XclusivePlugs supplier wallet balance. The order was not submitted.');
  const balanceNaira=Number((payload.data??payload).balance);
  if(!Number.isFinite(balanceNaira)||balanceNaira<0) throw new Error('XclusivePlugs returned an invalid wallet balance. The order was not submitted.');
  const balanceKobo=Math.round(balanceNaira*100);
  const sufficient=balanceKobo>=requiredKobo;
  const alertSent=sufficient?false:await sendAlert('XclusivePlugs',balanceKobo/100,requiredKobo/100,'NGN',context);
  return {sufficient,balance:balanceKobo/100,required:requiredKobo/100,shortfall:Math.max(0,requiredKobo-balanceKobo)/100,currency:'NGN',alertSent};
}

export async function checkEsimTradeSupplierFunds(requiredUsd:number,context:AlertContext={}):Promise<WalletCheck>{
  const accessCode=process.env.ESIMTRADE_ACCESS_CODE?.trim();
  const secretKey=process.env.ESIMTRADE_SECRET_KEY?.trim();
  if(!accessCode||!secretKey) throw new Error('eSIMTrade supplier wallet is not configured.');
  if(!Number.isFinite(requiredUsd)||requiredUsd<=0) throw new Error('Invalid eSIM supplier amount.');
  const response=await fetch(ESIM_BASE+'/portal/balance',{headers:{'x-access-code':accessCode,'x-secret-key':secretKey,accept:'application/json'},cache:'no-store',signal:AbortSignal.timeout(10000)});
  const payload:any=await response.json().catch(()=>null);
  if(!response.ok||!payload||payload.success===false) throw new Error('Could not verify eSIMTrade supplier wallet balance. The order was not submitted.');
  const data=payload.data??payload;
  const balance=Number(data.walletBalanceUsd??data.balance);
  if(!Number.isFinite(balance)||balance<0) throw new Error('eSIMTrade returned an invalid wallet balance. The order was not submitted.');
  const sufficient=balance>=requiredUsd;
  const alertSent=sufficient?false:await sendAlert('eSIMTrade',balance,requiredUsd,'USD',context);
  return {sufficient,balance,required:requiredUsd,shortfall:Math.max(0,requiredUsd-balance),currency:'USD',alertSent};
}
