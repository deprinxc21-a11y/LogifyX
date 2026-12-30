import { randomUUID } from 'node:crypto';
import { PRODUCTS } from '../products.js';
import { createRecord, getRecord, listRecords, TABLES, updateRecord, getTablesDB, type StoredRecord } from '../_lib/appwrite.js';

type OrderItem = { id: number; name: string; quantity: number; unitPrice: number };
type Product = StoredRecord & { name: string; price: number; published?: boolean; digitalFilePath?: string; digitalFileName?: string };
type Order = StoredRecord & {
  userId?: string; email: string; amount: number; currency: 'NGN'; items: OrderItem[];
  status: string; fulfillmentStatus: string; paymentMethod: string;
  transferReference?: string; paymentStatus?: string; deliveredAccounts?: unknown[]; deliveredFiles?: unknown[]; reservedInventoryIds?: string[];
};
type InventoryItem = StoredRecord & { productId:number; account:string; password?:string; status:string; orderId?:string; reservationExpiresAt?:string };

const BANK = { bankName: 'OPay', accountName: 'TIMOTHY CHISOM OGUGBUAJA', accountNumber: '6111768308' };
type ApiResponse = { status: (code: number) => ApiResponse; json: (body: unknown) => void };

async function commitOrderPaymentReview(
  reference:string,order:Order,action:'approve'|'reject',adminEmail:string,now:string,
):Promise<void> {
  if(order.status!=='pending'||order.paymentStatus!=='awaiting_verification'||
    typeof order.transferReference!=='string'||!order.transferReference.trim()) {
    throw new Error('This order is no longer awaiting verification of its submitted transfer reference.');
  }
  const db=getTablesDB();
  const tx=await db.createTransaction({ttl:60});
  try {
    await updateRecord(TABLES.orders,reference,action==='approve'
      ? {status:'paid',paymentStatus:'approved_manually',paidAt:now,approvedAt:now,approvedBy:adminEmail,approvedTransferReference:order.transferReference}
      : {status:'payment_rejected',paymentStatus:'rejected',rejectedAt:now,rejectedBy:adminEmail,rejectedTransferReference:order.transferReference},
      tx.$id,{
        status:'pending',paymentStatus:'awaiting_verification',
        transferReference:order.transferReference,
      });
    await db.updateTransaction({transactionId:tx.$id,commit:true});
  } catch(error) {
    try { await db.updateTransaction({transactionId:tx.$id,rollback:true}); } catch {}
    throw new Error('This order changed during payment review. Refresh and verify the original OPay transfer reference.');
  }
}

