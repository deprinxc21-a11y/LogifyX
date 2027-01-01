import { listRecords, TABLES, getUserEmailById, type StoredRecord } from './_lib/appwrite.js';

type ApiResponse = {
  status: (code: number) => ApiResponse;
  setHeader?: (name: string, value: string) => void;
  json: (body: unknown) => void;
};
type Topup = StoredRecord & {
  amountKobo?: number;
  status?: string;
  createdAt?: string;
  email?: string;
};
type ProviderOrder = StoredRecord & {
  userId?: string;
  kind?: string;
  status?: string;
  amountKobo?: number;
  createdAt?: string;
  details?: {
    serviceName?: string;
    productName?: string;
    category?: string;
    supplierStatus?: string;
    providerStatus?: string;
  };
};

const masked = (email: string) => {
  const local = (email.split('@')[0] || 'Customer').replace(/[^a-z]/gi, '');
  const first = local.charAt(0) || 'C';
  return first.toUpperCase() + '***' + (local.length > 4 ? local.charAt(local.length - 1).toLowerCase() : '');
};
const validDate = (value: unknown) => typeof value === 'string' && Number.isFinite(Date.parse(value));
const uniqueById = <T extends { id: string }>(rows: T[]) =>
  [...new Map(rows.map(row => [row.id, row])).values()];

export default async function handler(request: Request, response: ApiResponse) {
  if (request.method !== 'GET') {
    response.status(405).json({ error: 'Method not allowed.' });
    return;
  }

  try {
    response.setHeader?.('Cache-Control', 'no-store, max-age=0');
    const [topups, providerOrders] = await Promise.all([
      listRecords<Topup>(TABLES.topups),
      listRecords<ProviderOrder>(TABLES.providerOrders),
    ]);

    const deposits = uniqueById(topups
      .filter(row => row.status === 'credited' &&
        Number.isSafeInteger(Number(row.amountKobo)) && Number(row.amountKobo) > 0 &&
        validDate(row.createdAt))
      .sort((a, b) => Date.parse(b.createdAt!) - Date.parse(a.createdAt!)))
      .slice(0, 100)
      .map(row => ({
        id: row.id,
        name: masked(String(row.email || '')),
        detail: 'via Bank Transfer',
        amountKobo: Number(row.amountKobo),
        createdAt: row.createdAt,
        kind: 'deposit',
      }));

    // Live number and boost purchases are written to provider_orders, not orders.
    // Only captured, positively charged transactions count as completed purchases;
    // released/failed reservations and supplier-alert rows are intentionally excluded.
    const completedProviderOrders = uniqueById(providerOrders
      .filter(row => ['sms', 'smm', 'esim'].includes(String(row.kind || '').toLowerCase()) &&
        String(row.status || '').toLowerCase() === 'captured' &&
        Number.isSafeInteger(Number(row.amountKobo)) && Number(row.amountKobo) > 0 &&
        validDate(row.createdAt))
      .sort((a, b) => Date.parse(b.createdAt!) - Date.parse(a.createdAt!)))
      .slice(0, 100);

    const userEmails = new Map<string, string>();
    await Promise.all([...new Set(completedProviderOrders.map(row => row.userId).filter((id): id is string => !!id))]
      .map(async userId => {
        try {
          const email = await getUserEmailById(userId);
          if (email) userEmails.set(userId, email);
        } catch { /* Keep the masked fallback when account lookup is unavailable. */ }
      }));

    const purchases = completedProviderOrders.map(row => {
      const kind = String(row.kind || '').toLowerCase();
      const detail = kind === 'sms'
        ? 'Virtual Number Purchased'
        : kind === 'smm'
          ? 'Social Media Boost Purchased'
          : 'eSIM Plan Purchased';
      const email = (row.userId && userEmails.get(row.userId)) || '';
      return {
        id: row.id,
        name: masked(email),
        detail,
        amountKobo: Number(row.amountKobo),
        createdAt: row.createdAt,
        kind: 'purchase',
      };
    });

    response.status(200).json({ deposits, purchases });
  } catch {
    response.status(200).json({ deposits: [], purchases: [], available: false });
  }
}
