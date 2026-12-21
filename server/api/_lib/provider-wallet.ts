import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { getRecord, getTablesDB, TABLES, type StoredRecord } from './appwrite.js';

const DATABASE_ID = 'logifyx';
const PROVIDER_TABLE = TABLES.providerOrders;

type ProviderKind = 'sms' | 'smm' | 'logs';
type ProviderOrder = StoredRecord & {
  userId: string;
  kind: ProviderKind;
  status: string;
  amountKobo: number;
  providerOrderId?: string;
};

function safeId(value: string) {
  if (!/^[A-Za-z0-9_-]{12,35}$/.test(value)) throw new Error('Invalid provider order reference.');
  return value;
}

function rowPayload(record: Record<string, unknown>) {
  return {
    userId: String(record.userId),
    kind: String(record.kind),
    status: String(record.status),
    amountKobo: Number(record.amountKobo),
    ...(typeof record.providerOrderId === 'string' ? { providerOrderId: record.providerOrderId } : {}),
    createdAt: String(record.createdAt),
    updatedAt: String(record.updatedAt),
    payload: JSON.stringify(record),
  };
}

async function ensureCustomerWallet(userId: string) {
  const wallets = TABLES.wallets;
  const existing = await getRecord<StoredRecord & { balanceKobo: number }>(wallets, userId);
  if (existing) return existing;
  const db = getTablesDB();
  try {
    await db.createRow({
      databaseId: DATABASE_ID,
      tableId: wallets,
      rowId: userId,
      data: {
        userId,
        balanceKobo: 0,
        payload: JSON.stringify({ userId, balanceKobo: 0, updatedAt: new Date().toISOString() }),
      },
    });
  } catch {
    // A concurrent request may have created the wallet first.
  }
  const wallet = await getRecord<StoredRecord & { balanceKobo: number }>(wallets, userId);
  if (!wallet) throw new Error('Customer wallet could not be created.');
  return wallet;
}

function ledgerData(record: Record<string, unknown>) {
  return {
    userId: String(record.userId),
    status: String(record.status),
    amount: Number(record.amountKobo),
    createdAt: String(record.createdAt),
    payload: JSON.stringify(record),
  };
}

/**
 * Debits the customer's available wallet amount and creates the provider order
 * record in the same Appwrite transaction. The debit is the reservation:
 * release credits it back exactly once; capture leaves it debited.
 */
export async function reserveProviderOrder(input: {
  id: string;
  userId: string;
  kind: ProviderKind;
  amountKobo: number;
  details: Record<string, unknown>;
}): Promise<ProviderOrder> {
  const id = safeId(input.id);
  if (!Number.isSafeInteger(input.amountKobo) || input.amountKobo <= 0) throw new Error('Invalid reservation amount.');
  const wallet = await ensureCustomerWallet(input.userId);
  const existing = await getRecord<ProviderOrder>(PROVIDER_TABLE, id);
  if (existing) {
    const existingDetails = JSON.stringify(existing.details ?? {});
    const requestedDetails = JSON.stringify(input.details ?? {});
    if (existing.userId !== input.userId || existing.kind !== input.kind ||
        existing.amountKobo !== input.amountKobo || existingDetails !== requestedDetails) {
      throw new Error('This idempotency reference is already associated with another request.');
    }
    if (!['reserved', 'provider_pending'].includes(existing.status)) {
      throw new Error('This provider order reference has already been finalized.');
    }
    return existing;
  }
  const availableKobo = Math.max(0, Number(wallet.balanceKobo) || 0);
  if (availableKobo < input.amountKobo) {
    throw Object.assign(new Error('Insufficient wallet balance.'), { code: 'LOW_BALANCE', balanceKobo: availableKobo, requiredKobo: input.amountKobo });
  }

  const now = new Date().toISOString();
  const record = {
    id, userId: input.userId, kind: input.kind, status: 'reserved',
    amountKobo: input.amountKobo, details: input.details,
    createdAt: now, updatedAt: now,
  };
  const db = getTablesDB();
  const tx = await db.createTransaction({ ttl: 60 });
  try {
    await db.decrementRowColumn({
      databaseId: DATABASE_ID, tableId: TABLES.wallets, rowId: input.userId,
      column: 'balanceKobo', value: input.amountKobo, min: 0, transactionId: tx.$id,
    });
    await db.createRow({
      databaseId: DATABASE_ID, tableId: PROVIDER_TABLE, rowId: id,
      data: rowPayload(record), transactionId: tx.$id,
    });
    await db.createRow({
      databaseId: DATABASE_ID, tableId: TABLES.ledger, rowId: 'p' + id,
      data: ledgerData({
        userId: input.userId, type: 'provider_reservation', amountKobo: input.amountKobo,
        reference: id, description: 'Provider order wallet reservation', status: 'reserved', createdAt: now,
      }),
      transactionId: tx.$id,
    });
    await db.updateTransaction({ transactionId: tx.$id, commit: true });
    return record as ProviderOrder;
  } catch (error) {
    try { await db.updateTransaction({ transactionId: tx.$id, rollback: true }); } catch {}
    const committed = await getRecord<ProviderOrder>(PROVIDER_TABLE, id);
    if (committed && committed.userId === input.userId && committed.amountKobo === input.amountKobo && committed.kind === input.kind && JSON.stringify(committed.details ?? {}) === JSON.stringify(input.details ?? {})) return committed;
    throw error;
  }
}

