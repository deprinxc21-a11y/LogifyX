import { Query, Users } from 'node-appwrite';
import { createRecord, getAdminClient, getRecord, getTablesDB, listRecords, requireAdmin, TABLES, type StoredRecord } from '../_lib/appwrite.js';
import { summarizeWallet } from '../_lib/wallet-summary.js';

type ApiResponse = { status: (code: number) => ApiResponse; setHeader?: (name:string,value:string)=>void; json: (body: unknown) => void };

export default async function handler(request: Request, response: ApiResponse) {
  response.setHeader?.('Cache-Control','private, no-store, max-age=0');
  response.setHeader?.('Vary','Authorization');
  try {
    const admin = await requireAdmin(request);
    const usersApi = new Users(getAdminClient());

    if (request.method === 'GET') {
      const url = new URL(request.url);
      const search = (url.searchParams.get('search') || '').trim().toLowerCase();
      const users: any[] = [];
      for (let offset = 0; ; offset += 100) {
        const page = await usersApi.list({ queries: [Query.limit(100), Query.offset(offset)] });
        users.push(...page.users);
        if (users.length >= page.total || page.users.length < 100) break;
      }
      const [wallets, ledgerRows, providerRows] = await Promise.all([
        listRecords<StoredRecord>(TABLES.wallets),
        listRecords<StoredRecord>(TABLES.ledger),
        listRecords<StoredRecord>(TABLES.providerOrders),
      ]);
      const walletByUser = new Map(wallets.map(wallet => [wallet.userId, Number(wallet.balanceKobo) || 0]));
      const ledgerByUser = new Map<string, StoredRecord[]>();
      const providerByUser = new Map<string, StoredRecord[]>();
      for (const row of ledgerRows) { const key=String(row.userId||''); if(key){const rows=ledgerByUser.get(key)||[];rows.push(row);ledgerByUser.set(key,rows);} }
      for (const row of providerRows) { const key=String(row.userId||''); if(key){const rows=providerByUser.get(key)||[];rows.push(row);providerByUser.set(key,rows);} }
      const result = users
        .filter(user => !search || String(user.email || '').toLowerCase().includes(search) || String(user.name || '').toLowerCase().includes(search) || user.$id.toLowerCase().includes(search))
        .map(user => ({
          id: user.$id, email: user.email || '', name: user.name || '',
          status: Boolean(user.status), registration: user.registration || null,
          lastSignIn: user.accessedAt || null, walletBalanceKobo: walletByUser.get(user.$id) || 0,
          ...(() => { const summary=summarizeWallet(ledgerByUser.get(user.$id)||[],providerByUser.get(user.$id)||[]); const balance=walletByUser.get(user.$id)||0; const delta=summary.depositsKobo+summary.adjustmentCreditsKobo-summary.adjustmentDebitsKobo-(balance+summary.reservedKobo+summary.spentKobo-summary.refundsKobo); return {...summary,reconciliationDeltaKobo:delta,reconciliationStatus:delta===0?'reconciled':'needs_review'}; })(),
          phone: user.phone || '',
        }));
      response.status(200).json({ users: result, total: pageSafeTotal(users.length) });
      return;
    }

    if (request.method !== 'POST') {
      response.status(405).json({ error: 'Method not allowed.' });
      return;
    }
    const body = await request.json() as { action?: string; userId?: string; amountNaira?: number; reason?: string };
    const userId = String(body.userId || '').trim();
    if (!userId || userId.length > 36) {
      response.status(400).json({ error: 'A valid customer ID is required.' });
      return;
    }

    if (body.action === 'ban' || body.action === 'unban') {
      const updated = await usersApi.updateStatus({ userId, status: body.action === 'unban' });
      response.status(200).json({ user: { id: updated.$id, status: Boolean(updated.status) } });
      return;
    }

    if (body.action === 'wallet-adjust') {
      const amountNaira = Number(body.amountNaira);
      const reason = String(body.reason || '').trim().slice(0, 180);
      if (!Number.isSafeInteger(amountNaira) || amountNaira === 0 || Math.abs(amountNaira) > 5000000 || !reason) {
        response.status(400).json({ error: 'Enter a reason and a whole-number adjustment from ₦1 to ₦5,000,000.' });
        return;
      }
      const amountKobo = Math.abs(amountNaira) * 100;
      const wallet = await getRecord<StoredRecord & { balanceKobo: number }>(TABLES.wallets, userId);
      const current = wallet ? Number(wallet.balanceKobo) || 0 : 0;
      if (amountNaira < 0 && (!wallet || current < amountKobo)) {
        response.status(409).json({ error: wallet
          ? 'The debit exceeds the customer’s available wallet balance.'
          : 'This customer has no wallet balance to debit. Use a positive amount to create and fund the wallet.' });
        return;
      }
      const db = getTablesDB();
      const now = new Date().toISOString();
      const transaction = await db.createTransaction({ ttl: 60 });
      const ledgerId = 'admin_' + crypto.randomUUID().replace(/-/g, '').slice(0, 29);
      try {
        await db.createRow({
          databaseId: 'logifyx', tableId: TABLES.ledger, rowId: ledgerId,
          data: {
            userId, status: 'successful', amount: amountKobo, createdAt: now,
            payload: JSON.stringify({
              userId, type: amountNaira > 0 ? 'credit' : 'debit', amountKobo,
              reference: ledgerId, description: reason, status: 'successful',
              createdAt: now, adjustedBy: admin.email || 'administrator',
            }),
          },
          transactionId: transaction.$id,
        });
        if (!wallet && amountNaira > 0) {
          // Create the wallet and its opening credit in the same transaction.
          // A concurrent first-time adjustment will conflict on the userId row,
          // rolling back its ledger entry rather than applying a duplicate credit.
          await createRecord(TABLES.wallets, userId, {
            userId, balanceKobo: amountKobo, createdAt: now, updatedAt: now,
          }, transaction.$id);
        } else if (amountNaira > 0) {
          await db.incrementRowColumn({ databaseId: 'logifyx', tableId: TABLES.wallets, rowId: userId, column: 'balanceKobo', value: amountKobo, transactionId: transaction.$id });
        } else {
          await db.decrementRowColumn({ databaseId: 'logifyx', tableId: TABLES.wallets, rowId: userId, column: 'balanceKobo', value: amountKobo, min: 0, transactionId: transaction.$id });
        }
        await db.updateTransaction({ transactionId: transaction.$id, commit: true });
      } catch (error) {
        try { await db.updateTransaction({ transactionId: transaction.$id, rollback: true }); } catch { /* transaction may already be closed */ }
        throw error;
      }
      response.status(200).json({ adjusted: true, balanceKobo: current + (amountNaira > 0 ? amountKobo : -amountKobo) });
      return;
    }

    response.status(400).json({ error: 'Unsupported user-management action.' });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'User management request failed.';
    const code = message.includes('Administrator') ? 403 : message.includes('Authentication') ? 401 : /not found/i.test(message) ? 404 : 500;
    response.status(code).json({ error: message });
  }
}

function pageSafeTotal(total: number) { return total; }
