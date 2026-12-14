import { ID } from 'node-appwrite';
import { getAuthenticatedUser, getRecord, getTablesDB, createRecord, getStorage, listRecords, TABLES, STORAGE_BUCKET_ID, updateRecord, type StoredRecord } from '../_lib/appwrite.js';

async function hasValidDigitalFile(product: { digitalFilePath?: string }) {
  const [bucketId,fileId] = String(product.digitalFilePath ?? '').split(':');
  if (bucketId !== STORAGE_BUCKET_ID || !/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,35}$/.test(fileId ?? '')) return false;
  try { await getStorage().getFile({bucketId,fileId}); return true; }
  catch { return false; }
}

type ApiResponse = { status: (code: number) => ApiResponse; setHeader?: (name: string, value: string) => void; json: (body: unknown) => void };
type Wallet = StoredRecord & { userId: string; balanceKobo: number };
type Product = StoredRecord & { name: string; price: number; published?: boolean; digitalFilePath?: string; digitalFileName?: string };
type Inventory = StoredRecord & { productId:number; status:string; account?:string; password?:string; notes?:string; createdAt?:string };

async function ensureWallet(userId: string): Promise<Wallet> {
  const existing = await getRecord<Wallet>(TABLES.wallets, userId);
  if (existing) return existing;
  try { await createRecord(TABLES.wallets, userId, { userId, balanceKobo: 0, updatedAt: new Date().toISOString() }); } catch {}
  const wallet = await getRecord<Wallet>(TABLES.wallets, userId);
  if (!wallet) throw new Error('Wallet could not be created.');
  return wallet;
}


