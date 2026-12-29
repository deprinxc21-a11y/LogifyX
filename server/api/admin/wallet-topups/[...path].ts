import { createHash, createHmac } from 'node:crypto';
import { getRecord, getTablesDB, listRecords, requireAdmin, TABLES, updateRecord, type StoredRecord } from '../../_lib/appwrite.js';

type ApiResponse = { status: (code: number) => ApiResponse; json: (body: unknown) => void };
type Topup = StoredRecord & {
  userId: string; email?: string; amountKobo: number; currency: 'NGN'; status: string;
  paymentMethod?: string; transferReference?: string; promoCode?: string; emailHash?: string; phoneHash?: string; createdAt: string;
};

export default async function handler(request: Request, response: ApiResponse) {
  try {
    const admin = await requireAdmin(request);
    if (request.method === 'GET') {
      const pendingQuery = JSON.stringify({ method: 'equal', attribute: 'status', values: ['awaiting_verification'] });
      const requests = await listRecords<Topup>(TABLES.topups, [pendingQuery]);
      const pending = requests
        .filter(item => item.paymentMethod === 'opay_bank_transfer' && item.status === 'awaiting_verification')
        .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
      response.status(200).json({ requests: pending });
      return;
    }
    if (request.method !== 'POST') {
      response.status(405).json({ error: 'Method not allowed.' });
      return;
    }
    const match = new URL(request.url).pathname.match(/\/api\/admin\/wallet-topups\/([^/]+)\/(approve|reject)$/);
    const body = match ? {} : await request.json().catch(() => ({})) as Record<string, unknown>;
    const reference = decodeURIComponent(match?.[1] ?? String(body.reference ?? ''));
    const action = match?.[2] ?? body.action;
    if (!reference || (action !== 'approve' && action !== 'reject')) {
      response.status(400).json({ error: 'Wallet funding action or reference is invalid.' });
      return;
    }
    const topup = await getRecord<Topup>(TABLES.topups, reference);
    if (!topup || topup.paymentMethod !== 'opay_bank_transfer') {
      response.status(404).json({ error: 'Bank-transfer wallet request not found.' });
      return;
    }
    if (topup.status !== 'awaiting_verification') {
      response.status(409).json({ error: 'This wallet request has already been reviewed.' });
      return;
    }
    const submittedTransferReference = typeof topup.transferReference === 'string' ? topup.transferReference.trim() : '';
    if (submittedTransferReference.length < 5 || submittedTransferReference.length > 100) {
      response.status(409).json({ error: 'This wallet request has no valid submitted OPay transfer reference. No wallet credit was made.' });
      return;
    }

    const db = getTablesDB();
    const now = new Date().toISOString();
    const tx = await db.createTransaction({ ttl: 60 });
    try {
      if (action === 'reject') {
        await updateRecord(TABLES.topups, reference, {
          status: 'rejected', reviewedAt: now, reviewedBy: admin.email ?? '',
          reviewedTransferReference: submittedTransferReference,
        }, tx.$id, { status: 'awaiting_verification', paymentMethod: 'opay_bank_transfer', transferReference: submittedTransferReference });
        await db.updateTransaction({ transactionId: tx.$id, commit: true });
        response.status(200).json({ rejected: true });
        return;
      }

      if (!Number.isSafeInteger(topup.amountKobo) || topup.amountKobo < 10000 || !topup.userId) {
        throw new Error('Wallet request amount or customer details are invalid.');
      }
      const normalizedTransferReference = submittedTransferReference.replace(/\s+/g, '').toUpperCase();
      const receiptClaimId = 'opayref-' + createHash('sha256').update(normalizedTransferReference).digest('hex').slice(0, 28);
      const allTopups = await listRecords<Topup>(TABLES.topups);
      const alreadyUsed = allTopups.some(item =>
        item.id !== reference &&
        String(item.transferReference ?? '').replace(/\s+/g, '').toUpperCase() === normalizedTransferReference &&
        ['credited', 'approved', 'successful'].includes(String(item.status ?? '').toLowerCase())
      );
      if (alreadyUsed) throw new Error('This OPay transfer reference has already funded another request. No wallet credit was made.');
      const wallet = await getRecord<StoredRecord & { balanceKobo: number }>(TABLES.wallets, topup.userId);
      const ledgerId = 'b' + createHash('sha256').update(`customer-wallet-topup:${reference}`).digest('hex').slice(0, 34);
      // Claim the normalized receipt in the top-up table. The deterministic row ID
      // is unique, and this insert commits atomically with the wallet credit.
      await db.createRow({
        databaseId: 'logifyx', tableId: TABLES.topups, rowId: receiptClaimId,
        data: {
          userId: topup.userId, email: topup.email ?? '', amount: topup.amountKobo,
          status: 'receipt_claimed', createdAt: now,
          payload: JSON.stringify({
            userId: topup.userId, email: topup.email ?? '', amountKobo: topup.amountKobo,
            transferReference: submittedTransferReference, normalizedTransferReference,
            status: 'receipt_claimed', relatedReference: reference, createdAt: now,
          }),
        },
        transactionId: tx.$id,
      });
      await db.createRow({
        databaseId: 'logifyx', tableId: TABLES.ledger, rowId: ledgerId,
        data: {
          userId: topup.userId, status: 'successful', amount: topup.amountKobo, createdAt: now,
          payload: JSON.stringify({
            userId: topup.userId, type: 'credit', amountKobo: topup.amountKobo,
            reference, description: 'OPay bank-transfer wallet funding', status: 'successful',
            createdAt: now, approvedBy: admin.email ?? '',
          }),
        },
        transactionId: tx.$id,
      });
      if (wallet) {
        await db.incrementRowColumn({
          databaseId: 'logifyx', tableId: TABLES.wallets, rowId: topup.userId,
          column: 'balanceKobo', value: topup.amountKobo, transactionId: tx.$id,
        });
      } else {
        await db.createRow({
          databaseId: 'logifyx', tableId: TABLES.wallets, rowId: topup.userId,
          data: {
            userId: topup.userId, balanceKobo: topup.amountKobo,
            createdAt: now,
            payload: JSON.stringify({ userId: topup.userId, balanceKobo: topup.amountKobo, createdAt: now }),
          },
          transactionId: tx.$id,
        });
      }
      let promoRewardKobo = 0;
      let promoOutcome = '';
      if (typeof topup.promoCode === 'string' && topup.promoCode.trim()) {
        const promoCode = topup.promoCode.trim().toUpperCase();
        const promos = await listRecords<StoredRecord & {code:string;active:boolean;expiresAt?:string|null;minimumDepositKobo:number;rewardKobo:number;usageCount:number;usageLimit?:number|null;ownerId?:string|null}>(TABLES.promoCodes);
        const promo = promos.find(item=>String(item.code).toUpperCase()===promoCode);
        const nowMs=Date.now();
        const emailHash=topup.emailHash || (topup.email ? createHmac('sha256',process.env.APPWRITE_API_KEY||'').update('email:'+String(topup.email).trim().toLowerCase()).digest('hex') : '');
        const claims=await listRecords<StoredRecord & {userId:string;emailHash?:string;phoneHash?:string}>(TABLES.promoClaims);
        const alreadyClaimed=claims.some(claim=>claim.userId===topup.userId || (!!emailHash&&claim.emailHash===emailHash) || (!!topup.phoneHash&&claim.phoneHash===topup.phoneHash));
        const priorSuccessfulDeposit=allTopups.some(item=>item.id!==reference && item.userId===topup.userId && ['credited','approved','successful'].includes(String(item.status||'').toLowerCase()));
        const eligible=!!promo && !priorSuccessfulDeposit && promo.active===true && (!promo.expiresAt || Date.parse(promo.expiresAt)>nowMs) &&
          (!promo.ownerId || promo.ownerId===topup.userId) && topup.amountKobo>=Number(promo.minimumDepositKobo||0) &&
          (promo.usageLimit==null || Number(promo.usageCount||0)<Number(promo.usageLimit)) && !alreadyClaimed &&
          Number.isSafeInteger(Number(promo.rewardKobo)) && Number(promo.rewardKobo)>0;
        if (eligible && promo) {
          const claimId='pc'+createHash('sha256').update('promo-claim:'+reference).digest('hex').slice(0,34);
          const claimData:any={
            codeId:promo.id,code:promoCode,userId:topup.userId,depositReference:reference,
            depositAmountKobo:topup.amountKobo,rewardKobo:Number(promo.rewardKobo),status:'credited',createdAt:now,
            payload:JSON.stringify({codeId:promo.id,code:promoCode,userId:topup.userId,emailHash:emailHash||undefined,phoneHash:topup.phoneHash||undefined,depositReference:reference,depositAmountKobo:topup.amountKobo,rewardKobo:Number(promo.rewardKobo),status:'credited',createdAt:now}),
          };
          if(emailHash) claimData.emailHash=emailHash;
          if(topup.phoneHash) claimData.phoneHash=topup.phoneHash;
          await db.createRow({databaseId:'logifyx',tableId:TABLES.promoClaims,rowId:claimId,data:claimData,transactionId:tx.$id});
          await db.incrementRowColumn({databaseId:'logifyx',tableId:TABLES.wallets,rowId:topup.userId,column:'bonusBalanceKobo',value:Number(promo.rewardKobo),transactionId:tx.$id});
          await db.incrementRowColumn({databaseId:'logifyx',tableId:TABLES.promoCodes,rowId:promo.id,column:'usageCount',value:1,transactionId:tx.$id});
          const bonusLedgerId='pb'+createHash('sha256').update('promo-ledger:'+reference).digest('hex').slice(0,34);
          const bonusLedger={userId:topup.userId,type:'promo_bonus_credit',amountKobo:Number(promo.rewardKobo),reference:'promo:'+reference,description:'First-deposit promotional bonus (purchases only)',status:'successful',createdAt:now,withdrawable:false};
          await db.createRow({databaseId:'logifyx',tableId:TABLES.ledger,rowId:bonusLedgerId,data:{userId:topup.userId,status:'successful',amount:Number(promo.rewardKobo),createdAt:now,payload:JSON.stringify(bonusLedger)},transactionId:tx.$id});
          promoRewardKobo=Number(promo.rewardKobo);
          promoOutcome='credited';
        } else {
          promoOutcome=priorSuccessfulDeposit?'not_first_deposit':alreadyClaimed?'already_claimed':!promo?'invalid_or_removed':promo?.active!==true?'inactive':promo?.expiresAt&&Date.parse(promo.expiresAt)<=nowMs?'expired':promo&&topup.amountKobo<Number(promo.minimumDepositKobo||0)?'below_minimum':promo&&promo.usageLimit!=null&&Number(promo.usageCount||0)>=Number(promo.usageLimit)?'usage_limit':'not_eligible';
        }
      }
      // Record the verified incoming transfer in the central treasury ledger
      // in the same transaction as the customer wallet credit.
      const financeReference = `wallet-topup:${reference}`;
      await db.createRow({
        databaseId: 'logifyx', tableId: 'logifyx_finance_ledger', rowId: 'ft-' + createHash('sha256').update(`treasury-wallet-topup:${reference}`).digest('hex').slice(0, 32),
        data: {
          payload: JSON.stringify({
            accountId: 'treasury', accountType: 'treasury', entryType: 'customer_wallet_topup',
            direction: 'credit', amountKobo: topup.amountKobo, currency: 'NGN',
            reference: financeReference, relatedReference: reference, status: 'posted',
            actorId: admin.$id ?? '', reason: 'Verified OPay wallet top-up', createdAt: now,
          }),
          accountId: 'treasury', accountType: 'treasury', entryType: 'customer_wallet_topup',
          direction: 'credit', amountKobo: topup.amountKobo, currency: 'NGN',
          reference: financeReference, relatedReference: reference, status: 'posted',
          actorId: admin.$id ?? '', reason: 'Verified OPay wallet top-up', createdAt: now,
        },
        transactionId: tx.$id,
      });
      await updateRecord(TABLES.topups, reference, {
        status: 'credited', reviewedAt: now, reviewedBy: admin.email ?? '', creditedAt: now,
        reviewedTransferReference: submittedTransferReference,
        ...(topup.promoCode ? { promoRewardKobo, promoOutcome } : {}),
      }, tx.$id, { status: 'awaiting_verification', paymentMethod: 'opay_bank_transfer', transferReference: submittedTransferReference });
      await db.updateTransaction({ transactionId: tx.$id, commit: true });
      response.status(200).json({ approved: true, amountKobo: topup.amountKobo, bonusRewardKobo: promoRewardKobo, ...(topup.promoCode?{promoOutcome}:{}) });
    } catch (error) {
      try { await db.updateTransaction({ transactionId: tx.$id, rollback: true }); } catch { /* transaction may already be closed */ }
      throw error;
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Wallet request could not be processed.';
    const conflict = /conflict|transaction|already been reviewed|already exists|already funded|duplicate|unique/i.test(message);
    response.status(message.includes('Administrator') ? 403 : message.includes('Authentication') ? 401 : conflict ? 409 : 500)
      .json({ error: conflict ? 'This wallet request changed during review. Refresh and try again.' : message });
  }
}
