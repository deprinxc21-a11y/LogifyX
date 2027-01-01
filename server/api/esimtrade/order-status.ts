import { createCipheriv, randomBytes } from 'node:crypto';
import { getRecord, requireAdmin, TABLES, updateRecord, type StoredRecord } from '../_lib/appwrite.js';

type VercelResponse = {
  status: (code: number) => VercelResponse;
  setHeader: (name: string, value: string) => void;
  json: (body: unknown) => void;
};
const BASE_URL=(process.env.ESIMTRADE_BASE_URL||'https://api.esimtrade.com/api/v1').replace(/\/+$/,'');

function encryptDelivery(value:unknown):string {
  const key=process.env.ESIM_DELIVERY_ENCRYPTION_KEY?.trim()||'';
  if(!/^[a-f0-9]{64}$/i.test(key)) throw new Error('Secure eSIM delivery is not configured.');
  const iv=randomBytes(12);
  const cipher=createCipheriv('aes-256-gcm',Buffer.from(key,'hex'),iv);
  const encrypted=Buffer.concat([cipher.update(JSON.stringify(value),'utf8'),cipher.final()]);
  return ['v1',iv.toString('base64url'),cipher.getAuthTag().toString('base64url'),encrypted.toString('base64url')].join('.');
}
function hasDelivery(data:Record<string,any>):boolean {
  return ['qrCodeUrl','shortUrl','iccid','activationCode','smdpAddress','matchingId','lpa'].some(key=>typeof data[key]==='string'&&data[key].length>0);
}

/** Admin-only supplier status sync. A reference sync also persists encrypted delivery for the customer. */
export default async function esimtradeOrderStatus(request: Request, response: VercelResponse) {
  try { await requireAdmin(request); }
  catch (error) {
    const message=error instanceof Error?error.message:'Authentication required.';
    response.status(message.includes('Administrator')?403:401).json({error:message}); return;
  }
  if(request.method!=='GET') { response.setHeader('Allow','GET'); response.status(405).json({error:'Method not allowed.'}); return; }
  const url=new URL(request.url);
  const reference=(url.searchParams.get('reference')||'').trim();
  const orderno=(url.searchParams.get('orderno')||'').trim();
  const iccid=(url.searchParams.get('iccid')||'').trim();
  if(reference) {
    if(!/^ex[a-f0-9]{32}$/i.test(reference)||orderno||iccid) { response.status(400).json({error:'Provide one valid local eSIM reference.'}); return; }
  } else if((!orderno&&!iccid)||(orderno&&iccid)||orderno.length>120||iccid.length>40||/[\r\n]/.test(orderno+iccid)) {
    response.status(400).json({error:'Provide exactly one valid orderno or iccid.'}); return;
  }
  const accessCode=process.env.ESIMTRADE_ACCESS_CODE;
  const secretKey=process.env.ESIMTRADE_SECRET_KEY;
  if(!accessCode||!secretKey) { response.status(503).json({error:'eSIM supplier connection is not configured.'}); return; }
  try {
    let local:StoredRecord|null=null;
    let lookupOrderNo=orderno;
    if(reference) {
      local=await getRecord<StoredRecord>(TABLES.providerOrders,reference);
      if(!local||local.kind!=='esim') { response.status(404).json({error:'Local eSIM order was not found.'}); return; }
      lookupOrderNo=String(local.providerOrderId||'');
      if(!lookupOrderNo) { response.status(409).json({error:'The supplier has not returned an order number for this purchase yet.'}); return; }
    }
    const query=new URLSearchParams(lookupOrderNo?{orderno:lookupOrderNo}:{iccid});
    const upstream=await fetch(BASE_URL+'/portal/orders?'+query.toString(),{
      method:'GET',headers:{'x-access-code':accessCode,'x-secret-key':secretKey,accept:'application/json'},
      signal:AbortSignal.timeout(12000),cache:'no-store',
    });
    const payload:any=await upstream.json().catch(()=>null);
    if(!upstream.ok) {
      response.status(upstream.status>=500?502:upstream.status).json({error:'Could not retrieve the eSIM supplier order status.',providerStatus:upstream.status}); return;
    }
    const data=(payload?.data&&typeof payload.data==='object')?payload.data:(payload&&typeof payload==='object'?payload:{});
    if(reference&&local) {
      const delivered=hasDelivery(data);
      const encrypted=encryptDelivery(data);
      const now=new Date().toISOString();
      await updateRecord(TABLES.providerOrders,reference,{
        ...(delivered?{status:'captured',supplierOrderStatus:'delivered'}:{}),
        deliveryCiphertext:encrypted,
        supplierStatusSyncedAt:now,
        updatedAt:now,
      });
      response.setHeader('Cache-Control','private, no-store');
      response.status(200).json({synced:true,status:delivered?'delivered':String(data.esimStatus||data.smdpStatus||'processing'),deliveryAvailable:delivered});
      return;
    }
    response.setHeader('Cache-Control','private, no-store');
    response.status(200).json({data,providerLookupMaySyncStatus:true});
  } catch(error) {
    const message=error instanceof Error?error.message:'Unable to reach the eSIM supplier order service.';
    response.status(message.includes('Secure eSIM delivery')?503:502).json({error:message});
  }
}