/** Capture a reservation after provider-confirmed fulfilment. No second debit occurs. */
export async function captureProviderReservation(idValue: string, providerOrderId?: string) {
  const id = safeId(idValue);
  const order = await getRecord<ProviderOrder>(PROVIDER_TABLE, id);
  if (!order) throw new Error('Provider reservation was not found.');
  if (order.status === 'captured') return order;
  // A reservation must have crossed the one-time dispatch claim before it can be captured.
  // Capturing directly from `reserved` could debit a customer without a provider attempt.
  if (order.status !== 'provider_pending') throw new Error('Only a dispatched provider order can be captured.');

  const now = new Date().toISOString();
  const db = getTablesDB();
  const tx = await db.createTransaction({ ttl: 60 });
  try {
    // Older Boost releases captured at supplier acceptance. Reuse that one-time
    // ledger marker if the live supplier poll later reopens the order as pending.
    const priorCapture = await getRecord(TABLES.ledger, 'f' + id);
    if (!priorCapture) {
      await db.createRow({
        databaseId: DATABASE_ID, tableId: TABLES.ledger, rowId: 'f' + id,
        data: ledgerData({
          userId: order.userId, type: 'provider_finalization_capture', amountKobo: order.amountKobo,
          reference: id, description: 'Provider order reservation captured', status: 'successful', createdAt: now,
        }),
        transactionId: tx.$id,
      });
    }
    const next = { ...order, status: 'captured', ...(providerOrderId ? { providerOrderId } : {}), updatedAt: now };
    await db.updateRow({
      databaseId: DATABASE_ID, tableId: PROVIDER_TABLE, rowId: id,
      data: rowPayload(next), transactionId: tx.$id,
    });
    await db.updateTransaction({ transactionId: tx.$id, commit: true });
    return next;
  } catch (error) {
    try { await db.updateTransaction({ transactionId: tx.$id, rollback: true }); } catch {}
    const latest = await getRecord<ProviderOrder>(PROVIDER_TABLE, id);
    if (latest?.status === 'captured') return latest;
    throw error;
  }
}

/** Reclassify an older prematurely-captured provider order as reserved while the supplier still reports it active. No wallet balance changes. */
export async function reopenProviderReservation(idValue: string) {
  const id = safeId(idValue);
  const order = await getRecord<ProviderOrder>(PROVIDER_TABLE, id);
  if (!order) throw new Error('Provider reservation was not found.');
  if (order.status === 'provider_pending') return order;
  if (order.status !== 'captured') throw new Error('Only a previously captured provider order can be reopened.');
  const now = new Date().toISOString();
  const next = { ...order, status: 'provider_pending', updatedAt: now };
  await getTablesDB().updateRow({
    databaseId: DATABASE_ID, tableId: PROVIDER_TABLE, rowId: id,
    data: rowPayload(next),
  });
  return next;
}