export default async function handler(request: Request, response: ApiResponse) {
  response.setHeader?.('Cache-Control', 'private, no-store, max-age=0');
  response.setHeader?.('Pragma', 'no-cache');
  response.setHeader?.('Vary', 'Authorization');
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
      const normalizedTransfer = transferReference.replace(/\s+/g, '').toLowerCase();
      const [previousTopups,previousOrders,previousProviderOrders] = await Promise.all([
        listRecords<StoredRecord>(TABLES.topups),
        listRecords<StoredRecord>(TABLES.orders),
        listRecords<StoredRecord>(TABLES.providerOrders),
      ]);
      const duplicateTransfer = [...previousTopups,...previousOrders,...previousProviderOrders].some(row =>
        String(row.transferReference ?? '').replace(/\s+/g, '').toLowerCase() === normalizedTransfer &&
        row.status !== 'rejected' && row.status !== 'payment_rejected' && row.paymentStatus !== 'rejected'
      );
      if (duplicateTransfer) { response.status(409).json({ error: 'This transfer reference has already been submitted.' }); return; }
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

    if (action === 'purchase') {
      const items = body.items;
      if (!Array.isArray(items) || items.length < 1 || items.length > 20) { response.status(400).json({ error: 'Your shopping cart is empty or invalid.' }); return; }
      if (!user.email) { response.status(400).json({ error: 'Your account email is unavailable.' }); return; }
      const [savedProducts, inventory, priceControls] = await Promise.all([
        listRecords<Product>(TABLES.catalogue),
        listRecords<Inventory>(TABLES.inventory),
        listRecords<StoredRecord>(TABLES.providerOrders),
      ]);
      const approvedCosts = priceControls.filter(row => row.kind === 'price_control' && row.status === 'approved' && row.source === 'verified_supplier_catalogue' && String(row.supplierProductId ?? '').trim() && String(row.catalogueProductId ?? '').trim());
      const products = new Map(savedProducts.map(p => [Number(p.id), p]));
      const requested = new Map<number, number>();
      for (const raw of items as Array<Record<string, unknown>>) {
        const id = Number(raw.id), quantity = Number(raw.quantity);
        if (!Number.isSafeInteger(id) || !Number.isSafeInteger(quantity) || quantity < 1 || quantity > 20) {
          response.status(400).json({ error: 'A product or quantity in your cart is invalid.' }); return;
        }
        requested.set(id, (requested.get(id) ?? 0) + quantity);
      }
      if ([...requested.values()].some(quantity => quantity > 20)) { response.status(400).json({ error: 'A product quantity exceeds the allowed limit.' }); return; }
      const now = new Date().toISOString();
      const orderItems: Array<{ id: number; name: string; quantity: number; unitPrice: number; supplierCostKobo?: number; supplierName?: string; costStatus: 'verified' | 'missing'; priceControlId?: string; costCapturedAt: string }> = [];
      const fileAvailableByProduct = new Map<number, boolean>();
      let amount = 0;
      for (const [id, quantity] of requested) {
        const product = products.get(id);
        const available = inventory.filter(row => Number(row.productId) === id && row.status === 'available').length;
        const fileAvailable = product ? await hasValidDigitalFile(product) : false;
        fileAvailableByProduct.set(id,fileAvailable);
        if (!product || product.published === false || (!fileAvailable && available < quantity) || !Number.isSafeInteger(product.price) || product.price <= 0) {
          response.status(400).json({ error: 'A product or quantity in your cart is invalid.' }); return;
        }
        const matches = approvedCosts.filter(row => String(row.catalogueProductId) === String(id) && Number.isSafeInteger(Number(row.supplierCost)) && Number(row.supplierCost) > 0);
        const cost = matches.length === 1 ? matches[0] : undefined;
        orderItems.push({ id, name: product.name, quantity, unitPrice: product.price, ...(cost ? { supplierCostKobo: Number(cost.supplierCost) * 100, supplierName: String(cost.supplierName), priceControlId: String(cost.id) } : {}), costStatus: cost ? 'verified' : 'missing', costCapturedAt: now });
        amount += product.price * quantity * 100;
      }
      if (!Number.isSafeInteger(amount) || amount < 1) { response.status(400).json({ error: 'The order total is invalid.' }); return; }
      const wallet = await ensureWallet(user.$id);
      if (wallet.balanceKobo < amount) { response.status(400).json({ error: 'Insufficient wallet balance. Please fund your wallet or use OPay checkout.' }); return; }

      const reference = 'lx' + ID.unique().replace(/-/g, '');
      const deliveredFiles: Array<Record<string, unknown>> = [];
      const deliveredAccounts: Array<Record<string, unknown>> = [];
      const claimed: Inventory[] = [];
      let canDeliver = true;
      for (const line of orderItems) {
        const product = products.get(line.id);
        if (product && fileAvailableByProduct.get(line.id)) {
          for (let i=0;i<line.quantity;i++) deliveredFiles.push({ productId: line.id, productName: line.name, fileName: product.digitalFileName || 'download', storagePath: product.digitalFilePath });
          continue;
        }
        const matches = inventory.filter(row => Number(row.productId)===line.id && row.status==='available' && !claimed.some(item=>item.id===row.id));
        if (matches.length < line.quantity) { canDeliver = false; break; }
        for (const stock of matches.slice(0,line.quantity)) {
          claimed.push(stock);
          deliveredAccounts.push({productId:line.id,productName:line.name,account:stock.account??'',password:stock.password??'',notes:stock.notes??''});
        }
      }
      // Never debit a wallet for an order that cannot be fulfilled immediately.
      // The inventory snapshot may be stale; stock assignment is rechecked in the transaction below.
      if (!canDeliver) {
        response.status(409).json({ error: 'Stock changed while preparing your purchase. Your wallet was not charged. Refresh and try again.' });
        return;
      }
      const fulfillmentStatus = 'delivered';
      const order = {
        id: reference, userId: user.$id, email: user.email, amount, currency: 'NGN', items: orderItems,
        status: 'paid', paymentMethod: 'wallet', paymentStatus: 'paid', fulfillmentStatus,
        deliveredAccounts, deliveredFiles,
        createdAt: now, paidAt: now,
      };
      const tx = await db.createTransaction({ ttl: 60 });
      try {
        await db.decrementRowColumn({ databaseId: 'logifyx', tableId: TABLES.wallets, rowId: user.$id, column: 'balanceKobo', value: amount, min: 0, transactionId: tx.$id });
        const ledgerId = 'd' + reference;
        const ledger = { userId: user.$id, type: 'debit', amountKobo: amount, reference, description: 'Purchase from LogifyX marketplace', status: 'successful', createdAt: now };
        await db.createRow({ databaseId: 'logifyx', tableId: TABLES.ledger, rowId: ledgerId, data: { userId: user.$id, status: 'successful', amount, createdAt: now, payload: JSON.stringify(ledger) }, transactionId: tx.$id });
        // Wallet spend consumes the customer's deposit liability and recognizes
        // gross sales. Supplier cost is deliberately not guessed from retail price.
        const saleEntries = [
          {
            accountId: 'customer_' + user.$id, accountType: 'liability',
            entryType: 'customer_wallet_liability', direction: 'decrease',
            reference: 'purchase:' + reference + ':liability',
            reason: 'Customer wallet liability consumed by a completed marketplace purchase.',
          },
          {
            accountId: 'business_revenue', accountType: 'revenue',
            entryType: 'wallet_sale', direction: 'increase',
            reference: 'purchase:' + reference + ':sale',
            reason: 'Gross marketplace sale paid from customer wallet; supplier cost not yet allocated.',
          },
        ];
        for (const entry of saleEntries) {
          await db.createRow({
            databaseId: 'logifyx', tableId: TABLES.finance, rowId: 'fin_' + ID.unique().replace(/-/g, ''),
            data: {
              payload: JSON.stringify({ kind: 'wallet_purchase', orderReference: reference, customerId: user.$id, items: orderItems }),
              accountId: entry.accountId, accountType: entry.accountType, entryType: entry.entryType,
              direction: entry.direction, amountKobo: amount, currency: 'NGN',
              reference: entry.reference, relatedReference: reference, status: 'posted',
              reason: entry.reason, createdAt: now,
            },
            transactionId: tx.$id,
          });
        }
        for (const line of orderItems) {
          if (line.costStatus !== 'verified' || !Number.isSafeInteger(line.supplierCostKobo)) continue;
          const costKobo = Number(line.supplierCostKobo) * line.quantity;
          await db.createRow({
            databaseId: 'logifyx', tableId: TABLES.finance, rowId: 'fin_' + ID.unique().replace(/-/g, ''),
            data: {
              payload: JSON.stringify({ kind: 'wallet_purchase_cogs', orderReference: reference, productId: line.id, productName: line.name, supplierName: line.supplierName, quantity: line.quantity, priceControlId: line.priceControlId }),
              accountId: 'business_cogs', accountType: 'expense', entryType: 'cost_of_goods_sold',
              direction: 'increase', amountKobo: costKobo, currency: 'NGN',
              reference: 'purchase:' + reference + ':cogs:' + line.id, relatedReference: reference,
              status: 'posted', reason: 'Verified supplier cost snapshot captured at wallet purchase; not a supplier payment.',
              createdAt: now,
            },
            transactionId: tx.$id,
          });
        }
        await db.createRow({ databaseId: 'logifyx', tableId: TABLES.orders, rowId: reference, data: { userId: user.$id, email: user.email, amount, status: 'paid', createdAt: now, payload: JSON.stringify(order) }, transactionId: tx.$id });
        if (canDeliver) {
          for (const stock of claimed) {
            await updateRecord(
              TABLES.inventory,
              stock.id,
              {status:'assigned',assignedOrder:reference,assignedTo:user.$id},
              tx.$id,
              {status:'available',productId:stock.productId},
            );
          }
        }
        await db.updateTransaction({ transactionId: tx.$id, commit: true });
      } catch (error) {
        try { await db.updateTransaction({ transactionId: tx.$id, rollback: true }); } catch {}
        const existingOrder = await getRecord(TABLES.orders, reference);
        if (!existingOrder) throw new Error('Wallet balance or stock changed during checkout. No purchase was completed and your wallet was not charged. Refresh and try again.');
      }
      response.status(200).json({ purchased: true, reference, amount, balanceKobo: wallet.balanceKobo - amount, fulfillmentStatus });
      return;
    }

    response.status(404).json({ error: 'Wallet endpoint not found.' });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Wallet request could not be completed.';
    const status = message.includes('Authentication') ? 401 : message.includes('Insufficient') ? 400 : message.includes('balance or stock changed during checkout') ? 409 : 500;
    response.status(status).json({ error: message });
  }
}
