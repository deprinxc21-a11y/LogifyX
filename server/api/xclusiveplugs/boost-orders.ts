import { getAuthenticatedUser, listRecords, TABLES, type StoredRecord } from '../_lib/appwrite.js';

type ApiResponse = { status: (code: number) => ApiResponse; setHeader?: (name: string, value: string) => void; json: (body: unknown) => void };
type ProviderOrder = StoredRecord & {
  userId: string; kind: string; status: string; amountKobo: number;
  providerOrderId?: string; details?: Record<string, unknown>;
};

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
    const orders = rows
      .filter(row => row.userId === user.$id && row.kind === 'smm')
      .sort((a, b) => String(b.createdAt ?? '').localeCompare(String(a.createdAt ?? '')))
      .slice(0, 50)
      .map(row => ({
        id: row.id,
        status: row.status,
        amountKobo: Number(row.amountKobo) || 0,
        providerOrderId: row.providerOrderId ?? null,
        createdAt: row.createdAt ?? null,
        updatedAt: row.updatedAt ?? null,
        serviceName: String(row.details?.serviceName ?? 'Boost Socials'),
        category: String(row.details?.category ?? ''),
        quantity: Number(row.details?.quantity) || 0,
        target: String(row.details?.link ?? ''),
      }));
    response.status(200).json({ orders });
  } catch (error) {
    const message = error instanceof Error ? error.message : '';
    response.status(message.toLowerCase().includes('authentication') ? 401 : 500).json({
      error: message.toLowerCase().includes('authentication') ? 'Authentication required.' : 'Boost order history could not be loaded.',
    });
  }
}