import { randomUUID } from 'node:crypto';
import { getRecord, getTablesDB, listRecords, requireAdmin, TABLES, updateRecord, type StoredRecord } from '../../_lib/appwrite.js';

type ApiResponse = { status: (code: number) => ApiResponse; setHeader?:(name:string,value:string)=>void; json: (body: unknown) => void };
type Topup = StoredRecord & {
  userId: string; email?: string; amountKobo: number; currency: 'NGN'; status: string;
  paymentMethod?: string; transferReference?: string; createdAt: string;
};

export default async function handler(request: Request, response: ApiResponse) {
  response.setHeader?.('Cache-Control','private, no-store, max-age=0');
  response.setHeader?.('Pragma','no-cache');
  response.setHeader?.('Vary','Authorization');
  try {
    const admin = await requireAdmin(request);
    if (request.method === 'GET') {
      const requests = await listRecords<Topup>(TABLES.topups);
      const pending = requests
        .filter(item => item.paymentMethod === 'opay_bank_transfer' && item.status === 'awaiting_verification')
        .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
      response.status(200).json({ requests: pending });
      return;
    }
    if (request.method !== 'POST') {
      response.status(405).json({ error: 'Method not allowed.' });
      return;
    }
    const match = new URL(request.url).pathname.match(/\/api\/admin\/wallet-topups\/([^/]+)\/(approve|reject)$/);
    if (!match) {
      response.status(404).json({ error: 'Wallet funding action not found.' });
      return;
    }
    const reference = decodeURIComponent(match[1]);
    const action = match[2];
    const topup = await getRecord<Topup>(TABLES.topups, reference);
    if (!topup || topup.paymentMethod !== 'opay_bank_transfer') {
      response.status(404).json({ error: 'Bank-transfer wallet request not found.' });
      return;
    }
    if (topup.status !== 'awaiting_verification') {
      response.status(409).json({ error: 'This wallet request has already been reviewed.' });
      return;
    }
    if(action==='approve' && topup.transferReference){
      const normalized=topup.transferReference.replace(/\s+/g,'').toLowerCase();
      const [allTopups,orders,providerOrders]=await Promise.all([
        listRecords<Topup>(TABLES.topups),
        listRecords<StoredRecord>(TABLES.orders),
        listRecords<StoredRecord>(TABLES.providerOrders),
      ]);
      if([...allTopups.filter(row=>row.id!==reference),...orders,...providerOrders].some(row=>
        String(row.transferReference??'').replace(/\s+/g,'').toLowerCase()===normalized &&
        row.status!=='payment_rejected' && row.status!=='rejected' && row.paymentStatus!=='rejected'
      )){
        response.status(409).json({error:'This transfer reference is already attached to another payment.'});return;
      }
    }

    const db = getTablesDB();
    const now = new Date().toISOString();
    const tx = await db.createTransaction({ ttl: 60 });
    try {
      if (action === 'reject') {
        await updateRecord(TABLES.topups, reference, {
          status: 'rejected', reviewedAt: now, reviewedBy: admin.email ?? '',
        }, tx.$id, { status: 'awaiting_verification', paymentMethod: 'opay_bank_transfer' });
        await db.updateTransaction({ transactionId: tx.$id, commit: true });
        response.status(200).json({ rejected: true });
        return;
      }

      if (!Number.isSafeInteger(topup.amountKobo) || topup.amountKobo < 10000 || !topup.userId) {
        throw new Error('Wallet request amount or customer details are invalid.');
      }
      const wallet = await getRecord<StoredRecord & { balanceKobo: number }>(TABLES.wallets, topup.userId);
      if (!wallet) throw new Error('Customer wallet could not be found. No funds were credited.');
      const ledgerId = 'b' + reference;
      await db.createRow({
        databaseId: 'logifyx', tableId: TABLES.ledger, rowId: ledgerId,
        data: {
          userId: topup.userId, status: 'successful', amount: topup.amountKobo, createdAt: now,
          payload: JSON.stringify({
            userId: topup.userId, type: 'credit', amountKobo: topup.amountKobo,
            reference, description: 'OPay bank-transfer wallet funding', status: 'successful',
            createdAt: now, approvedBy: admin.email ?? '',
          }),
        },
        transactionId: tx.$id,
      });
      await db.incrementRowColumn({
        databaseId: 'logifyx', tableId: TABLES.wallets, rowId: topup.userId,
        column: 'balanceKobo', value: topup.amountKobo, transactionId: tx.$id,
      });
      // Deposit accounting is posted atomically with the customer wallet credit.
      // The same verified deposit increases treasury cash and customer liability;
      // it is not revenue or profit.
      const financeEntries = [
        {
          accountId: 'business_main', accountType: 'business', entryType: 'verified_funding',
          direction: 'in', reference: 'topup:' + reference + ':treasury',
          reason: 'Verified OPay wallet deposit received into LogifyX treasury.',
        },
        {
          accountId: 'customer_' + topup.userId, accountType: 'liability', entryType: 'customer_wallet_liability',
          direction: 'increase', reference: 'topup:' + reference + ':liability',
          reason: 'Customer wallet liability created by verified OPay deposit.',
        },
      ];
      for (const entry of financeEntries) {
        const rowId = 'fin_' + randomUUID().replace(/-/g, '');
        await db.createRow({
          databaseId: 'logifyx', tableId: TABLES.finance, rowId,
          data: {
            payload: JSON.stringify({
              kind: 'customer_wallet_deposit', topupReference: reference,
              customerId: topup.userId, actorEmail: admin.email ?? '',
            }),
            accountId: entry.accountId, accountType: entry.accountType, entryType: entry.entryType,
            direction: entry.direction, amountKobo: topup.amountKobo, currency: 'NGN',
            reference: entry.reference, relatedReference: reference, status: 'posted',
            actorId: admin.$id, reason: entry.reason, createdAt: now,
          },
          transactionId: tx.$id,
        });
      }
      await updateRecord(TABLES.topups, reference, {
        status: 'credited', reviewedAt: now, reviewedBy: admin.email ?? '', creditedAt: now,
      }, tx.$id, { status: 'awaiting_verification', paymentMethod: 'opay_bank_transfer' });
      await db.updateTransaction({ transactionId: tx.$id, commit: true });
      response.status(200).json({ approved: true, amountKobo: topup.amountKobo });
    } catch (error) {
      try { await db.updateTransaction({ transactionId: tx.$id, rollback: true }); } catch { /* transaction may already be closed */ }
      throw error;
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Wallet request could not be processed.';
    const conflict = /conflict|transaction|already been reviewed/i.test(message);
    response.status(message.includes('Administrator') ? 403 : message.includes('Authentication') ? 401 : conflict ? 409 : 500)
      .json({ error: conflict ? 'This wallet request changed during review. Refresh and try again.' : message });
  }
}