async function fulfil(reference: string, order: Order) {
  if (order.fulfillmentStatus === 'delivered') return 'delivered';
  const inventory = await listRecords<InventoryItem>(TABLES.inventory);
  const reservedIds = Array.isArray(order.reservedInventoryIds) ? order.reservedInventoryIds : [];
  if (reservedIds.length) {
    const byId = new Map(inventory.map(item => [item.id, item]));
    const reserved = reservedIds.map(id => byId.get(id));
    if (reserved.some(item => !item || item.status !== 'reserved' || item.orderId !== reference)) {
      await updateRecord(TABLES.orders, reference, { fulfillmentStatus: 'fulfillment_review' });
      return 'fulfillment_review';
    }
    const expected = order.items.reduce((sum, line) => sum + line.quantity, 0);
    if (reserved.length !== expected) {
      await updateRecord(TABLES.orders, reference, { fulfillmentStatus: 'fulfillment_review' });
      return 'fulfillment_review';
    }
    const products = await listRecords<Product>(TABLES.catalogue);
    const productMap = new Map<number, Product>(Object.entries(PRODUCTS).map(([id, product]) => [Number(id), { id, ...product } as Product]));
    for (const product of products) productMap.set(Number(product.id), product);
    const deliveredAccounts: unknown[] = [];
    const deliveredFiles: unknown[] = [];
    const used = new Set<string>();
    for (const line of order.items) {
      const matching = reserved.filter(item => Number(item!.productId) === line.id);
      if (matching.length !== line.quantity || matching.some(item => used.has(item!.id))) {
        await updateRecord(TABLES.orders, reference, { fulfillmentStatus: 'fulfillment_review' });
        return 'fulfillment_review';
      }
      const product = productMap.get(line.id);
      for (const item of matching) {
        used.add(item!.id);
        if (typeof item!.filePath === 'string' && item!.filePath.includes(':')) {
          deliveredFiles.push({ itemId: item!.id, productId: line.id, productName: line.name, fileName: item!.fileName || product?.digitalFileName || 'download', storagePath: item!.filePath });
        } else {
          deliveredAccounts.push({ productId: line.id, productName: line.name, account: item!.account || '', password: item!.password || '', notes: item!.notes || '' });
        }
      }
    }
    if (used.size !== reserved.length) {
      await updateRecord(TABLES.orders, reference, { fulfillmentStatus: 'fulfillment_review' });
      return 'fulfillment_review';
    }
    const db = getTablesDB();
    const tx = await db.createTransaction({ ttl: 60 });
    try {
      for (const item of reserved) {
        await updateRecord(TABLES.inventory, item!.id, {
          status: 'sold', customerEmail: order.email, soldAt: new Date().toISOString(),
        }, tx.$id, { status: 'reserved', orderId: reference });
      }
      await updateRecord(TABLES.orders, reference, {
        fulfillmentStatus: 'delivered', deliveredAccounts, deliveredFiles, deliveredAt: new Date().toISOString(),
      }, tx.$id, { status: 'paid' });
      await db.updateTransaction({ transactionId: tx.$id, commit: true });
      return 'delivered';
    } catch (error) {
      try { await db.updateTransaction({ transactionId: tx.$id, rollback: true }); } catch { /* transaction may already be closed */ }
      throw error;
    }
  }
  // Legacy orders without reserved inventory keep their existing product-file delivery path.
  const products = await listRecords<Product>(TABLES.catalogue);
  const productMap = new Map<number, Product>(Object.entries(PRODUCTS).map(([id, product]) => [Number(id), { id, ...product } as Product]));
  for (const product of products) productMap.set(Number(product.id), product);
  const deliveredFiles: unknown[] = [];
  for (const line of order.items) {
    const product = productMap.get(line.id);
    const path = typeof product?.digitalFilePath === 'string' ? product.digitalFilePath : '';
    if (!path) {
      await updateRecord(TABLES.orders, reference, { fulfillmentStatus: 'awaiting_stock' }, undefined, { status: 'paid' });
      return 'awaiting_stock';
    }
    deliveredFiles.push({ productId: line.id, productName: line.name, fileName: product?.digitalFileName || 'download', storagePath: path });
  }
  // Commit the legacy delivery result and order state atomically. Concurrent approval/retry
  // requests target the same order row; Appwrite rejects a conflicting transaction commit,
  // preventing two requests from independently completing the same delivery.
  const db = getTablesDB();
  const tx = await db.createTransaction({ ttl: 60 });
  try {
    await updateRecord(TABLES.orders, reference, {
      fulfillmentStatus: 'delivered', deliveredAccounts: [], deliveredFiles, deliveredAt: new Date().toISOString(),
    }, tx.$id, { status: 'paid' });
    await db.updateTransaction({ transactionId: tx.$id, commit: true });
    return 'delivered';
  } catch (error) {
    try { await db.updateTransaction({ transactionId: tx.$id, rollback: true }); } catch { /* transaction may already be closed */ }
    throw error;
  }
}

