import { createDecipheriv } from 'node:crypto';
import { getAuthenticatedUser, listRecords, TABLES, type StoredRecord } from '../_lib/appwrite.js';

type ApiResponse = { status:(code:number)=>ApiResponse; setHeader?:(name:string,value:string)=>void; json:(body:unknown)=>void };
type EsimOrder = StoredRecord & {
  userId:string;
  kind:string;
  status:string;
  amountKobo?:number;
  details?:Record<string,unknown>;
  deliveryCiphertext?:string;
  providerOrderId?:string;
};

function decryptDelivery(envelope:string):unknown {
  const secret=process.env.ESIM_DELIVERY_ENCRYPTION_KEY?.trim() ?? '';
  if (!/^[a-f0-9]{64}$/i.test(secret)) throw new Error('Secure eSIM delivery is not configured.');
  const parts=envelope.split('.');
  if(parts.length!==4 || parts[0]!=='v1') throw new Error('Invalid encrypted eSIM delivery record.');
  const decipher=createDecipheriv('aes-256-gcm',Buffer.from(secret,'hex'),Buffer.from(parts[1],'base64url'));
  decipher.setAuthTag(Buffer.from(parts[2],'base64url'));
  const plaintext=Buffer.concat([decipher.update(Buffer.from(parts[3],'base64url')),decipher.final()]);
  return JSON.parse(plaintext.toString('utf8'));
}

/** Return only this authenticated customer's eSIM order history and delivered eSIM details. */
export default async function handler(request:Request,response:ApiResponse) {
  response.setHeader?.('Cache-Control','private, no-store, max-age=0');
  response.setHeader?.('Pragma','no-cache');
  response.setHeader?.('Vary','Authorization');
  if(request.method!=='GET') {
    response.setHeader?.('Allow','GET');
    response.status(405).json({error:'Method not allowed.'});
    return;
  }
  try {
    const user=await getAuthenticatedUser(request);
    const rows=await listRecords<EsimOrder>(TABLES.providerOrders,[
      JSON.stringify({method:'equal',attribute:'userId',values:[user.$id]}),
      JSON.stringify({method:'equal',attribute:'kind',values:['esim']}),
    ]);
    const orders=rows
      .filter(row=>row.userId===user.$id && row.kind==='esim')
      .sort((a,b)=>String(b.createdAt??'').localeCompare(String(a.createdAt??'')))
      .slice(0,50)
      .map(row=>{
        const safe:Record<string,unknown>={
          id:row.id,
          status:row.status,
          supplierOrderStatus:row.supplierOrderStatus??'not_placed',
          amountKobo:Number(row.amountKobo)||0,
          currency:'NGN',
          createdAt:row.createdAt??null,
          updatedAt:row.updatedAt??null,
          ...(row.details?{
            planName:row.details.planName,
            destination:row.details.destination,
            data:row.details.data,
            validity:row.details.validity,
          }:{}),
        };
        // Never return ICCID, QR or activation credentials until a paid, captured order has persisted encrypted delivery.
        if(row.status==='captured' && typeof row.deliveryCiphertext==='string') {
          try { safe.delivery=decryptDelivery(row.deliveryCiphertext); }
          catch { safe.deliveryUnavailable=true; }
        }
        return safe;
      });
    response.status(200).json({orders});
  } catch(error) {
    const message=error instanceof Error?error.message:'';
    response.status(message.toLowerCase().includes('authentication')?401:500).json({
      error:message.toLowerCase().includes('authentication')?'Authentication required.':'eSIM order history could not be loaded.',
    });
  }
}
