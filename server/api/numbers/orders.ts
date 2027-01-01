import { getAuthenticatedUser, listRecords, TABLES } from '../_lib/appwrite.js';
import { decryptLogsDelivery } from '../_lib/provider-wallet.js';

type ApiResponse = { status:(code:number)=>ApiResponse; setHeader?:(name:string,value:string)=>void; json:(body:unknown)=>void };

export default async function handler(request:Request,response:ApiResponse) {
  response.setHeader?.('Cache-Control','private, no-store, max-age=0');
  if (request.method !== 'GET') { response.status(405).json({ error:'Method not allowed.' }); return; }
  let user:any;
  try { user = await getAuthenticatedUser(request); }
  catch { response.status(401).json({ error:'Please sign in to view your number history.' }); return; }
  try {
    const records = await listRecords<any>(TABLES.providerOrders);
    const orders = records
      .filter(order => order.userId === user.$id && order.kind === 'sms')
      .sort((a,b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')))
      .slice(0,100)
      .map(order => {
        let delivery:any = {};
        if (typeof order.deliveryCiphertext === 'string' && order.deliveryCiphertext.startsWith('v1.')) {
          try { delivery = decryptLogsDelivery(order.deliveryCiphertext) as any || {}; } catch { delivery = {}; }
        }
        return {
          id: String(order.id),
          // A terminal LogifyX wallet/order state must override an older supplier
          // status; otherwise a released reservation can appear to still be waiting.
          status: /^(released|refunded|cancelled|provider_failed)$/i.test(String(order.status || ''))
            ? String(order.status)
            : String(order.details?.providerStatus || order.status || 'processing'),
          paymentStatus: String(order.status || 'reserved'),
          serverId: Number(order.details?.serverId) === 2 || String(order.details?.provider || '').toLowerCase() === 'surepluglogs' ? 2 : 1,
          number: String(delivery.number || ''),
          code: delivery.code == null ? null : String(delivery.code),
          service: String(order.details?.serviceName || ''),
          country: String(order.details?.countryName || ''),
          priceNaira: Number(order.details?.priceNaira || Number(order.amountKobo || 0) / 100),
          timeLeft: Number(order.details?.timeLeft || 0),
          createdAt: String(order.createdAt || ''),
          updatedAt: String(order.updatedAt || ''),
        };
      });
    response.status(200).json({ orders });
  } catch {
    response.status(503).json({ error:'Number history is temporarily unavailable. Please try again.' });
  }
}
