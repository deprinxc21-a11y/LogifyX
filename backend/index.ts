import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { ai, auth, db, error, increment, json, requireAuth, requireAdminEmailAllowlist, router, secrets, storage } from '@appdeploy/sdk';

const ORDER_TABLE = 'logifyx_orders';
const INVENTORY_TABLE = 'logifyx_inventory';
const PRODUCT_TABLE = 'logifyx_catalogue';
const ADMIN_EMAILS = ['deprinxc21@gmail.com'];
const PRODUCTS: Record<number, { name: string; price: number; category: string; description: string; oldPrice?: number; badge?: string; tag: string; published?: boolean }> = {
  1: { name: 'Telegram Premium Gift — 3 Months', price: 18000, oldPrice: 22000, category: 'Telegram Premium', description: 'A three-month Telegram Premium gift plan. Confirm recipient details and availability before fulfilment.', badge: 'Featured', tag: 'PREMIUM GIFT' },
  2: { name: 'Telegram Premium Gift — 6 Months', price: 32000, oldPrice: 39000, category: 'Telegram Premium', description: 'A six-month Telegram Premium gift plan for a recipient username you provide.', badge: 'Popular', tag: 'PREMIUM GIFT' },
  3: { name: 'Telegram Premium Gift — 12 Months', price: 55000, oldPrice: 65000, category: 'Telegram Premium', description: 'A twelve-month Telegram Premium gift plan. Availability is confirmed before fulfilment.', badge: 'Best value', tag: 'ANNUAL PLAN' },
  4: { name: 'Canva Pro — 30-Day Subscription', price: 7500, category: 'Creative tools', description: 'A sample 30-day Canva Pro subscription listing for design and content workflows.', badge: 'Creative pick', tag: 'CREATIVE TOOLS' },
  5: { name: 'CapCut Pro — 30-Day Subscription', price: 8000, category: 'Creative tools', description: 'A sample 30-day CapCut Pro subscription listing for video editing workflows.', tag: 'VIDEO TOOLS' },
  6: { name: 'Spotify Premium — 30-Day Plan', price: 6500, category: 'Streaming', description: 'A sample 30-day Spotify Premium subscription listing. Confirm current availability before fulfilment.', tag: 'STREAMING' },
  7: { name: 'YouTube Premium — 30-Day Plan', price: 8500, category: 'Streaming', description: 'A sample 30-day YouTube Premium subscription listing. Confirm current availability before fulfilment.', tag: 'STREAMING' },
  8: { name: 'Microsoft 365 Personal — 30 Days', price: 12000, category: 'Productivity', description: 'A sample 30-day Microsoft 365 Personal subscription listing for productivity tools.', badge: 'Work essentials', tag: 'PRODUCTIVITY' },
  9: { name: 'Foreign X Account — 7–10 Years Old, 30+ Followers', price: 0, category: 'X/Twitter accounts', description: 'Reference label supplied: foreign X account, 7–10 years old, with 30+ followers. Availability and permitted transfer method must be confirmed.', tag: 'DRAFT LISTING', published: false },
  10: { name: 'Fresh Facebook Account — All Countries', price: 0, category: 'Facebook accounts', description: 'Reference label supplied: fresh Facebook accounts for all countries. Details, availability and permitted transfer method must be confirmed.', tag: 'DRAFT LISTING', published: false },
  11: { name: 'X/Twitter Account — Below 50 Followers', price: 0, category: 'X/Twitter accounts', description: 'Reference label supplied: X/Twitter accounts below 50 followers. Account age, country and availability were not specified.', tag: 'DRAFT LISTING', published: false },
  12: { name: 'X/Twitter Account — With Followers', price: 0, category: 'X/Twitter accounts', description: 'Reference label was incomplete: X/Twitter account with followers. Follower range and other details must be confirmed.', tag: 'DRAFT LISTING', published: false },
  13: { name: 'Tutorials — Details to Be Added', price: 0, category: 'Tutorials', description: 'Reference category supplied: tutorials. Topics, format, contents and delivery method have not yet been provided.', tag: 'DRAFT LISTING', published: false },
};

