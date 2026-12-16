import { getAuthenticatedUser, getRecord, createRecord, listRecords, TABLES, type StoredRecord } from '../_lib/appwrite.js';

type ApiResponse = { status: (code: number) => ApiResponse; json: (body: unknown) => void };
type Wallet = StoredRecord & { userId: string; balanceKobo: number };

async function ensureWallet(userId: string): Promise<Wallet> {
  const existing = await getRecord<Wallet>(TABLES.wallets, userId);
  if (existing) return existing;
  try {
    await createRecord(TABLES.wallets, userId, { userId, balanceKobo: 0, updatedAt: new Date().toISOString() });
  } catch {
    // A concurrent first request may have created the same wallet.
  }
  const wallet = await getRecord<Wallet>(TABLES.wallets, userId);
  if (!wallet) throw new Error('Wallet could not be created.');
  return wallet;
}

export default async function handler(request: Request, response: ApiResponse) {
  try {
    if (request.method !== 'GET') { response.status(405).json({ error: 'Method not allowed.' }); return; }
    const user = await getAuthenticatedUser(request);
    const wallet = await ensureWallet(user.$id);
    // userId_idx supports this database-side filter; do not load other customers' ledger rows.
    const query = JSON.stringify({ method: 'equal', attribute: 'userId', values: [user.$id] });
    const transactions = (await listRecords<StoredRecord>(TABLES.ledger, [query]))
      .sort((a: any, b: any) => String(b.createdAt).localeCompare(String(a.createdAt)));
    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
    const reservedKobo = transactions.filter((row: any) => /reserv/i.test(String(row.entryType || row.description || '')) && !/captured|released|refunded|completed/i.test(String(row.status || ''))).reduce((sum: number, row: any) => sum + Math.abs(Number(row.amountKobo) || 0), 0);
    const spentThisMonthKobo = transactions.filter((row: any) => String(row.createdAt || '') >= monthStart && !/refund|reserv/i.test(String(row.entryType || row.description || '')) && (String(row.type || row.direction || '').toLowerCase() === 'debit' || Number(row.amountKobo) < 0)).reduce((sum: number, row: any) => sum + Math.abs(Number(row.amountKobo) || 0), 0);
    response.status(200).json({ balanceKobo: Number(wallet.balanceKobo) || 0, reservedKobo, spentThisMonthKobo, transactions });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Wallet could not be loaded.';
    response.status(message.includes('Authentication') ? 401 : 500).json({ error: message });
  }
}
