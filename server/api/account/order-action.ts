import { getAuthenticatedUser, getRecord, getTablesDB, TABLES, updateRecord, type StoredRecord } from '../_lib/appwrite.js';

type ApiResponse = { status: (code: number) => ApiResponse; setHeader?: (name: string, value: string) => void; json: (body: unknown) => void };
type Order = StoredRecord & { userId?: string; email?: string; status?: string; paymentStatus?: string; transferReference?: string; fulfillmentStatus?: string; reservedInventoryIds?: string[] };
type Inventory = StoredRecord & { status?: string; orderId?: string };

export default async function handler(request: Request, response: ApiResponse) {
  response.setHeader?.('Cache-Control', 'private, no-store, max-age=0');
  response.setHeader?.('Vary', 'Authorization');
  if (request.method !== 'POST') { response.status(405).json({ error: 'Method not allowed.' }); return; }
  try {
    const user = await getAuthenticatedUser(request);
    const body = await request.json() as Record<string, unknown>;
    const orderId = String(body.orderId ?? '').trim();
    if (!/^lx[a-zA-Z0-9]{20,40}$/.test(orderId)) { response.status(400).json({ error: 'A valid order reference is required.' }); return; }

    const order = await getRecord<Order>(TABLES.orders, orderId);
    if (!order || (order.userId !== user.$id && !(user.emailVerification === true && order.email?.toLowerCase() === String(user.email || '').toLowerCase()))) {
      response.status(404).json({ error: 'Order not found for this account.' }); return;
    }
    if (['cancelled', 'canceled'].includes(String(order.status).toLowerCase())) {
      response.status(200).json({ cancelled: true, alreadyCancelled: true, message: 'This order is already cancelled.' }); return;
    }
    if (order.status !== 'pending' || order.paymentStatus !== 'awaiting_customer_transfer' || String(order.transferReference || '').trim()) {
      response.status(409).json({ error: 'This order can no longer be cancelled automatically. If you have already transferred money or payment is under review, contact LogifyX support so the payment can be checked safely.' }); return;
    }

    const inventoryIds = Array.isArray(order.reservedInventoryIds) ? order.reservedInventoryIds.filter((id): id is string => typeof id === 'string' && id.length > 0) : [];
    const db = getTablesDB();
    const tx = await db.createTransaction({ ttl: 60 });
    try {
      for (const inventoryId of inventoryIds) {
        const stock = await getRecord<Inventory>(TABLES.inventory, inventoryId);
        if (!stock || stock.status !== 'reserved' || stock.orderId !== orderId) {
          throw new Error('The stock reservation no longer matches this order. No cancellation was committed; support review is required.');
        }
        await updateRecord(TABLES.inventory, inventoryId, {
          status: 'available', orderId: '', reservedAt: '', reservationExpiresAt: '', reservedByUserId: '',
        }, tx.$id, { status: 'reserved', orderId: orderId });
      }
      await updateRecord(TABLES.orders, orderId, {
        status: 'cancelled',
        paymentStatus: 'cancelled_by_customer',
        fulfillmentStatus: 'cancelled',
        cancelledAt: new Date().toISOString(),
        cancellationReason: 'Customer cancelled before submitting payment reference.',
      }, tx.$id, {
        status: 'pending',
        paymentStatus: 'awaiting_customer_transfer',
        transferReference: order.transferReference,
      });
      await db.updateTransaction({ transactionId: tx.$id, commit: true });
    } catch (error) {
      try { await db.updateTransaction({ transactionId: tx.$id, rollback: true }); } catch { /* transaction may already be closed */ }
      const latest = await getRecord<Order>(TABLES.orders, orderId);
      if (['cancelled', 'canceled'].includes(String(latest?.status).toLowerCase())) {
        response.status(200).json({ cancelled: true, alreadyCancelled: true, message: 'This order is already cancelled.' }); return;
      }
      throw error;
    }
    response.status(200).json({ cancelled: true, orderId, message: 'Your unpaid order was cancelled and its reserved stock was released. No wallet refund was needed.' });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Order cancellation could not be completed.';
    const status = /Authentication required/i.test(message) ? 401 : /not found for this account/i.test(message) ? 404 : /no longer be cancelled|reservation no longer matches|changed before transaction staging/i.test(message) ? 409 : 500;
    response.status(status).json({ error: status === 500 ? 'Order cancellation could not be completed safely. Please refresh and try again.' : message });
  }
}
