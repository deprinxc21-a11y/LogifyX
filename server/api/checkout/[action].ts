import { randomUUID } from 'node:crypto';
import { createRecord, getRecord, listRecords, TABLES, updateRecord, type StoredRecord } from '../_lib/appwrite.js';

type OrderItem = { id: number; name: string; quantity: number; unitPrice: number };
type Product = StoredRecord & { name: string; price: number; published?: boolean; digitalFilePath?: string; digitalFileName?: string };
type Inventory = StoredRecord & { productId: number; status: string; account: string; password: string; notes: string };
type Order = StoredRecord & {
  userId?: string; email: string; amount: number; currency: 'NGN'; items: OrderItem[];
  status: string; fulfillmentStatus: string; paymentMethod: string;
  transferReference?: string; paymentStatus?: string; deliveredAccounts?: unknown[]; deliveredFiles?: unknown[];
};

const BANK = { bankName: 'OPay', accountName: 'TIMOTHY CHISOM OGUGBUAJA', accountNumber: '6111768308' };
const BASE_PRODUCTS: Record<number, { name: string; price: number; published: boolean }> = {
  1: { name: 'Telegram Premium Gift — 3 Months', price: 18000, published: true },
  2: { name: 'Telegram Premium Gift — 6 Months', price: 32000, published: true },
  3: { name: 'Telegram Premium Gift — 12 Months', price: 55000, published: true },
  4: { name: 'Canva Pro — 30-Day Subscription', price: 7500, published: true },
  5: { name: 'CapCut Pro — 30-Day Subscription', price: 8000, published: true },
  6: { name: 'Spotify Premium — 30-Day Plan', price: 6500, published: true },
  7: { name: 'YouTube Premium — 30-Day Plan', price: 8500, published: true },
  8: { name: 'Microsoft 365 Personal — 30 Days', price: 12000, published: true },
};

type ApiResponse = { status: (code: number) => ApiResponse; json: (body: unknown) => void };

async function fulfil(reference: string, order: Order) {
  if (order.fulfillmentStatus === 'delivered') return 'delivered';
  const [products, inventory] = await Promise.all([
    listRecords<Product>(TABLES.catalogue),
    listRecords<Inventory>(TABLES.inventory),
  ]);
  const productMap = new Map(products.map(p => [Number(p.id), p]));
  const free = inventory.filter(x => x.status === 'available');
  const claimed: Inventory[] = [];
  const deliveredAccounts: unknown[] = [];
  const deliveredFiles: unknown[] = [];
  for (const line of order.items) {
    const product = productMap.get(line.id);
    const path = typeof product?.digitalFilePath === 'string' ? product.digitalFilePath : '';
    if (path) {
      deliveredFiles.push({ productId: line.id, productName: line.name, fileName: product?.digitalFileName || 'download', storagePath: path });
      continue;
    }
    const matches = free.filter(x => x.productId === line.id && !claimed.some(c => c.id === x.id));
    if (matches.length < line.quantity) {
      await updateRecord(TABLES.orders, reference, { fulfillmentStatus: 'awaiting_stock' });
      return 'awaiting_stock';
    }
    for (const item of matches.slice(0, line.quantity)) {
      claimed.push(item);
      deliveredAccounts.push({ productId: line.id, productName: line.name, account: item.account, password: item.password, notes: item.notes });
    }
  }
  for (const item of claimed) await updateRecord(TABLES.inventory, item.id, { status: 'assigned', assignedOrder: reference, assignedTo: order.userId || order.email });
  await updateRecord(TABLES.orders, reference, {
    fulfillmentStatus: 'delivered', deliveredAccounts, deliveredFiles, deliveredAt: new Date().toISOString(),
  });
  return 'delivered';
}