/** Release a reservation only after the provider confirms no charge / cancellation. */
export async function releaseProviderReservation(idValue: string, reason: string) {
  const id = safeId(idValue);
  const order = await getRecord<ProviderOrder>(PROVIDER_TABLE, id);
  if (!order) throw new Error('Provider reservation was not found.');
  if (order.status === 'released') return order;
  if (order.status === 'captured') throw new Error('A captured reservation cannot be released automatically.');
  // Never release a merely reserved order: a concurrent dispatch could otherwise
  // reach the provider while this transaction refunds the customer's wallet.
  if (!['provider_pending', 'provider_failed', 'expired', 'cancelled'].includes(order.status)) {
    throw new Error('This reservation is not eligible for automatic release.');
  }

  const now = new Date().toISOString();
  const db = getTablesDB();
  const tx = await db.createTransaction({ ttl: 60 });
  try {
    // Unique ledger row and wallet credit share one transaction. A duplicate
    // release therefore rolls back the second credit instead of paying twice.
    await db.createRow({
      databaseId: DATABASE_ID, tableId: TABLES.ledger, rowId: 'f' + id,
      data: ledgerData({
        userId: order.userId, type: 'provider_finalization_release', amountKobo: order.amountKobo,
        reference: id, description: reason.slice(0, 240), status: 'successful', createdAt: now,
      }),
      transactionId: tx.$id,
    });
    await db.incrementRowColumn({
      databaseId: DATABASE_ID, tableId: TABLES.wallets, rowId: order.userId,
      column: 'balanceKobo', value: order.amountKobo, transactionId: tx.$id,
    });
    const next = { ...order, status: 'released', releaseReason: reason.slice(0, 240), updatedAt: now };
    await db.updateRow({
      databaseId: DATABASE_ID, tableId: PROVIDER_TABLE, rowId: id,
      data: rowPayload(next), transactionId: tx.$id,
    });
    await db.updateTransaction({ transactionId: tx.$id, commit: true });
    return next;
  } catch (error) {
    try { await db.updateTransaction({ transactionId: tx.$id, rollback: true }); } catch {}
    const latest = await getRecord<ProviderOrder>(PROVIDER_TABLE, id);
    if (latest?.status === 'released') return latest;
    throw error;
  }
}


/** Atomically claim the single outbound provider attempt for this reservation.
 * A false result means another attempt was already claimed; reconcile provider
 * status instead of issuing another purchase request.
 */
export async function markProviderPending(idValue: string): Promise<boolean> {
  const id = safeId(idValue);
  const order = await getRecord<ProviderOrder>(PROVIDER_TABLE, id);
  if (!order) throw new Error('Provider reservation was not found.');
  if (order.status !== 'reserved') return false;

  const now = new Date().toISOString();
  const db = getTablesDB();
  const tx = await db.createTransaction({ ttl: 60 });
  try {
    await db.createRow({
      databaseId: DATABASE_ID, tableId: TABLES.ledger, rowId: 'q' + id,
      data: ledgerData({
        userId: order.userId, type: 'provider_dispatch_claim', amountKobo: 0,
        reference: id, description: 'Single provider purchase attempt claimed', status: 'processing', createdAt: now,
      }),
      transactionId: tx.$id,
    });
    const next = { ...order, status: 'provider_pending', updatedAt: now };
    await db.updateRow({
      databaseId: DATABASE_ID, tableId: PROVIDER_TABLE, rowId: id,
      data: rowPayload(next), transactionId: tx.$id,
    });
    await db.updateTransaction({ transactionId: tx.$id, commit: true });
    return true;
  } catch (error) {
    try { await db.updateTransaction({ transactionId: tx.$id, rollback: true }); } catch {}
    const latest = await getRecord<ProviderOrder>(PROVIDER_TABLE, id);
    if (latest?.status === 'provider_pending' || latest?.status === 'captured' || latest?.status === 'released') return false;
    throw error;
  }
}


/** Persist only authenticated-encrypted delivery while a supplier outcome is being finalized. */
export async function saveLogsDeliveryCiphertext(idValue: string, deliveryCiphertext: string, providerOrderId?: string) {
  const id = safeId(idValue);
  if (!deliveryCiphertext.startsWith('v1.') || deliveryCiphertext.length > 200000) {
    throw new Error('Invalid encrypted delivery payload.');
  }
  const order = await getRecord<ProviderOrder>(PROVIDER_TABLE, id);
  if (!order || order.kind !== 'logs' || order.status !== 'provider_pending') {
    throw new Error('Social Logs order is not awaiting delivery finalization.');
  }
  const next = { ...order, deliveryCiphertext, ...(providerOrderId ? { providerOrderId } : {}), updatedAt: new Date().toISOString() };
  await getTablesDB().updateRow({
    databaseId: DATABASE_ID, tableId: PROVIDER_TABLE, rowId: id,
    data: rowPayload(next),
  });
  return next;
}

