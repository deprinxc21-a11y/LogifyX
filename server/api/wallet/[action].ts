import { ID } from 'node-appwrite';
import { getAuthenticatedUser, getRecord, getTablesDB, createRecord, listRecords, TABLES, updateRecord, type StoredRecord } from '../_lib/appwrite.js';

type ApiResponse = { status: (code: number) => ApiResponse; json: (body: unknown) => void };
type Wallet = StoredRecord & { userId: string; balanceKobo: number };
type Topup = StoredRecord & { userId: string; amountKobo: number; currency: 'NGN'; status: string; createdAt: string };
type Ledger = StoredRecord & { userId: string; status: string; amount: number; createdAt: string };
type Product = StoredRecord & { name: string; price: number; published?: boolean; digitalFilePath?: string; digitalFileName?: string };
type Inventory = StoredRecord & { productId: number; status: string; account: string; password: string; notes: string };

const BASE: Record<number, { name: string; price: number; published: boolean }> = {
  1: { name: 'Telegram Premium Gift — 3 Months', price: 18000, published: true },
  2: { name: 'Telegram Premium Gift — 6 Months', price: 32000, published: true },
  3: { name: 'Telegram Premium Gift — 12 Months', price: 55000, published: true },
  4: { name: 'Canva Pro — 30-Day Subscription', price: 7500, published: true },
  5: { name: 'CapCut Pro — 30-Day Subscription', price: 8000, published: true },
  6: { name: 'Spotify Premium — 30-Day Plan', price: 6500, published: true },
  7: { name: 'YouTube Premium — 30-Day Plan', price: 8500, published: true },
  8: { name: 'Microsoft 365 Personal — 30 Days', price: 12000, published: true },
};

async function ensureWallet(userId: string): Promise<Wallet> {
  const existing = await getRecord<Wallet>(TABLES.wallets, userId);
  if (existing) return existing;
  try { await createRecord(TABLES.wallets, userId, { userId, balanceKobo: 0, updatedAt: new Date().toISOString() }); } catch {}
  const wallet = await getRecord<Wallet>(TABLES.wallets, userId);
  if (!wallet) throw new Error('Wallet could not be created.');
  return wallet;
}

async function paystack(path: string, method: 'GET' | 'POST', payload?: Record<string, unknown>) {
  const key = process.env.PAYSTACK_SECRET_KEY;
  if (!key) throw new Error('PAYSTACK_SECRET_KEY is not configured in Vercel yet.');
  const result = await fetch('https://api.paystack.co' + path, {
    method,
    headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
    ...(payload ? { body: JSON.stringify(payload) } : {}),
  });
  const json = await result.json() as { status?: boolean; message?: string; data?: Record<string, any> };
  if (!result.ok || !json.status || !json.data) throw new Error(json.message || 'Paystack could not process this request.');
  return json.data;
}

