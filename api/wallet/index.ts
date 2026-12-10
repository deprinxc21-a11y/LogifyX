import { getAuthenticatedUser, getRecord, getTablesDB, createRecord, listRecords, TABLES, updateRecord, type StoredRecord } from '../_lib/appwrite';
import { Query } from 'node-appwrite';

type ApiResponse = { status: (code: number) => ApiResponse; json: (body: unknown) => void };
type Wallet = StoredRecord & { userId: string; balanceKobo: number };
type Ledger = StoredRecord & { userId: string; type: string; amountKobo: number; description: string; status: string; createdAt: string; reference?: string };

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
    const rows = await getTablesDB().listRows({
      databaseId: 'logifyx',
      tableId: TABLES.ledger,
      queries: [Query.equal('userId', user.$id).toString(), Query.limit(50).toString()],
    });
    const transactions = (rows.rows ?? []).map((row: any) => {
      let payload: any = {};
      try { payload = JSON.parse(String(row.payload ?? '{}')); } catch {}
      return { ...payload, id: String(row.$id) };
    }).sort((a: any, b: any) => String(b.createdAt).localeCompare(String(a.createdAt)));
    response.status(200).json({ balanceKobo: Number(wallet.balanceKobo) || 0, transactions });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Wallet could not be loaded.';
    response.status(message.includes('Authentication') ? 401 : 500).json({ error: message });
  }
}