/** Mark a provider attempt definitively rejected before releasing the reservation. */
export async function markProviderFailed(idValue: string, reason: string) {
  const id = safeId(idValue);
  const order = await getRecord<ProviderOrder>(PROVIDER_TABLE, id);
  if (!order) throw new Error('Provider reservation was not found.');
  if (order.status === 'provider_failed') return order;
  if (order.status !== 'provider_pending') throw new Error('Only a pending provider attempt can be marked failed.');
  const next = { ...order, status: 'provider_failed', failureReason: reason.slice(0, 240), updatedAt: new Date().toISOString() };
  await getTablesDB().updateRow({
    databaseId: DATABASE_ID, tableId: PROVIDER_TABLE, rowId: id,
    data: rowPayload(next),
  });
  return next;
}

/**
 * Encrypts supplier-delivered Social Logs account details before persistence.
 * The key is a server-only Vercel environment variable and must never reach
 * browser code, logs, or API responses.
 */
export function encryptLogsDelivery(value: unknown): string {
  const secret = process.env.LOGS_DELIVERY_ENCRYPTION_KEY?.trim() ?? '';
  if (!/^[a-f0-9]{64}$/i.test(secret)) {
    throw new Error('Secure Social Logs delivery is not configured.');
  }
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', Buffer.from(secret, 'hex'), iv);
  const plaintext = Buffer.from(JSON.stringify(value), 'utf8');
  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();
  return ['v1', iv.toString('base64url'), tag.toString('base64url'), encrypted.toString('base64url')].join('.');
}

/** Decrypt only after authenticating the customer and verifying order ownership. */
export function decryptLogsDelivery(envelope: string): unknown {
  const secret = process.env.LOGS_DELIVERY_ENCRYPTION_KEY?.trim() ?? '';
  if (!/^[a-f0-9]{64}$/i.test(secret)) {
    throw new Error('Secure Social Logs delivery is not configured.');
  }
  const parts = envelope.split('.');
  if (parts.length !== 4 || parts[0] !== 'v1') throw new Error('Invalid encrypted delivery record.');
  const decipher = createDecipheriv('aes-256-gcm', Buffer.from(secret, 'hex'), Buffer.from(parts[1], 'base64url'));
  decipher.setAuthTag(Buffer.from(parts[2], 'base64url'));
  const plaintext = Buffer.concat([
    decipher.update(Buffer.from(parts[3], 'base64url')),
    decipher.final(),
  ]);
  return JSON.parse(plaintext.toString('utf8'));
}


/** Refund a captured provider reservation exactly once, after supplier-confirmed cancellation. */
export async function refundCapturedProviderReservation(idValue: string, reason: string) {
  const id = safeId(idValue);
  const order = await getRecord<ProviderOrder>(PROVIDER_TABLE, id);
  if (!order) throw new Error('Provider order was not found.');
  if (order.status === 'refunded') return order;
  if (order.status !== 'captured') throw new Error('Only a captured provider order can be refunded.');
  const now = new Date().toISOString();
  const db = getTablesDB();
  const tx = await db.createTransaction({ ttl: 60 });
  try {
    await db.createRow({
      databaseId: DATABASE_ID, tableId: TABLES.ledger, rowId: 'r' + id,
      data: ledgerData({
        userId: order.userId, type: 'provider_cancellation_refund', amountKobo: order.amountKobo,
        reference: id, description: reason.slice(0, 240), status: 'successful', createdAt: now,
      }),
      transactionId: tx.$id,
    });
    await db.incrementRowColumn({
      databaseId: DATABASE_ID, tableId: TABLES.wallets, rowId: order.userId,
      column: 'balanceKobo', value: order.amountKobo, transactionId: tx.$id,
    });
    const next = { ...order, status: 'refunded', refundReason: reason.slice(0, 240), refundedAt: now, updatedAt: now };
    await db.updateRow({
      databaseId: DATABASE_ID, tableId: PROVIDER_TABLE, rowId: id,
      data: rowPayload(next), transactionId: tx.$id,
    });
    await db.updateTransaction({ transactionId: tx.$id, commit: true });
    return next;
  } catch (error) {
    try { await db.updateTransaction({ transactionId: tx.$id, rollback: true }); } catch {}
    const latest = await getRecord<ProviderOrder>(PROVIDER_TABLE, id);
    if (latest?.status === 'refunded') return latest;
    throw error;
  }
}
