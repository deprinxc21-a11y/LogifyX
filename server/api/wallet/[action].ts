import { ID } from 'node-appwrite';
import { createHmac } from 'node:crypto';
import { getAuthenticatedUser, getRecord, getTablesDB, createRecord, listRecords, TABLES, type StoredRecord } from '../_lib/appwrite.js';

type ApiResponse = { status: (code: number) => ApiResponse; json: (body: unknown) => void };
type Wallet = StoredRecord & { userId: string; balanceKobo: number; bonusBalanceKobo?: number };
type Product = StoredRecord & { name: string; price: number; published?: boolean; digitalFilePath?: string; digitalFileName?: string };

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


export default async function handler(request: Request, response: ApiResponse) {
  try {
    const pathnameAction = new URL(request.url).pathname.split('/').pop();
    if (request.method !== 'POST') { response.status(405).json({ error: 'Method not allowed.' }); return; }
    const user = await getAuthenticatedUser(request);
    const body = await request.json() as Record<string, unknown>;
    const action = pathnameAction === 'wallet' ? String(body.action ?? '') : pathnameAction;
    const db = getTablesDB();

    if (action === 'bank-transfer-submit' || action === 'bank-submit') {
      const amount = Number(body.amount);
      const transferReference = typeof body.transferReference === 'string' ? body.transferReference.trim() : '';
      const promoCode = typeof body.promoCode === 'string' ? body.promoCode.trim().toUpperCase() : '';
      if (!Number.isSafeInteger(amount) || amount < 100 || amount > 5000000) {
        response.status(400).json({ error: 'Enter an amount between ₦100 and ₦5,000,000.' }); return;
      }
      if (transferReference.length < 5 || transferReference.length > 100) {
        response.status(400).json({ error: 'Enter the transfer reference shown on your bank receipt.' }); return;
      }
      await ensureWallet(user.$id);
      let promoIdentity: Record<string,string> = {};
      if (promoCode) {
        if (!/^[A-Z0-9-]{3,24}$/.test(promoCode)) { response.status(400).json({error:'Enter a valid promo code.'}); return; }
        const promos = await listRecords<StoredRecord & {code:string;active:boolean;expiresAt?:string|null;minimumDepositKobo:number;usageCount:number;usageLimit?:number|null;ownerId?:string|null}>(TABLES.promoCodes);
        const promo = promos.find(item=>String(item.code).toUpperCase()===promoCode);
        if (!promo) { response.status(400).json({error:'This promo code is invalid.'}); return; }
        if (promo.active!==true) { response.status(400).json({error:'This promo code is inactive.'}); return; }
        if (promo.expiresAt && Date.parse(promo.expiresAt)<=Date.now()) { response.status(400).json({error:'This promo code has expired.'}); return; }
        if (promo.ownerId && promo.ownerId!==user.$id) { response.status(400).json({error:'This promo code is not assigned to this account.'}); return; }
        if (amount*100 < Number(promo.minimumDepositKobo||0)) { response.status(400).json({error:'Your deposit is below this promo code’s minimum.'}); return; }
        if (promo.usageLimit!=null && Number(promo.usageCount||0)>=Number(promo.usageLimit)) { response.status(400).json({error:'This promo code has reached its usage limit.'}); return; }
        const secret=process.env.APPWRITE_API_KEY;
        if(!secret) throw new Error('Promo eligibility service is unavailable.');
        const email=String(user.email??'').trim().toLowerCase();
        const phone=String(user.phone??'').replace(/[^0-9+]/g,'');
        if(!phone || user.phoneVerification!==true){response.status(400).json({error:'Verify a phone number on your account before using a first-deposit promo code.'});return;}
        const emailHash=email?createHmac('sha256',secret).update('email:'+email).digest('hex'):'';
        const phoneHash=createHmac('sha256',secret).update('phone:'+phone).digest('hex');
        const priorTopups=await listRecords<StoredRecord & {userId:string;status:string}>(TABLES.topups);
        if(priorTopups.some(item=>item.userId===user.$id && ['credited','approved','successful'].includes(String(item.status||'').toLowerCase()))){response.status(400).json({error:'Promo codes are available only on your first successful wallet deposit.'});return;}
        const claims=await listRecords<StoredRecord & {userId:string;emailHash?:string;phoneHash?:string}>(TABLES.promoClaims);
        if(claims.some(claim=>claim.userId===user.$id || (emailHash&&claim.emailHash===emailHash) || (phoneHash&&claim.phoneHash===phoneHash))){
          response.status(400).json({error:'This account has already used a first-deposit promotion.'}); return;
        }
        promoIdentity={emailHash,phoneHash};
      }
      const reference = 'lxwb' + ID.unique().replace(/-/g, '');
      const now = new Date().toISOString();
      await createRecord(TABLES.topups, reference, {
        userId: user.$id, email: user.email ?? '', amountKobo: amount * 100, currency: 'NGN',
        paymentMethod: 'opay_bank_transfer', transferReference, status: 'awaiting_verification',
        ...(promoCode ? { promoCode, ...promoIdentity } : {}), createdAt: now,
      });
      response.status(201).json({ submitted: true, reference, status: 'awaiting_verification', amountKobo: amount * 100 });
      return;
    }

    if (action === 'purchase') {
      const items = body.items;
      if (!Array.isArray(items) || items.length < 1 || items.length > 20) { response.status(400).json({ error: 'Your shopping cart is empty or invalid.' }); return; }
      if (!user.email) { response.status(400).json({ error: 'Your account email is unavailable.' }); return; }
      const savedProducts = await listRecords<Product>(TABLES.catalogue);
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
      const bonusAvailableKobo = Math.max(0, Number(wallet.bonusBalanceKobo)||0);
      const bonusToUseKobo = Math.min(bonusAvailableKobo, amount);
      const cashToUseKobo = amount - bonusToUseKobo;
      if (wallet.balanceKobo + bonusAvailableKobo < amount) { response.status(400).json({ error: 'Insufficient wallet balance. Please fund your wallet or use OPay checkout.' }); return; }

      const reference = 'lx' + ID.unique().replace(/-/g, '');
      const now = new Date().toISOString();
      const deliveredFiles: Array<Record<string, unknown>> = [];
      let canDeliver = true;
      for (const line of orderItems) {
        const product = products.get(line.id);
        if (!product?.digitalFilePath) { canDeliver = false; break; }
        deliveredFiles.push({ productId: line.id, productName: line.name, fileName: product.digitalFileName || 'download', storagePath: product.digitalFilePath });
      }
      const fulfillmentStatus = canDeliver ? 'delivered' : 'awaiting_stock';
      const order = {
        id: reference, userId: user.$id, email: user.email, amount, currency: 'NGN', items: orderItems,
        status: 'paid', paymentMethod: 'wallet', paymentStatus: 'paid', fulfillmentStatus,
        deliveredAccounts: [], deliveredFiles: canDeliver ? deliveredFiles : [],
        createdAt: now, paidAt: now, cashPaidKobo: cashToUseKobo, bonusUsedKobo: bonusToUseKobo,
      };
      const tx = await db.createTransaction({ ttl: 60 });
      try {
        if (cashToUseKobo > 0) {
          await db.decrementRowColumn({ databaseId: 'logifyx', tableId: TABLES.wallets, rowId: user.$id, column: 'balanceKobo', value: cashToUseKobo, min: 0, transactionId: tx.$id });
          const ledgerId = 'd' + reference;
          const ledger = { userId: user.$id, type: 'debit', amountKobo: cashToUseKobo, reference, description: 'Purchase from LogifyX marketplace (cash portion)', status: 'successful', createdAt: now };
          await db.createRow({ databaseId: 'logifyx', tableId: TABLES.ledger, rowId: ledgerId, data: { userId: user.$id, status: 'successful', amount: cashToUseKobo, createdAt: now, payload: JSON.stringify(ledger) }, transactionId: tx.$id });
        }
        if (bonusToUseKobo > 0) {
          await db.decrementRowColumn({ databaseId: 'logifyx', tableId: TABLES.wallets, rowId: user.$id, column: 'bonusBalanceKobo', value: bonusToUseKobo, min: 0, transactionId: tx.$id });
          const bonusLedgerId = 'p' + reference;
          const bonusLedger = { userId: user.$id, type: 'promo_bonus_debit', amountKobo: bonusToUseKobo, reference, description: 'Promotional bonus used for LogifyX purchase', status: 'successful', createdAt: now, withdrawable: false };
          await db.createRow({ databaseId: 'logifyx', tableId: TABLES.ledger, rowId: bonusLedgerId, data: { userId: user.$id, status: 'successful', amount: bonusToUseKobo, createdAt: now, payload: JSON.stringify(bonusLedger) }, transactionId: tx.$id });
        }
        await db.createRow({ databaseId: 'logifyx', tableId: TABLES.orders, rowId: reference, data: { userId: user.$id, email: user.email, amount, status: 'paid', createdAt: now, payload: JSON.stringify(order) }, transactionId: tx.$id });
        await db.updateTransaction({ transactionId: tx.$id, commit: true });
      } catch (error) {
        try { await db.updateTransaction({ transactionId: tx.$id, rollback: true }); } catch {}
        const existingOrder = await getRecord(TABLES.orders, reference);
        if (!existingOrder) throw new Error('Wallet balance or stock changed during checkout. Refresh and try again.');
      }
      response.status(200).json({ purchased: true, reference, amount, cashPaidKobo: cashToUseKobo, bonusUsedKobo: bonusToUseKobo, balanceKobo: wallet.balanceKobo - cashToUseKobo, bonusBalanceKobo: bonusAvailableKobo - bonusToUseKobo, fulfillmentStatus });
      return;
    }

    response.status(404).json({ error: 'Wallet endpoint not found.' });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Wallet request could not be completed.';
    const status = message.includes('Authentication') ? 401 : message.includes('Insufficient') ? 400 : 500;
    response.status(status).json({ error: message });
  }
}
