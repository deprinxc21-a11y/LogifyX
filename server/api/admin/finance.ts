import { listRecords, requireAdmin, TABLES, type StoredRecord } from '../_lib/appwrite.js';
import { summarizeWallet } from '../_lib/wallet-summary.js';

type Res = { status: (code: number) => Res; setHeader?: (name:string,value:string)=>void; json: (body: unknown) => void };
type FinanceRow = StoredRecord & { accountId?: string; accountType?: string; entryType?: string; direction?: string; amountKobo?: number; currency?: string; reference?: string; status?: string; createdAt?: string; reason?: string };

export default async function handler(request: Request, response: Res) {
  response.setHeader?.('Cache-Control','private, no-store, max-age=0');
  response.setHeader?.('Vary','Authorization');
  try {
    await requireAdmin(request);
    if (request.method !== 'GET') { response.status(405).json({ error: 'Method not allowed.' }); return; }
    const [wallets, entries, topups, walletLedger, providerOrders] = await Promise.all([
      listRecords<StoredRecord>(TABLES.wallets),
      listRecords<FinanceRow>('logifyx_finance_ledger'),
      listRecords<StoredRecord>(TABLES.topups),
      listRecords<StoredRecord>(TABLES.ledger),
      listRecords<StoredRecord>(TABLES.providerOrders),
    ]);
    const ledgerByUser = new Map<string, StoredRecord[]>();
    const providersByUser = new Map<string, StoredRecord[]>();
    for (const row of walletLedger) { const key=String(row.userId||''); if(key){const rows=ledgerByUser.get(key)||[];rows.push(row);ledgerByUser.set(key,rows);} }
    for (const row of providerOrders) { const key=String(row.userId||''); if(key){const rows=providersByUser.get(key)||[];rows.push(row);providersByUser.set(key,rows);} }
    const walletAccounts = wallets.map(wallet => {
      const balanceKobo=Math.max(0,Number(wallet.balanceKobo)||0);
      const summary=summarizeWallet(ledgerByUser.get(String(wallet.userId))||[],providersByUser.get(String(wallet.userId))||[]);
      const expectedKobo=summary.depositsKobo+summary.adjustmentCreditsKobo-summary.adjustmentDebitsKobo;
      const accountedKobo=balanceKobo+summary.reservedKobo+summary.spentKobo-summary.refundsKobo;
      const deltaKobo=expectedKobo-accountedKobo;
      return {userId:String(wallet.userId||wallet.id),balanceKobo,...summary,reconciliationDeltaKobo:deltaKobo,reconciliationStatus:deltaKobo===0?'reconciled':'needs_review'};
    });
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
      walletAccounts,
      walletDepositsKobo: walletAccounts.reduce((sum,row)=>sum+row.depositsKobo,0),
      walletSpentKobo: walletAccounts.reduce((sum,row)=>sum+row.spentKobo,0),
      walletReservedKobo: walletAccounts.reduce((sum,row)=>sum+row.reservedKobo,0),
      walletReconciliationIssues: walletAccounts.filter(row=>row.reconciliationStatus!=='reconciled').length,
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
