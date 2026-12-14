import { Query } from 'node-appwrite';
import { getTablesDB, listRecords, requireAdmin, TABLES, type StoredRecord } from '../_lib/appwrite.js';

type Res = { status: (code: number) => Res; setHeader?: (name: string, value: string) => void; json: (body: unknown) => void };
const DATABASE_ID = 'logifyx';
const TABLE_ID = TABLES.finance;
const BUSINESS_ID = 'business_main';
const money = (value: unknown) => Number.isSafeInteger(Number(value)) ? Number(value) : 0;

export default async function handler(request: Request, response: Res) {
  response.setHeader?.('Cache-Control', 'private, no-store, max-age=0');
  response.setHeader?.('Pragma', 'no-cache');
  response.setHeader?.('Vary', 'Authorization');
  try {
    const admin = await requireAdmin(request);
    const db = getTablesDB();
    if (request.method === 'GET') {
      const rawRows: any[] = [];
      while (true) {
        const queries = [Query.limit(100), Query.orderDesc('createdAt'), ...(rawRows.length ? [Query.cursorAfter(rawRows[rawRows.length - 1].$id)] : [])];
        const page = await db.listRows({ databaseId: DATABASE_ID, tableId: TABLE_ID, queries });
        rawRows.push(...page.rows);
        if (page.rows.length < 100) break;
      }
      const rows = rawRows.map((row: any) => {
        let payload: any = {};
        try { payload = JSON.parse(String(row.payload || '{}')); } catch { /* keep row metadata */ }
        return { ...payload, id: row.$id, accountId: row.accountId, accountType: row.accountType, entryType: row.entryType, direction: row.direction, amountKobo: money(row.amountKobo), reference: row.reference, relatedReference: row.relatedReference || '', status: row.status, reason: row.reason || '', createdAt: row.createdAt };
      });
      const business = rows.filter((r: any) => r.accountId === BUSINESS_ID && r.status === 'posted');
      const cashFlowTypes = new Set(['verified_funding', 'verified_order_payment', 'business_withdrawal', 'supplier_payment', 'business_expense']);
      const cashBalanceKobo = business.filter((r: any) => cashFlowTypes.has(r.entryType)).reduce((sum: number, r: any) => sum + (r.direction === 'in' ? r.amountKobo : r.direction === 'out' ? -r.amountKobo : 0), 0);
      const customerWalletLiabilityKobo = rows
        .filter((r: any) => r.accountType === 'liability' && r.entryType === 'customer_wallet_liability' && r.status === 'posted')
        .reduce((sum: number, r: any) => sum + (r.direction === 'increase' ? r.amountKobo : r.direction === 'decrease' ? -r.amountKobo : 0), 0);
      const customerOrderLiabilityKobo = rows
        .filter((r: any) => r.accountType === 'liability' && r.entryType === 'customer_order_liability' && r.status === 'posted')
        .reduce((sum: number, r: any) => sum + (r.direction === 'increase' ? r.amountKobo : r.direction === 'decrease' ? -r.amountKobo : 0), 0);
      const grossSalesKobo = rows
        .filter((r: any) => r.accountType === 'revenue' && ['wallet_sale', 'direct_sale'].includes(r.entryType) && r.status === 'posted' && r.direction === 'increase')
        .reduce((sum: number, r: any) => sum + r.amountKobo, 0);
      const costOfGoodsSoldKobo = rows
        .filter((r: any) => r.accountType === 'expense' && r.entryType === 'cost_of_goods_sold' && r.status === 'posted' && r.direction === 'increase')
        .reduce((sum: number, r: any) => sum + r.amountKobo, 0);
      const reservedKobo = business.filter((r: any) => r.entryType === 'allocation_reserve' && r.direction === 'reserve').reduce((s: number, r: any) => s + r.amountKobo, 0)
        - business.filter((r: any) => r.entryType === 'allocation_release' && r.direction === 'release').reduce((s: number, r: any) => s + r.amountKobo, 0);
      const snapshots = rows.filter((r: any) => r.entryType === 'supplier_balance_snapshot').reduce((map: Record<string, any>, r: any) => {
        if (!map[r.accountId] || new Date(r.createdAt).getTime() > new Date(map[r.accountId].createdAt).getTime()) map[r.accountId] = r;
        return map;
      }, {});
      response.status(200).json({ business: { accountId: BUSINESS_ID, cashBalanceKobo, reservedKobo: Math.max(0, reservedKobo), availableKobo: Math.max(0, cashBalanceKobo - reservedKobo) }, customerWalletLiabilityKobo: Math.max(0, customerWalletLiabilityKobo), customerOrderLiabilityKobo: Math.max(0, customerOrderLiabilityKobo), grossSalesKobo, costOfGoodsSoldKobo, supplierSnapshots: Object.values(snapshots), entries: rows });
      return;
    }
    if (request.method !== 'POST') { response.status(405).json({ error: 'Method not allowed.' }); return; }
    const body = await request.json() as Record<string, unknown>;
    const kind = String(body.kind || '');
    const amountNaira = Number(body.amountNaira);
    const reference = String(body.reference || '').trim();
    const reason = String(body.reason || '').trim();
    const supplier = String(body.supplier || '').trim();
    if (!Number.isSafeInteger(amountNaira) || amountNaira <= 0 || amountNaira > 100000000 || !reference || reference.length > 100 || !reason || reason.length > 256) {
      response.status(400).json({ error: 'Enter a valid positive whole-Naira amount, unique reference and reason.' }); return;
    }
    if (!['business_funding', 'supplier_balance_snapshot'].includes(kind)) {
      response.status(400).json({ error: 'Unsupported finance entry type.' }); return;
    }
    if (kind === 'supplier_balance_snapshot' && (!supplier || supplier.length > 60)) {
      response.status(400).json({ error: 'Enter the supplier name for this balance snapshot.' }); return;
    }
    if (kind === 'business_funding') {
      const normalize = (value: unknown) => String(value ?? '').replace(/\\s+/g, '').toLowerCase();
      const [topups, orders, providerOrders] = await Promise.all([
        listRecords<StoredRecord>(TABLES.topups),
        listRecords<StoredRecord>(TABLES.orders),
        listRecords<StoredRecord>(TABLES.providerOrders),
      ]);
      const normalized = normalize(reference);
      const alreadyRecorded = [...topups, ...orders, ...providerOrders].some(row =>
        normalized && normalize(row.transferReference) === normalized &&
        row.status !== 'rejected' && row.status !== 'payment_rejected' && row.paymentStatus !== 'rejected'
      );
      if (alreadyRecorded) {
        response.status(409).json({ error: 'That reference is already attached to a customer payment. Its treasury receipt is recorded through the customer payment approval flow; do not record it again as business funding.' });
        return;
      }
    }
    const accountId = kind === 'business_funding' ? BUSINESS_ID : 'supplier_' + supplier.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 60);
    const accountType = kind === 'business_funding' ? 'business' : 'supplier';
    const entryType = kind === 'business_funding' ? 'verified_funding' : 'supplier_balance_snapshot';
    const direction = kind === 'business_funding' ? 'in' : 'snapshot';
    const amountKobo = amountNaira * 100;
    const now = new Date().toISOString();
    const rowId = 'fin_' + crypto.randomUUID().replace(/-/g, '');
    try {
      await db.createRow({ databaseId: DATABASE_ID, tableId: TABLE_ID, rowId, data: {
        payload: JSON.stringify({ kind, supplier, actorEmail: admin.email || '', note: reason }),
        accountId, accountType, entryType, direction, amountKobo, currency: 'NGN',
        reference, relatedReference: String(body.relatedReference || '').slice(0, 100),
        status: 'posted', actorId: admin.$id, reason, createdAt: now,
      } });
    } catch (error) {
      const message = error instanceof Error ? error.message : '';
      if (/unique|duplicate|already exists|conflict/i.test(message)) { response.status(409).json({ error: 'That finance reference has already been recorded.' }); return; }
      throw error;
    }
    response.status(201).json({ saved: true, entry: { id: rowId, accountId, accountType, entryType, direction, amountKobo, currency: 'NGN', reference, status: 'posted', reason, createdAt: now } });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Finance request failed.';
    const code = message.includes('Administrator') ? 403 : message.includes('Authentication') ? 401 : 500;
    response.status(code).json({ error: message });
  }
}