export default async function handler(request: Request, response: ApiResponse) {
  try {
    const action = new URL(request.url).pathname.split('/').pop();
    if (request.method !== 'POST') { response.status(405).json({ error: 'Method not allowed.' }); return; }
    const user = await getAuthenticatedUser(request);
    const body = await request.json() as Record<string, unknown>;
    const db = getTablesDB();

    if (action === 'bank-transfer-submit' || action === 'bank-submit') {
      const amount = Number(body.amount);
      const transferReference = typeof body.transferReference === 'string' ? body.transferReference.trim() : '';
      if (!Number.isSafeInteger(amount) || amount < 100 || amount > 5000000) {
        response.status(400).json({ error: 'Enter an amount between ₦100 and ₦5,000,000.' }); return;
      }
      if (transferReference.length < 5 || transferReference.length > 100) {
        response.status(400).json({ error: 'Enter the transfer reference shown on your bank receipt.' }); return;
      }
      await ensureWallet(user.$id);
      const reference = 'lxwb' + ID.unique().replace(/-/g, '');
      const now = new Date().toISOString();
      await createRecord(TABLES.topups, reference, {
        userId: user.$id, email: user.email ?? '', amountKobo: amount * 100, currency: 'NGN',
        paymentMethod: 'opay_bank_transfer', transferReference, status: 'awaiting_verification',
        createdAt: now,
      });
      response.status(201).json({ submitted: true, reference, status: 'awaiting_verification', amountKobo: amount * 100 });
      return;
    }

    if (action === 'initialize' || action === 'topup' || action === 'topup-initialize') {
      const amount = Number(body.amount);
      if (!Number.isSafeInteger(amount) || amount < 100 || amount > 5000000) {
        response.status(400).json({ error: 'Enter an amount between ₦100 and ₦5,000,000.' }); return;
      }
      if (!user.email) { response.status(400).json({ error: 'Your account email is unavailable. Please sign in again.' }); return; }
      const reference = 'lxw' + ID.unique().replace(/-/g, '');
      const amountKobo = amount * 100;
      await ensureWallet(user.$id);
      await createRecord(TABLES.topups, reference, { userId: user.$id, amountKobo, currency: 'NGN', status: 'pending', createdAt: new Date().toISOString() });
      try {
        const transaction = await paystack('/transaction/initialize', 'POST', {
          email: user.email, amount: amountKobo, currency: 'NGN', reference,
          callback_url: new URL(request.url).origin + '/?wallet_reference=' + encodeURIComponent(reference),
          metadata: { type: 'wallet_topup', user_id: user.$id },
        });
        response.status(200).json({ authorizationUrl: transaction.authorization_url, reference });
      } catch (error) {
        await updateRecord(TABLES.topups, reference, { status: 'initialization_failed' });
        throw error;
      }
      return;
    }

    if (action === 'verify' || action === 'topup-verify') {
      const reference = typeof body.reference === 'string' ? body.reference.trim() : '';
      if (!/^lxw[a-zA-Z0-9]{20,40}$/.test(reference)) { response.status(400).json({ error: 'Invalid wallet funding reference.' }); return; }
      const topup = await getRecord<Topup>(TABLES.topups, reference);
      if (!topup || topup.userId !== user.$id) { response.status(404).json({ error: 'This funding reference does not belong to your account.' }); return; }
      const ledgerId = 'c' + reference;
      const existing = await getRecord<Ledger>(TABLES.ledger, ledgerId);
      if (existing) { response.status(200).json({ verified: true, alreadyCredited: true }); return; }
      if (topup.status !== 'pending') { response.status(409).json({ error: 'This wallet funding request is no longer pending.' }); return; }
      const transaction = await paystack('/transaction/verify/' + encodeURIComponent(reference), 'GET');
      const metadata = transaction.metadata ?? {};
      const paid = transaction.status === 'success' && transaction.reference === reference &&
        Number(transaction.amount) === topup.amountKobo && transaction.currency === 'NGN' &&
        metadata.type === 'wallet_topup' && metadata.user_id === user.$id;
      if (!paid) { response.status(200).json({ verified: false, message: 'Paystack has not confirmed this wallet payment.' }); return; }
      const now = typeof transaction.paid_at === 'string' ? transaction.paid_at : new Date().toISOString();
      const tx = await db.createTransaction({ ttl: 60 });
      try {
        await db.createRow({
          databaseId: 'logifyx', tableId: TABLES.ledger, rowId: ledgerId,
          data: { userId: user.$id, status: 'successful', amount: topup.amountKobo, createdAt: now, payload: JSON.stringify({ userId: user.$id, type: 'credit', amountKobo: topup.amountKobo, reference, description: 'Paystack wallet funding', status: 'successful', createdAt: now }) },
          transactionId: tx.$id,
        });
        await db.incrementRowColumn({ databaseId: 'logifyx', tableId: TABLES.wallets, rowId: user.$id, column: 'balanceKobo', value: topup.amountKobo, transactionId: tx.$id });
        await db.updateRow({ databaseId: 'logifyx', tableId: TABLES.topups, rowId: reference, data: { userId: topup.userId, status: 'credited', amount: topup.amountKobo, createdAt: topup.createdAt, payload: JSON.stringify({ ...topup, status: 'credited', creditedAt: now, transactionId: String(transaction.id ?? '') }) }, transactionId: tx.$id });
        await db.updateTransaction({ transactionId: tx.$id, commit: true });
      } catch (error) {
        try { await db.updateTransaction({ transactionId: tx.$id, rollback: true }); } catch {}
        const credit = await getRecord<Ledger>(TABLES.ledger, ledgerId);
        if (!credit) throw error;
      }
      response.status(200).json({ verified: true, reference, amountKobo: topup.amountKobo });
      return;
    }

    if (action === 'purchase') {
      const items = body.items;
      if (!Array.isArray(items) || items.length < 1 || items.length > 20) { response.status(400).json({ error: 'Your shopping cart is empty or invalid.' }); return; }
      if (!user.email) { response.status(400).json({ error: 'Your account email is unavailable.' }); return; }
      const [savedProducts, inventory] = await Promise.all([
        listRecords<Product>(TABLES.catalogue),
        listRecords<Inventory>(TABLES.inventory),
      ]);
      const products = new Map(savedProducts.map(p => [Number(p.id), p]));
      const orderItems: Array<{ id: number; name: string; quantity: number; unitPrice: number }> = [];
      let amount = 0;
      for (const raw of items as Array<Record<string, unknown>>) {
        const id = Number(raw.id), quantity = Number(raw.quantity);
        const product = products.get(id) ?? (BASE[id] ? { id: String(id), ...BASE[id] } as Product : undefined);
        if (!product || product.published === false || !Number.isInteger(quantity) || quantity < 1 || quantity > 20 || !Number.isFinite(product.price) || product.price <= 0) {
          response.status(400).json({ error: 'A product or quantity in your cart is invalid.' }); return;
        }
        orderItems.push({ id, name: product.name, quantity, unitPrice: product.price });
        amount += product.price * quantity * 100;
      }
      if (!Number.isSafeInteger(amount) || amount < 1) { response.status(400).json({ error: 'The order total is invalid.' }); return; }
      const wallet = await ensureWallet(user.$id);
      if (wallet.balanceKobo < amount) { response.status(400).json({ error: 'Insufficient wallet balance. Please fund your wallet or use OPay checkout.' }); return; }

      const reference = 'lx' + ID.unique().replace(/-/g, '');
      const now = new Date().toISOString();
      const free = inventory.filter(item => item.status === 'available');
      const claimed: Inventory[] = [];
      const deliveredAccounts: Array<Record<string, unknown>> = [];
      const deliveredFiles: Array<Record<string, unknown>> = [];
      let canDeliver = true;
      for (const line of orderItems) {
        const product = products.get(line.id);
        if (product?.digitalFilePath) {
          deliveredFiles.push({ productId: line.id, productName: line.name, fileName: product.digitalFileName || 'download', storagePath: product.digitalFilePath });
          continue;
        }
        const matches = free.filter(item => item.productId === line.id && !claimed.some(c => c.id === item.id));
        if (matches.length < line.quantity) { canDeliver = false; break; }
        claimed.push(...matches.slice(0, line.quantity));
        for (const stock of matches.slice(0, line.quantity)) deliveredAccounts.push({ productId: line.id, productName: line.name, account: stock.account, password: stock.password, notes: stock.notes });
      }
      const fulfillmentStatus = canDeliver ? 'delivered' : 'awaiting_stock';
      const order = {
        id: reference, userId: user.$id, email: user.email, amount, currency: 'NGN', items: orderItems,
        status: 'paid', paymentMethod: 'wallet', paymentStatus: 'paid', fulfillmentStatus,
        deliveredAccounts: canDeliver ? deliveredAccounts : [], deliveredFiles: canDeliver ? deliveredFiles : [],
        createdAt: now, paidAt: now,
      };
      const tx = await db.createTransaction({ ttl: 60 });
      try {
        await db.decrementRowColumn({ databaseId: 'logifyx', tableId: TABLES.wallets, rowId: user.$id, column: 'balanceKobo', value: amount, min: 0, transactionId: tx.$id });
        const ledgerId = 'd' + reference;
        const ledger = { userId: user.$id, type: 'debit', amountKobo: amount, reference, description: 'Purchase from LogifyX marketplace', status: 'successful', createdAt: now };
        await db.createRow({ databaseId: 'logifyx', tableId: TABLES.ledger, rowId: ledgerId, data: { userId: user.$id, status: 'successful', amount, createdAt: now, payload: JSON.stringify(ledger) }, transactionId: tx.$id });
        await db.createRow({ databaseId: 'logifyx', tableId: TABLES.orders, rowId: reference, data: { userId: user.$id, email: user.email, amount, status: 'paid', createdAt: now, payload: JSON.stringify(order) }, transactionId: tx.$id });
        if (canDeliver) {
          for (const stock of claimed) {
            const updated = { ...stock, status: 'assigned', assignedOrder: reference, assignedTo: user.$id };
            await db.updateRow({ databaseId: 'logifyx', tableId: TABLES.inventory, rowId: stock.id, data: { userId: user.$id, status: 'assigned', productId: stock.productId, createdAt: stock.createdAt, payload: JSON.stringify(updated) }, transactionId: tx.$id });
          }
        }
        await db.updateTransaction({ transactionId: tx.$id, commit: true });
      } catch (error) {
        try { await db.updateTransaction({ transactionId: tx.$id, rollback: true }); } catch {}
        const existingOrder = await getRecord(TABLES.orders, reference);
        if (!existingOrder) throw new Error('Wallet balance or stock changed during checkout. Refresh and try again.');
      }
      response.status(200).json({ purchased: true, reference, amount, balanceKobo: wallet.balanceKobo - amount, fulfillmentStatus });
      return;
    }

    response.status(404).json({ error: 'Wallet endpoint not found.' });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Wallet request could not be completed.';
    const status = message.includes('Authentication') ? 401 : message.includes('Insufficient') ? 400 : message.includes('PAYSTACK_SECRET_KEY') ? 503 : 500;
    response.status(status).json({ error: message });
  }
}
