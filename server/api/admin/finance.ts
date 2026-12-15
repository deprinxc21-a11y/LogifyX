import { listRecords, requireAdmin, TABLES, type StoredRecord } from '../_lib/appwrite.js';

type Res = { status: (code: number) => Res; json: (body: unknown) => void };
type FinanceRow = StoredRecord & { accountId?: string; accountType?: string; entryType?: string; direction?: string; amountKobo?: number; currency?: string; reference?: string; status?: string; createdAt?: string; reason?: string };

export default async function handler(request: Request, response: Res) {
  try {
    await requireAdmin(request);
    if (request.method !== 'GET') { response.status(405).json({ error: 'Method not allowed.' }); return; }
    const [wallets, entries, topups] = await Promise.all([
      listRecords<StoredRecord>(TABLES.wallets),
      listRecords<FinanceRow>('logifyx_finance_ledger'),
      listRecords<StoredRecord>(TABLES.topups),
    ]);
    const liabilitiesKobo = wallets.reduce((sum, wallet) => sum + Math.max(0, Number(wallet.balanceKobo) || 0), 0);
    const posted = entries.filter(row => ['posted','successful','settled','credited'].includes(String(row.status || '').toLowerCase()));
    const treasuryEntries = posted.filter(row => String(row.accountType || '').toLowerCase() === 'treasury');
    const treasuryCashKobo = treasuryEntries.reduce((sum, row) => {
      const amount = Math.max(0, Number(row.amountKobo) || 0);
      return sum + (String(row.direction || '').toLowerCase() === 'credit' ? amount : String(row.direction || '').toLowerCase() === 'debit' ? -amount : 0);
    }, 0);
    const pendingTopups = topups.filter(row => row.status === 'awaiting_verification');
    response.status(200).json({
      treasuryCashKobo,
      treasuryEntryCount: treasuryEntries.length,
      treasuryReconciled: treasuryEntries.length > 0,
      customerLiabilitiesKobo: liabilitiesKobo,
      customerWalletCount: wallets.length,
      pendingTopupsKobo: pendingTopups.reduce((sum, row) => sum + Math.max(0, Number(row.amountKobo) || 0), 0),
      pendingTopupCount: pendingTopups.length,
      entries: entries.sort((a,b) => String(b.createdAt || '').localeCompare(String(a.createdAt || ''))).slice(0,100).map(row => ({
        id: row.id, accountType: row.accountType || 'Unclassified', entryType: row.entryType || '—',
        direction: row.direction || '—', amountKobo: Number(row.amountKobo) || 0,
        currency: row.currency || 'NGN', reference: row.reference || row.id,
        status: row.status || '—', createdAt: row.createdAt || '', reason: row.reason || '',
      })),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Finance data could not be loaded.';
    response.status(message.includes('Administrator') ? 403 : message.includes('Authentication') ? 401 : 500).json({ error: message });
  }
}