export default async function handler(request: Request, response: ApiResponse) {
  try {
    if (request.method === 'POST' && request.url?.includes('/admin/orders/')) {
      const { requireAdmin } = await import('../_lib/appwrite.js');
      const admin = await requireAdmin(request);
      const match = request.url.match(/\/api\/admin\/orders\/([^/?]+)\/(approve|reject)/);
      if (!match) { response.status(404).json({ error: 'Order action not found.' }); return; }
      const [, reference, action] = match;
      const order = await getRecord<Order>(TABLES.orders, decodeURIComponent(reference));
      if (!order) { response.status(404).json({ error: 'Order not found.' }); return; }
      if (action === 'reject') {
        if (order.status === 'paid') { response.status(409).json({ error: 'A paid order cannot be rejected.' }); return; }
        await commitOrderPaymentReview(order.id,order,'reject', admin.email ?? 'admin', new Date().toISOString());
        response.status(200).json({ rejected: true });
        return;
      }
      if (order.status === 'paid') {
        const fulfillmentStatus = order.fulfillmentStatus === 'delivered' ? 'delivered' : await fulfil(order.id, order);
        response.status(200).json({ approved: true, alreadyApproved: true, fulfillmentStatus });
        return;
      }
      if (order.paymentStatus !== 'awaiting_verification' || !order.transferReference) {
        response.status(409).json({ error: 'Customer has not submitted a transfer reference.' }); return;
      }
      const paidAt = new Date().toISOString();
      await commitOrderPaymentReview(order.id,order,'approve',admin.email ?? 'admin',paidAt);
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
      const storefrontRow = await getRecord<StoredRecord>('logifyx_banners', 'catalogue-appearance');
      const storefront = storefrontRow?.settings && typeof storefrontRow.settings === 'object' ? storefrontRow.settings as Record<string, unknown> : {};
      if (storefront.storeEnabled === false || storefront.catalogueEnabled === false) {
        response.status(503).json({ error: String(storefront.maintenanceMessage || 'The LogifyX catalogue is temporarily unavailable. Please try again later.') }); return;
      }
      const disabledProducts = new Set(Array.isArray(storefront.disabledProductIds) ? storefront.disabledProductIds.map(String) : []);
      const disabledCategories = new Set(Array.isArray(storefront.disabledCategories) ? storefront.disabledCategories.map((value: unknown) => String(value).trim().toLowerCase()) : []);
      const savedProducts = await listRecords<Product>(TABLES.catalogue);
      const productMap = new Map<number, Product>(Object.entries(PRODUCTS).map(([id, product]) => [Number(id), { id, ...product } as Product]));
      for (const product of savedProducts) productMap.set(Number(product.id), product);
      const items: OrderItem[] = [];
      let amount = 0;
      for (const raw of body.items as Array<Record<string, unknown>>) {
        const id = Number(raw.id), quantity = Number(raw.quantity);
        const product = productMap.get(id);
        if (!product || product.published === false || disabledProducts.has(String(id)) || disabledCategories.has(String(product.category || '').trim().toLowerCase()) || !Number.isInteger(quantity) || quantity < 1 || quantity > 20 || !Number.isFinite(product.price) || product.price <= 0) {
          response.status(400).json({ error: 'A product or quantity in your bag is invalid.' }); return;
        }
        items.push({ id, name: product.name, quantity, unitPrice: product.price });
        amount += product.price * quantity * 100;
      }
      if (!Number.isSafeInteger(amount) || amount < 1) { response.status(400).json({ error: 'The order total is invalid.' }); return; }
      const [inventory, pendingOrders] = await Promise.all([
        listRecords<InventoryItem>(TABLES.inventory),
        listRecords<StoredRecord>(TABLES.orders),
      ]);
      const ordersById=new Map(pendingOrders.map(order=>[String(order.id),order]));
      const nowMs=Date.now();
      const releasable=new Set<string>();
      for(const stock of inventory){
        if(stock.status!=='reserved'||!stock.reservationExpiresAt||Date.parse(stock.reservationExpiresAt)>nowMs)continue;
        const linkedOrder=ordersById.get(String(stock.orderId||''));
        const stillAwaitingTransfer=linkedOrder&&linkedOrder.status!=='paid'&&!linkedOrder.transferReference&&linkedOrder.paymentStatus==='awaiting_customer_transfer';
        if(!linkedOrder||stillAwaitingTransfer||linkedOrder.status==='payment_rejected'){
          // Expired reservations are released transactionally. Re-read both rows
          // after staging so a concurrent payment submission/approval cannot be
          // overwritten by this checkout's stale inventory snapshot.
          const releaseDb=getTablesDB();
          const releaseTx=await releaseDb.createTransaction({ttl:60});
          try{
            await updateRecord(TABLES.inventory,stock.id,{status:'available',orderId:'',reservedAt:'',reservationExpiresAt:'',reservedByUserId:''},releaseTx.$id,{status:'reserved',orderId:stock.orderId});
            const [latestStock,latestOrder]=await Promise.all([
              getRecord<InventoryItem>(TABLES.inventory,stock.id),
              stock.orderId?getRecord<StoredRecord>(TABLES.orders,String(stock.orderId)):Promise.resolve(null),
            ]);
            const latestStillAwaiting=latestOrder&&latestOrder.status!=='paid'&&!latestOrder.transferReference&&latestOrder.paymentStatus==='awaiting_customer_transfer';
            const stillExpired=latestStock?.status==='reserved'&&latestStock.orderId===stock.orderId&&Boolean(latestStock.reservationExpiresAt)&&Date.parse(latestStock.reservationExpiresAt)<=Date.now();
            const stillReleasable=(!latestOrder||latestStillAwaiting||latestOrder.status==='payment_rejected');
            if(!stillExpired||!stillReleasable)throw new Error('Reservation changed before expiry release could commit.');
            await releaseDb.updateTransaction({transactionId:releaseTx.$id,commit:true});
            releasable.add(stock.id);
          }catch{
            try{await releaseDb.updateTransaction({transactionId:releaseTx.$id,rollback:true});}catch{/* transaction may already be closed */}
            // Another checkout or payment action changed this reservation.
          }
        }
      }
      const refreshedInventory=inventory.filter(stock=>!releasable.has(stock.id));
      const selected:InventoryItem[]=[];
      const used=new Set<string>();
      for(const line of items){
        const candidates=refreshedInventory.filter(stock=>Number(stock.productId)===line.id&&stock.status==='available'&&!used.has(stock.id));
        if(candidates.length<line.quantity){
          response.status(409).json({error:'Insufficient stock for '+line.name+'. Available quantity: '+candidates.length+'. Please update your bag.'});
          return;
        }
        for(const stock of candidates.slice(0,line.quantity)){selected.push(stock);used.add(stock.id);}
      }
      const reference = 'lx' + randomUUID().replace(/-/g, '');
      const now = new Date().toISOString();
      const reservationExpiresAt=new Date(Date.now()+2*60*60*1000).toISOString();
      const order = {
        id: reference, ...(user ? { userId: user.$id } : {}), email, amount, currency: 'NGN',
        items, status: 'pending', fulfillmentStatus: 'not_started', paymentMethod: 'opay_manual_transfer',
        paymentStatus: 'awaiting_customer_transfer', createdAt: now,
        reservedInventoryIds:selected.map(stock=>stock.id),reservationExpiresAt,
      };
      const db=getTablesDB();
      const tx=await db.createTransaction({ttl:60});
      try{
        for(const stock of selected){
          await updateRecord(TABLES.inventory,stock.id,{
            status:'reserved',orderId:reference,reservedAt:now,reservationExpiresAt,
            reservedByUserId:user?.$id||'',
          },tx.$id,{status:'available'});
        }
        await createRecord(TABLES.orders,reference,order,tx.$id);
        await db.updateTransaction({transactionId:tx.$id,commit:true});
      }catch(error){
        try{await db.updateTransaction({transactionId:tx.$id,rollback:true});}catch{}
        throw error;
      }
      response.status(200).json({ reference, amount, currency: 'NGN', bank: BANK, paymentStatus: order.paymentStatus, reservationExpiresAt });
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
      // Verify ownership before returning even an already-paid state, so a
      // guessed or leaked registered-order reference cannot disclose status.
      if (order.userId) {
        const user = await (await import('../_lib/appwrite.js')).getAuthenticatedUser(request);
        if (order.userId !== user.$id) { response.status(403).json({ error: 'This order belongs to another account.' }); return; }
      } else if (request.headers.get('authorization')) {
        // If a guest later signs in, still reject malformed or expired bearer tokens.
        await (await import('../_lib/appwrite.js')).getAuthenticatedUser(request);
      }
      if (order.status === 'paid') { response.status(200).json({ verified: true, alreadyPaid: true }); return; }
      // Accept exactly one customer-supplied transfer reference. Once submitted,
      // only an administrator can review the original reference; customers cannot replace it.
      if (order.status !== 'pending' || order.paymentStatus !== 'awaiting_customer_transfer' ||
          (typeof order.transferReference === 'string' && order.transferReference.trim())) {
        response.status(409).json({ error: 'A transfer reference has already been submitted or this order is no longer accepting payment. Contact LogifyX support if you need help.' }); return;
      }
      const submittedAt = new Date().toISOString();
      const verifyDb = getTablesDB();
      const verifyTx = await verifyDb.createTransaction({ ttl: 60 });
      try {
        await updateRecord(TABLES.orders, reference, {
          transferReference, paymentStatus: 'awaiting_verification', transferSubmittedAt: submittedAt,
        }, verifyTx.$id, {
          status: 'pending', paymentStatus: 'awaiting_customer_transfer',
          transferReference: order.transferReference,
        });
        await verifyDb.updateTransaction({ transactionId: verifyTx.$id, commit: true });
      } catch (error) {
        try { await verifyDb.updateTransaction({ transactionId: verifyTx.$id, rollback: true }); } catch { /* transaction may already be closed */ }
        const latest = await getRecord<Order>(TABLES.orders, reference);
        if (latest?.status !== 'pending' || latest?.paymentStatus !== 'awaiting_customer_transfer' ||
            (typeof latest?.transferReference === 'string' && latest.transferReference.trim())) {
          response.status(409).json({ error: 'A transfer reference has already been submitted or this order is no longer accepting payment. Contact LogifyX support if you need help.' }); return;
        }
        throw error;
      }
      response.status(200).json({ verified: false, pendingApproval: true, message: 'Transfer reference submitted. Your order will be processed after the payment is confirmed by LogifyX.' });
      return;
    }
    response.status(404).json({ error: 'Checkout endpoint not found.' });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'The checkout request could not be processed.';
    const status = message.includes('Administrator') ? 403 : message.includes('Authentication') ? 401 : message.includes('changed during payment review') || message.includes('no longer awaiting verification') ? 409 : 500;
    response.status(status).json({ error: message });
  }
}
