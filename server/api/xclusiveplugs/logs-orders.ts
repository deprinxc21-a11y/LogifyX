import { getAuthenticatedUser, listRecords, TABLES, type StoredRecord } from '../_lib/appwrite.js';
import { decryptLogsDelivery } from '../_lib/provider-wallet.js';

type ApiResponse = { status: (code: number) => ApiResponse; setHeader?: (name: string, value: string) => void; json: (body: unknown) => void };
type LogsOrder = StoredRecord & {
  userId: string;
  kind: string;
  status: string;
  amountKobo: number;
  providerOrderId?: string;
  deliveryCiphertext?: string;
  details?: Record<string, unknown>;
};

/** Customer-scoped history; never use provider-wide history as an authorization source. */
export default async function handler(request: Request, response: ApiResponse) {
  // Order history may contain decrypted account credentials; never allow shared or browser caching.
  response.setHeader?.('Cache-Control', 'private, no-store, max-age=0');
  response.setHeader?.('Pragma', 'no-cache');
  response.setHeader?.('Vary', 'Authorization');
  try {
    if (request.method !== 'GET') {
      response.status(405).json({ error: 'Method not allowed.' });
      return;
    }
    const user = await getAuthenticatedUser(request);
    const rows = await listRecords<LogsOrder>(TABLES.providerOrders, [
      JSON.stringify({ method: 'equal', attribute: 'userId', values: [user.$id] }),
      JSON.stringify({ method: 'equal', attribute: 'kind', values: ['logs'] }),
    ]);
    const orders = rows
      .filter((row) => row.userId === user.$id && row.kind === 'logs')
      .sort((a, b) => String(b.createdAt ?? '').localeCompare(String(a.createdAt ?? '')))
      .slice(0, 50)
      .map((row) => {
        const safe: Record<string, unknown> = {
          id: row.id,
          status: row.status,
          amountKobo: Number(row.amountKobo) || 0,
          providerOrderId: row.providerOrderId ?? null,
          createdAt: row.createdAt ?? null,
          updatedAt: row.updatedAt ?? null,
          ...(row.details && typeof row.details === 'object' ? {
            categoryId: row.details.categoryId,
            productName: row.details.productName,
            quantity: row.details.quantity,
            unitPriceNaira: row.details.unitPriceNaira,
          } : {}),
        };
        if (row.status === 'captured' && typeof row.deliveryCiphertext === 'string') {
          try {
            safe.delivery = decryptLogsDelivery(row.deliveryCiphertext);
          } catch {
            safe.deliveryUnavailable = true;
          }
        }
        return safe;
      });
    response.status(200).json({ orders });
  } catch (error) {
    const message = error instanceof Error ? error.message : '';
    response.status(message.toLowerCase().includes('authentication') ? 401 : 500).json({
      error: message.toLowerCase().includes('authentication')
        ? 'Authentication required.'
        : 'Social Logs order history could not be loaded.',
    });
  }
}
