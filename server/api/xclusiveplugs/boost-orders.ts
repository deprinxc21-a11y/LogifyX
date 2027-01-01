import { getAuthenticatedUser, getTablesDB, listRecords, TABLES, type StoredRecord } from '../_lib/appwrite.js';
import { captureProviderReservation, releaseProviderReservation, refundCapturedProviderReservation } from '../_lib/provider-wallet.js';

type ApiResponse = { status: (code: number) => ApiResponse; setHeader?: (name: string, value: string) => void; json: (body: unknown) => void };
type ProviderOrder = StoredRecord & {
  userId: string; kind: string; status: string; amountKobo: number;
  providerOrderId?: string; details?: Record<string, unknown>;
};
const BASE = 'https://api.xclusiveplugs.com/api/v1';

async function getLiveStatus(providerOrderId: string, headers: Record<string, string>) {
  try {
    const response = await fetch(BASE + '/boost/orders/' + encodeURIComponent(providerOrderId), {
      headers, cache: 'no-store', signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) return null;
    const payload: any = await response.json().catch(() => null);
    if (!payload || payload.success === false) return null;
    const order = payload.data ?? payload;
    const status = typeof order.status === 'string' ? order.status : null;
    return status ? { status, progress: Number.isFinite(Number(order.progress)) ? Number(order.progress) : null, cancel: order.cancel === true } : null;
  } catch { return null; }
}

export default async function handler(request: Request, response: ApiResponse) {
  response.setHeader?.('Cache-Control', 'private, no-store, max-age=0');
  response.setHeader?.('Pragma', 'no-cache');
  response.setHeader?.('Vary', 'Authorization');
  if (request.method !== 'GET') { response.status(405).json({ error: 'Method not allowed.' }); return; }
  try {
    const user = await getAuthenticatedUser(request);
    const rows = await listRecords<ProviderOrder>(TABLES.providerOrders, [
      JSON.stringify({ method: 'equal', attribute: 'userId', values: [user.$id] }),
      JSON.stringify({ method: 'equal', attribute: 'kind', values: ['smm'] }),
    ]);
    const selected = rows.filter(row => row.userId === user.$id && row.kind === 'smm')
      .sort((a, b) => String(b.createdAt ?? '').localeCompare(String(a.createdAt ?? ''))).slice(0, 50);
    const apiKey = process.env.XCLUSIVEPLUGS_API_KEY?.trim();
    const headers = apiKey ? { Accept: 'application/json', Authorization: 'Bearer ' + apiKey } : null;
    const active = selected.filter(row => row.providerOrderId && ['provider_pending','captured'].includes(row.status));
    const live = new Map<string, { status: string; progress: number | null; cancel: boolean }>();
    if (headers) {
      for (let i = 0; i < active.length; i += 5) {
        const batch = active.slice(i, i + 5);
        const results = await Promise.all(batch.map(async row => [row.id, await getLiveStatus(String(row.providerOrderId), headers)] as const));
        for (const [id, result] of results) if (result) live.set(id, result);
      }
    }
    const orders = [];
    for (const row of selected) {
      const supplier = live.get(row.id);
      let localStatus = row.status;
      if (supplier) {
        const supplierStatus = supplier.status.trim().toLowerCase();
        const updatedAt = new Date().toISOString();
        const refreshed = { ...row, details: { ...(row.details ?? {}), supplierStatus: supplier.status }, updatedAt };
        await getTablesDB().updateRow({
          databaseId: 'logifyx', tableId: TABLES.providerOrders, rowId: row.id,
          data: { userId: row.userId, kind: row.kind, status: row.status, amountKobo: Number(row.amountKobo)||0, payload: JSON.stringify(refreshed), createdAt: String(row.createdAt??updatedAt), updatedAt },
        });
        if (/^(completed|complete|delivered|success|successful)$/i.test(supplierStatus) && row.status === 'provider_pending') {
          await captureProviderReservation(row.id, row.providerOrderId);
          localStatus = 'captured';
        } else if (/^(cancelled|canceled|refunded|failed)$/i.test(supplierStatus)) {
          if (row.status === 'provider_pending') {
            await releaseProviderReservation(row.id, 'Supplier confirmed the Boost Socials order was not completed.');
            localStatus = 'released';
          } else if (row.status === 'captured' && /^(cancelled|canceled|refunded)$/i.test(supplierStatus)) {
            await refundCapturedProviderReservation(row.id, 'Supplier confirmed Boost Socials cancellation; customer wallet refunded.');
            localStatus = 'refunded';
          }
        }
      }
      orders.push({
        id: row.id, status: localStatus === 'captured' ? 'completed' : localStatus === 'released' ? 'cancelled' : localStatus, localStatus,
        supplierStatus: supplier?.status ?? null, progress: supplier?.progress ?? null,
        liveStatusChecked: Boolean(supplier),
        cancelEligible: Boolean(supplier && supplier.cancel && /^(pending|queued|awaiting)$/i.test(supplier.status) && (supplier.progress === null || supplier.progress <= 0)),
        amountKobo: Number(row.amountKobo) || 0, providerOrderId: row.providerOrderId ?? null,
        cancelRequested: Boolean(row.details?.cancelRequestedAt), createdAt: row.createdAt ?? null,
        updatedAt: row.updatedAt ?? null, serviceName: String(row.details?.serviceName ?? 'Boost Socials'),
        category: String(row.details?.category ?? ''), quantity: Number(row.details?.quantity) || 0,
        target: String(row.details?.link ?? ''),
      });
    }
    response.status(200).json({ orders, liveStatusAvailable: Boolean(headers) });
  } catch (error) {
    const message = error instanceof Error ? error.message : '';
    response.status(message.toLowerCase().includes('authentication') ? 401 : 500).json({
      error: message.toLowerCase().includes('authentication') ? 'Authentication required.' : 'Boost order history could not be loaded.',
    });
  }
}