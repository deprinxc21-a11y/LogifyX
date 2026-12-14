import { ID } from 'node-appwrite';
import { getAuthenticatedUser, getRecord, getTablesDB, createRecord, listRecords, TABLES, type StoredRecord } from '../../_lib/appwrite.js';

type ApiResponse = { status: (code: number) => ApiResponse; setHeader?: (name: string, value: string) => void; json: (body: unknown) => void };
type Wallet = StoredRecord & { userId: string; balanceKobo: number };

async function ensureWallet(userId: string): Promise<Wallet> {
  const existing = await getRecord<Wallet>(TABLES.wallets, userId);
  if (existing) return existing;
  try {
    await createRecord(TABLES.wallets, userId, { userId, balanceKobo: 0, updatedAt: new Date().toISOString() });
  } catch {
    // A concurrent first request may have created the wallet.
  }
  const wallet = await getRecord<Wallet>(TABLES.wallets, userId);
  if (!wallet) throw new Error('Wallet could not be created.');
  return wallet;
}

export default async function handler(request: Request, response: ApiResponse) {
  response.setHeader?.('Cache-Control', 'private, no-store, max-age=0');
  response.setHeader?.('Pragma', 'no-cache');
  response.setHeader?.('Vary', 'Authorization');

  try {
    if (request.method !== 'POST') {
      response.status(405).json({ error: 'Method not allowed.' });
      return;
    }

    const user = await getAuthenticatedUser(request);
    const body = await request.json() as Record<string, unknown>;
    const amount = Number(body.amount);
    const transferReference = typeof body.transferReference === 'string' ? body.transferReference.trim() : '';

    if (!Number.isSafeInteger(amount) || amount < 100 || amount > 5000000) {
      response.status(400).json({ error: 'Enter an amount between ₦100 and ₦5,000,000.' });
      return;
    }
    if (transferReference.length < 5 || transferReference.length > 100) {
      response.status(400).json({ error: 'Enter the transfer reference shown on your bank receipt.' });
      return;
    }

    const normalizedTransfer = transferReference.replace(/\\s+/g, '').toLowerCase();
    const [previousTopups, previousOrders, previousProviderOrders] = await Promise.all([
      listRecords<StoredRecord>(TABLES.topups),
      listRecords<StoredRecord>(TABLES.orders),
      listRecords<StoredRecord>(TABLES.providerOrders),
    ]);
    const duplicateTransfer = [...previousTopups, ...previousOrders, ...previousProviderOrders].some(row =>
      String(row.transferReference ?? '').replace(/\\s+/g, '').toLowerCase() === normalizedTransfer &&
      row.status !== 'rejected' && row.status !== 'payment_rejected' && row.paymentStatus !== 'rejected'
    );
    if (duplicateTransfer) {
      response.status(409).json({ error: 'This transfer reference has already been submitted.' });
      return;
    }

    await ensureWallet(user.$id);
    const reference = 'lxwb' + ID.unique().replace(/-/g, '');
    const now = new Date().toISOString();
    await createRecord(TABLES.topups, reference, {
      userId: user.$id,
      email: user.email ?? '',
      amountKobo: amount * 100,
      currency: 'NGN',
      paymentMethod: 'opay_bank_transfer',
      transferReference,
      status: 'awaiting_verification',
      createdAt: now,
    });

    response.status(201).json({ submitted: true, reference, status: 'awaiting_verification', amountKobo: amount * 100 });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Wallet request could not be submitted.';
    response.status(message.includes('Authentication') ? 401 : 500).json({ error: message });
  }
}
