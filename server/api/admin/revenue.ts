import { listRecords, requireAdmin, TABLES, type StoredRecord } from '../_lib/appwrite.js';

type Res = { status: (code: number) => Res; json: (body: unknown) => void };
type ProviderOrder = StoredRecord & {
  userId?: string; kind?: string; status?: string; amountKobo?: number;
  providerOrderId?: string; details?: Record<string, unknown>;
};
const SUPPLIER_BASE = 'https://api.xclusiveplugs.com/api/v1';

async function getBoostStatus(providerOrderId: string, apiKey: string): Promise<string | null> {
  try {
    const result = await fetch(SUPPLIER_BASE + '/boost/orders/' + encodeURIComponent(providerOrderId), {
      headers: { Accept: 'application/json', Authorization: 'Bearer ' + apiKey },
      cache: 'no-store',
      signal: AbortSignal.timeout(10000),
    });
    if (!result.ok) return null;
    const payload: any = await result.json().catch(() => null);
    if (!payload || payload.success === false) return null;
    const order = payload.data ?? payload;
    return typeof order.status === 'string' ? order.status.trim().toLowerCase() : null;
  } catch {
    return null;
  }
}

function isDelivered(status: string | null): boolean {
  return Boolean(status && /^(completed|complete|delivered|success|successful)$/i.test(status));
}
function isRefunded(status: string): boolean {
  return /refund|cancel|canceled|cancelled|failed/i.test(status);
}

export default async function handler(request: Request, response: Res) {
  try {
    await requireAdmin(request);
    if (request.method !== 'GET') {
      response.status(405).json({ error: 'Method not allowed.' });
      return;
    }

    const [orders, prices, providerOrders] = await Promise.all([
      listRecords<StoredRecord>(TABLES.orders),
      listRecords<StoredRecord>(TABLES.providerOrders),
      listRecords<ProviderOrder>(TABLES.providerOrders, [
        JSON.stringify({ method: 'equal', attribute: 'kind', values: ['smm'] }),
      ]),
    ]);
    const priceByName = new Map(prices.filter(x => x.kind === 'price_control').map(x => [String(x.productName ?? '').trim().toLowerCase(), Number(x.supplierCost) || 0]));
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

    // Boost purchases live in the provider-orders table, not the storefront orders table.
    // A captured reservation proves the supplier accepted the purchase, but not delivery.
    // Count it only after a live supplier status confirms completion.
    const existingIds = new Set(rows.map(row => row.id));
    const boostRows = providerOrders.filter(order =>
      order.kind === 'smm' &&
      order.status === 'captured' &&
      Boolean(order.providerOrderId) &&
      !existingIds.has(String(order.id))
    );
    const apiKey = process.env.XCLUSIVEPLUGS_API_KEY?.trim();
    const boostStatuses = new Map<string, string | null>();
    if (apiKey) {
      for (let i = 0; i < boostRows.length; i += 5) {
        const batch = boostRows.slice(i, i + 5);
        const results = await Promise.all(batch.map(async order => [
          String(order.id), await getBoostStatus(String(order.providerOrderId), apiKey),
        ] as const));
        for (const [id, status] of results) boostStatuses.set(id, status);
      }
    }
    for (const order of boostRows) {
      const id = String(order.id);
      const supplierStatus = boostStatuses.get(id) ?? null;
      const refunded = isRefunded(String(supplierStatus ?? ''));
      const completed = isDelivered(supplierStatus);
      const details = order.details ?? {};
      const amountKobo = Math.max(0, Math.round(Number(order.amountKobo) || 0));
      const supplierCostKobo = Math.max(0, Math.round(Number(details.supplierCostKobo) || 0));
      const costComplete = Number.isFinite(Number(details.supplierCostKobo)) && supplierCostKobo > 0;
      const revenueKobo = completed && !refunded ? amountKobo : 0;
      const cost = completed && !refunded && costComplete ? supplierCostKobo : 0;
      boostRows.length; // keep this loop side-effect free; no ledger entries are created here.
      rows.push({
        id,
        product: String(details.serviceName ?? 'Boost Socials'),
        customer: String(order.userId ?? 'Boost customer'),
        sellingPriceKobo: revenueKobo,
        supplierCostKobo: cost,
        profitKobo: completed && !refunded && costComplete ? revenueKobo - cost : null,
        status: refunded ? 'Refunded' : completed ? 'Completed' : 'Pending',
        createdAt: String(order.createdAt ?? ''),
        productType: 'SMM',
        countsInRevenue: completed || refunded,
        costComplete: refunded || !completed || costComplete,
      });
    }

    response.status(200).json({ orders: rows });
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Could not load revenue.';
    response.status(msg.includes('Administrator') ? 403 : 401).json({ error: msg });
  }
}
