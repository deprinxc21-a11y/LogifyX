import type { StoredRecord } from './appwrite.js';

const successful = (row: StoredRecord) => ['successful','posted','credited','settled'].includes(String(row.status ?? '').toLowerCase());
const textOf = (row: StoredRecord) => [row.type,row.entryType,row.description,row.reason].map(value=>String(value??'')).join(' ').toLowerCase();
const amountOf = (row: StoredRecord) => Math.max(0, Math.trunc(Number(row.amountKobo ?? row.amount) || 0));
const supplierComplete = (row: StoredRecord) => /^(completed|complete|delivered|success|successful)$/i.test(String((row.details as Record<string,unknown> | undefined)?.supplierStatus ?? ''));

export function summarizeWallet(ledger: StoredRecord[], providerOrders: StoredRecord[]) {
  const depositsKobo = ledger.filter(row => successful(row) && /top.?up|wallet funding|deposit|funding/.test(textOf(row)) && !/refund|adjustment/.test(textOf(row)) && String(row.type ?? '').toLowerCase() !== 'debit').reduce((sum,row)=>sum+amountOf(row),0);
  const marketplaceSpentKobo = ledger.filter(row => successful(row) && String(row.type ?? '').toLowerCase()==='debit' && /purchase from logifyx marketplace/.test(textOf(row))).reduce((sum,row)=>sum+amountOf(row),0);
  const providerSpentKobo = ledger.filter(row => successful(row) && /provider_finalization_capture/.test(textOf(row))).reduce((sum,row)=>sum+amountOf(row),0);
  // Count actual wallet refunds only. A reservation release returns funds that were never captured,
  // so it must not be counted as a refund in the reconciliation equation.
  const refundsKobo = ledger.filter(row => successful(row) && /provider_cancellation_refund|marketplace_refund|refund|wallet return/i.test(textOf(row)) && !/provider_finalization_release/.test(textOf(row))).reduce((sum,row)=>sum+amountOf(row),0);
  // Only refunds of captured purchases offset lifetime spend in the reconciliation equation.
  // Reservation releases were never counted as spend, so subtracting them again would
  // create a false mismatch even though the wallet balance is correct.
  const capturedPurchaseRefundsKobo = ledger.filter(row => successful(row) && /provider_cancellation_refund|marketplace_refund/i.test(textOf(row))).reduce((sum,row)=>sum+amountOf(row),0);
  const releasedKobo = ledger.filter(row => successful(row) && /provider_finalization_release/.test(textOf(row))).reduce((sum,row)=>sum+amountOf(row),0);
  const adjustmentCreditsKobo = ledger.filter(row => successful(row) && String(row.type ?? '').toLowerCase()==='credit' && !/top.?up|wallet funding|deposit|funding|refund|provider_finalization_release/.test(textOf(row))).reduce((sum,row)=>sum+amountOf(row),0);
  const adjustmentDebitsKobo = ledger.filter(row => successful(row) && String(row.type ?? '').toLowerCase()==='debit' && !/purchase from logifyx marketplace/.test(textOf(row))).reduce((sum,row)=>sum+amountOf(row),0);
  const reservedKobo = providerOrders.filter(row => ['reserved','provider_pending'].includes(String(row.status ?? '').toLowerCase()) || (String(row.kind)==='smm' && String(row.status)==='captured' && !supplierComplete(row))).reduce((sum,row)=>sum+amountOf(row),0);
  const spentKobo = marketplaceSpentKobo + providerSpentKobo;
  return { depositsKobo, spentKobo, refundsKobo, capturedPurchaseRefundsKobo, releasedKobo, adjustmentCreditsKobo, adjustmentDebitsKobo, reservedKobo };
}