type OrderItem = { id: number; name: string; quantity: number; unitPrice: number };
type DeliveredAccount = { productId: number; productName: string; account: string; password: string; notes: string };
type DeliveredFile = { productId: number; productName: string; fileName: string; storagePath: string };
type OrderRecord = {
  userId?: string;
  email: string;
  amount: number;
  currency: string;
  items: OrderItem[];
  status: string;
  fulfillmentStatus: string;
  deliveredAccounts?: DeliveredAccount[];
  deliveredFiles?: DeliveredFile[];
  createdAt: string;
};
type InventoryRecord = {
  productId: number;
  account: string;
  password: string;
  notes: string;
  status: 'available' | 'assigned';
  createdAt: string;
  assignedOrder?: string;
  assignedTo?: string;
};

async function paystackRequest(path: string, method: 'GET' | 'POST', payload?: Record<string, unknown>) {
  const secretKey = await secrets.readSecret('PAYSTACK_SECRET_KEY');
  const response = await fetch(`https://api.paystack.co${path}`, {
    method,
    headers: { Authorization: `Bearer ${secretKey}`, 'Content-Type': 'application/json' },
    ...(payload ? { body: JSON.stringify(payload) } : {}),
  });
  const result = await response.json() as { status?: boolean; message?: string; data?: Record<string, unknown> };
  if (!response.ok || !result.status || !result.data) throw new Error(result.message || 'Paystack could not process the request.');
  return result.data;
}

async function fulfillOrder(reference: string, order: OrderRecord) {
  if (order.fulfillmentStatus === 'delivered') return { fulfillmentStatus: 'delivered' };
  const cataloguePage = await db.list<Record<string, unknown> & { id: string }>(PRODUCT_TABLE, { limit: 100 });
  const managedProducts = new Map(cataloguePage.items.map(product => [Number(product.id), product]));
  const inventoryPage = await db.list<InventoryRecord>(INVENTORY_TABLE, { limit: 100 });
  const available = inventoryPage.items.filter(item => item.status === 'available');
  const assignments: Array<{ id: string; record: Record<string, unknown> }> = [];
  const delivered: DeliveredAccount[] = [];
  const deliveredFiles: DeliveredFile[] = [];
  for (const line of order.items) {
    const managed = managedProducts.get(line.id);
    const digitalFilePath = typeof managed?.digitalFilePath === 'string' ? managed.digitalFilePath : '';
    if (digitalFilePath) {
      deliveredFiles.push({ productId: line.id, productName: line.name, fileName: typeof managed?.digitalFileName === 'string' ? managed.digitalFileName : 'download', storagePath: digitalFilePath });
      continue;
    }
    const matching = available.filter(item => item.productId === line.id && !assignments.some(a => a.id === item.id));
    if (matching.length < line.quantity) {
      await db.tx.update(ORDER_TABLE, [{ id: reference, record: { fulfillmentStatus: 'awaiting_stock' }, if: { status: 'paid' } }], { patch: true });
      return { fulfillmentStatus: 'awaiting_stock' };
    }
    for (const item of matching.slice(0, line.quantity)) {
      assignments.push({ id: item.id, record: { status: 'assigned', assignedOrder: reference, assignedTo: order.userId ?? order.email } });
      delivered.push({
        productId: line.id,
        productName: line.name,
        account: item.account,
        password: item.password,
        notes: item.notes,
      });
    }
  }
  const writes = assignments.map(item => db.tx.update(INVENTORY_TABLE, [{
    id: item.id,
    record: item.record,
    if: { status: 'available' },
  }], { patch: true }));
  writes.push(db.tx.update(ORDER_TABLE, [{
    id: reference,
    record: { fulfillmentStatus: 'delivered', deliveredAccounts: delivered, deliveredFiles, deliveredAt: new Date().toISOString() },
    if: { status: 'paid' },
  }], { patch: true }));
  await db.transact(writes);
  return { fulfillmentStatus: 'delivered' };
}

async function confirmAndRecord(reference: string) {
  const [order] = await db.get<OrderRecord>(ORDER_TABLE, [reference], { consistent: true });
  if (!order) return { verified: false, message: 'Order reference was not found.' };
  const transaction = await paystackRequest(`/transaction/verify/${encodeURIComponent(reference)}`, 'GET');
  const paid = transaction.status === 'success'
    && transaction.reference === reference
    && transaction.amount === order.amount
    && transaction.currency === order.currency;
  if (!paid) return { verified: false, message: 'Payment is not confirmed.' };
  await db.tx.update(ORDER_TABLE, [{
    id: reference,
    record: {
      status: 'paid',
      paidAt: typeof transaction.paid_at === 'string' ? transaction.paid_at : new Date().toISOString(),
      transactionId: String(transaction.id ?? ''),
    },
  }], { patch: true });
  const result = await fulfillOrder(reference, { ...order, status: 'paid' });
  return { verified: true, reference, email: order.email, amount: order.amount, currency: order.currency, fulfillmentStatus: result.fulfillmentStatus };
}

