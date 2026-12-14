import { listRecords, requireAdmin, TABLES, type StoredRecord } from '../_lib/appwrite.js';

type Res = { status: (code: number) => Res; setHeader?:(name:string,value:string)=>void; json: (body: unknown) => void };

export default async function handler(request: Request, response: Res) {
  response.setHeader?.('Cache-Control','private, no-store, max-age=0');
  response.setHeader?.('Pragma','no-cache');
  response.setHeader?.('Vary','Authorization');
  try {
    await requireAdmin(request);
    if (request.method !== 'GET') {
      response.status(405).json({ error: 'Method not allowed.' });
      return;
    }
    const [orders, prices] = await Promise.all([
      listRecords<StoredRecord>(TABLES.orders),
      listRecords<StoredRecord>(TABLES.providerOrders),
    ]);
    const priceByName = new Map(prices.filter(x => x.kind === 'price_control' && x.status === 'approved').map(x => [String(x.productName ?? '').trim().toLowerCase(), Number(x.supplierCost) || 0]));
    const rows = orders.map(order => {
      const rawStatus = String(order.status ?? order.paymentStatus ?? 'pending').toLowerCase();
      const refunded = rawStatus.includes('refund') || String(order.paymentStatus ?? '').toLowerCase().includes('refund');
      const completed = !refunded && (rawStatus === 'paid' || rawStatus === 'completed' || rawStatus === 'delivered' || String(order.paymentStatus ?? '').toLowerCase() === 'paid');
      const items = Array.isArray(order.items) ? order.items as Array<Record<string, unknown>> : [];
      const revenueKobo = completed ? Math.max(0, Math.round(Number(order.amount) || 0)) : 0;
      let supplierCostKobo = 0;
      let costComplete = true;
      if (completed) {
        for (const item of items) {
          const qty = Math.max(1, Math.floor(Number(item.quantity) || 1));
          const explicit = Number(item.supplierCostKobo ?? order.supplierCostKobo);
          const known = Number.isFinite(explicit) && explicit >= 0
            ? explicit
            : (priceByName.has(String(item.name ?? '').trim().toLowerCase())
              ? Number(priceByName.get(String(item.name ?? '').trim().toLowerCase())) * 100
              : NaN);
          if (!Number.isFinite(known)) {
            costComplete = false;
            continue;
          }
          supplierCostKobo += Math.round(known * qty);
        }
      }
      const type = String(order.productType ?? order.type ?? order.category ?? (items.some(i => /sms/i.test(String(i.category ?? ''))) ? 'SMS' : items.some(i => /smm|boost/i.test(String(i.category ?? ''))) ? 'SMM' : 'Storefront')).toLowerCase();
      const productType = /social.?logs|logs/.test(type) ? 'Social Logs' : /smm|boost/.test(type) ? 'SMM' : /sms/.test(type) ? 'SMS' : 'Storefront';
      const status = refunded ? 'Refunded' : completed ? 'Completed' : 'Pending';
      return {
        id: String(order.id ?? ''),
        product: items.map(i => String(i.name ?? 'Product')).join(', ') || String(order.productName ?? 'Order'),
        customer: String(order.email ?? ''),
        sellingPriceKobo: revenueKobo,
        supplierCostKobo: refunded ? 0 : supplierCostKobo,
        profitKobo: refunded ? 0 : (completed && costComplete ? revenueKobo - supplierCostKobo : null),
        status,
        createdAt: String(order.createdAt ?? ''),
        productType,
        countsInRevenue: completed || refunded,
        costComplete: refunded || !completed || costComplete,
      };
    });
    response.status(200).json({ orders: rows });
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Could not load revenue.';
    response.status(msg.includes('Administrator') ? 403 : 401).json({ error: msg });
  }
}