export default async function handler(request: Request, response: ApiResponse) {
  try {
    if (request.method === 'POST' && request.url?.includes('/admin/orders/')) {
      const { requireAdmin } = await import('../_lib/appwrite.js');
      await requireAdmin(request);
      const match = request.url.match(/\/api\/admin\/orders\/([^/?]+)\/(approve|reject)/);
      if (!match) { response.status(404).json({ error: 'Order action not found.' }); return; }
      const [, reference, action] = match;
      const order = await getRecord<Order>(TABLES.orders, decodeURIComponent(reference));
      if (!order) { response.status(404).json({ error: 'Order not found.' }); return; }
      if (action === 'reject') {
        if (order.status === 'paid') { response.status(409).json({ error: 'A paid order cannot be rejected.' }); return; }
        await updateRecord(TABLES.orders, order.id, { status: 'payment_rejected', paymentStatus: 'rejected', rejectedAt: new Date().toISOString() });
        response.status(200).json({ rejected: true });
        return;
      }
      if (order.status === 'paid') { response.status(200).json({ approved: true, alreadyApproved: true, fulfillmentStatus: order.fulfillmentStatus }); return; }
      if (order.paymentStatus !== 'awaiting_verification' || !order.transferReference) {
        response.status(409).json({ error: 'Customer has not submitted a transfer reference.' }); return;
      }
      const paidAt = new Date().toISOString();
      await updateRecord(TABLES.orders, order.id, { status: 'paid', paymentStatus: 'approved_manually', paidAt, approvedAt: paidAt, approvedBy: 'deprinxc21@gmail.com' });
      const fulfillmentStatus = await fulfil(order.id, { ...order, status: 'paid' });
      response.status(200).json({ approved: true, fulfillmentStatus });
      return;
    }

    if (request.method === 'GET' && request.url?.includes('/admin/orders')) {
      const { requireAdmin } = await import('../_lib/appwrite.js');
      await requireAdmin(request);
      const orders = await listRecords<Order>(TABLES.orders);
      response.status(200).json({ orders: orders.sort((a,b)=>String(b.createdAt).localeCompare(String(a.createdAt))) });
      return;
    }

    if (request.method !== 'POST') { response.status(405).json({ error: 'Method not allowed.' }); return; }
    const body = await request.json() as Record<string, unknown>;

    if (request.url?.includes('/checkout/initialize')) {
      const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 320) {
        response.status(400).json({ error: 'Enter a valid email address.' }); return;
      }
      let user: { $id: string; email: string } | null = null;
      if (request.headers.get('authorization')) {
        user = await (await import('../_lib/appwrite.js')).getAuthenticatedUser(request) as any;
      }
      if (user && user.email.toLowerCase() !== email) {
        response.status(400).json({ error: 'Use the email address on your signed-in account.' }); return;
      }
      if (!Array.isArray(body.items) || body.items.length < 1 || body.items.length > 20) {
        response.status(400).json({ error: 'Your shopping bag is empty or too large.' }); return;
      }
      const products = await listRecords<Product>(TABLES.catalogue);
      const items: OrderItem[] = [];
      let amount = 0;
      for (const raw of body.items as Array<Record<string, unknown>>) {
        const id = Number(raw.id), quantity = Number(raw.quantity);
        const product = products.find(p => Number(p.id) === id) ?? (BASE_PRODUCTS[id] ? { id: String(id), ...BASE_PRODUCTS[id] } as Product : undefined);
        if (!product || product.published === false || !Number.isInteger(quantity) || quantity < 1 || quantity > 20 || !Number.isFinite(product.price) || product.price <= 0) {
          response.status(400).json({ error: 'A product or quantity in your bag is invalid.' }); return;
        }
        items.push({ id, name: product.name, quantity, unitPrice: product.price });
        amount += product.price * quantity * 100;
      }
      if (!Number.isSafeInteger(amount) || amount < 1) { response.status(400).json({ error: 'The order total is invalid.' }); return; }
      const reference = 'lx' + randomUUID().replace(/-/g, '');
      const now = new Date().toISOString();
      const order = {
        id: reference, ...(user ? { userId: user.$id } : {}), email, amount, currency: 'NGN',
        items, status: 'pending', fulfillmentStatus: 'not_started', paymentMethod: 'opay_manual_transfer',
        paymentStatus: 'awaiting_customer_transfer', createdAt: now,
      };
      await createRecord(TABLES.orders, reference, order);
      response.status(200).json({ reference, amount, currency: 'NGN', bank: BANK, paymentStatus: order.paymentStatus });
      return;
    }

    if (request.url?.includes('/checkout/verify')) {
      const reference = typeof body.reference === 'string' ? body.reference.trim() : '';
      const transferReference = typeof body.transferReference === 'string' ? body.transferReference.trim() : '';
      if (!/^lx[a-zA-Z0-9]{20,40}$/.test(reference) || transferReference.length < 4 || transferReference.length > 100) {
        response.status(400).json({ error: 'Enter your valid order reference and OPay transfer reference.' }); return;
      }
      const order = await getRecord<Order>(TABLES.orders, reference);
      if (!order) { response.status(404).json({ error: 'Order reference was not found.' }); return; }
      if (order.status === 'paid') { response.status(200).json({ verified: true, alreadyPaid: true }); return; }
      if (order.userId) {
        const user = await (await import('../_lib/appwrite.js')).getAuthenticatedUser(request);
        if (order.userId !== user.$id) { response.status(403).json({ error: 'This order belongs to another account.' }); return; }
      } else if (request.headers.get('authorization')) {
        // If a guest later signs in, still reject malformed or expired bearer tokens.
        await (await import('../_lib/appwrite.js')).getAuthenticatedUser(request);
      }
      await updateRecord(TABLES.orders, reference, {
        transferReference, paymentStatus: 'awaiting_verification',
        transferSubmittedAt: new Date().toISOString(),
      });
      response.status(200).json({ verified: false, pendingApproval: true, message: 'Transfer reference submitted. Your order will be processed after the payment is confirmed by LogifyX.' });
      return;
    }
    response.status(404).json({ error: 'Checkout endpoint not found.' });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'The checkout request could not be processed.';
    const status = message.includes('Administrator') ? 403 : message.includes('Authentication') ? 401 : 500;
    response.status(status).json({ error: message });
  }
}