const WALLET_TABLE = 'logifyx_wallets';
const TOPUP_TABLE = 'logifyx_wallet_topups';

type WalletRecord = { balanceKobo: number; updatedAt?: string };
type WalletTopupRecord = { userId: string; amountKobo: number; currency: 'NGN'; status: 'pending' | 'credited'; createdAt: string };

function walletLedgerTable(userId: string) {
  return `logifyx_wallet_ledger_${userId}`;
}

async function ensureWallet(userId: string): Promise<WalletRecord> {
  const [wallet] = await db.get<WalletRecord>(WALLET_TABLE, [userId], { consistent: true });
  if (wallet) return wallet;
  const [created] = await db.tx.add(WALLET_TABLE, [{ id: userId, balanceKobo: 0, updatedAt: new Date().toISOString() }]);
  if (created) return { balanceKobo: 0 };
  const [existing] = await db.get<WalletRecord>(WALLET_TABLE, [userId], { consistent: true });
  if (!existing) throw new Error('Wallet could not be created.');
  return existing;
}

async function confirmWalletTopup(reference: string) {
  const [topup] = await db.get<WalletTopupRecord>(TOPUP_TABLE, [reference], { consistent: true });
  if (!topup) return { verified: false, message: 'Wallet funding reference was not found.' };
  const ledgerTable = walletLedgerTable(topup.userId);
  const ledgerId = `credit-${reference}`;
  const [existingCredit] = await db.get<Record<string, unknown>>(ledgerTable, [ledgerId], { consistent: true });
  if (existingCredit) return { verified: true, alreadyCredited: true };
  if (topup.status !== 'pending') return { verified: false, message: 'Wallet funding is not pending.' };

  const transaction = await paystackRequest(`/transaction/verify/${encodeURIComponent(reference)}`, 'GET');
  const metadata = transaction.metadata as Record<string, unknown> | undefined;
  const paid = transaction.status === 'success'
    && transaction.reference === reference
    && transaction.amount === topup.amountKobo
    && transaction.currency === 'NGN'
    && metadata?.type === 'wallet_topup'
    && metadata?.user_id === topup.userId;
  if (!paid) return { verified: false, message: 'Wallet funding payment is not confirmed.' };

  await ensureWallet(topup.userId);
  const now = typeof transaction.paid_at === 'string' ? transaction.paid_at : new Date().toISOString();
  try {
    await db.transact([
      db.tx.add(ledgerTable, [{
        id: ledgerId, type: 'credit', amountKobo: topup.amountKobo,
        reference, description: 'Paystack wallet funding', status: 'successful', createdAt: now,
      }]),
      db.tx.update(WALLET_TABLE, [{
        id: topup.userId,
        record: { balanceKobo: increment(topup.amountKobo), updatedAt: now },
      }], { patch: true }),
      db.tx.update(TOPUP_TABLE, [{
        id: reference,
        record: { status: 'credited', creditedAt: now, transactionId: String(transaction.id ?? '') },
        if: { status: 'pending' },
      }], { patch: true }),
    ]);
  } catch (cause) {
    const [creditAfterRetry] = await db.get<Record<string, unknown>>(ledgerTable, [ledgerId], { consistent: true });
    if (!creditAfterRetry) throw cause;
  }
  return { verified: true, reference, amountKobo: topup.amountKobo };
}

function parseInventoryInput(raw: unknown, validProductIds: Set<number>) {
  const item = raw as { productId?: unknown; account?: unknown; password?: unknown; notes?: unknown };
  const productId = Number(item?.productId);
  const account = typeof item?.account === 'string' ? item.account.trim() : '';
  const password = typeof item?.password === 'string' ? item.password.trim() : '';
  const notes = typeof item?.notes === 'string' ? item.notes.trim() : '';
  if (!validProductIds.has(productId) || !account || !password || account.length > 500 || password.length > 500 || notes.length > 2000) return null;
  return { productId, account, password, notes, status: 'available' as const, createdAt: new Date().toISOString() };