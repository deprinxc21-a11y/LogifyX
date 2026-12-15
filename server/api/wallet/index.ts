import { getAuthenticatedUser, getRecord, createRecord, listRecords, TABLES, type StoredRecord } from '../_lib/appwrite.js';

type ApiResponse = { status: (code: number) => ApiResponse; setHeader?: (name:string,value:string)=>void; json: (body: unknown) => void };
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
  response.setHeader?.('Cache-Control','private, no-store, max-age=0');
  response.setHeader?.('Pragma','no-cache');
  response.setHeader?.('Vary','Authorization');
  try {
    if (request.method !== 'GET') { response.status(405).json({ error: 'Method not allowed.' }); return; }
    const user = await getAuthenticatedUser(request);
    const wallet = await ensureWallet(user.$id);
    const rows = await listRecords<StoredRecord>(TABLES.ledger);
    const transactions = rows
      .filter((row: any) => row.userId === user.$id)
      .sort((a: any, b: any) => String(b.createdAt).localeCompare(String(a.createdAt)))
      .slice(0, 50);
    response.status(200).json({ balanceKobo: Number(wallet.balanceKobo) || 0, transactions });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Wallet could not be loaded.';
    response.status(message.includes('Authentication') ? 401 : 500).json({ error: message });
  }
}
