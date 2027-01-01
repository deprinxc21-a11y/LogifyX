import { getAuthenticatedUser, getRecord, createRecord, listRecords, TABLES, type StoredRecord } from '../_lib/appwrite.js';
import { summarizeWallet } from '../_lib/wallet-summary.js';
type ApiResponse = { status: (code: number) => ApiResponse; setHeader?: (name: string, value: string) => void; json: (body: unknown) => void };
type Wallet = StoredRecord & { userId: string; balanceKobo: number };
type ProviderOrder = StoredRecord & { userId:string; kind:string; status:string; amountKobo:number; details?:Record<string,unknown> };
type MarketplaceOrder = StoredRecord & { userId:string; status:string; fulfillmentStatus:string; paymentMethod:string; amount:number; deliveredAt?:string; updatedAt?:string };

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
    if (request.method !== 'GET') { response.status(405).json({ error: 'Method not allowed.' }); return; }
    const user = await getAuthenticatedUser(request);
    const wallet = await ensureWallet(user.$id);
    const userQuery = JSON.stringify({ method: 'equal', attribute: 'userId', values: [user.$id] });
    const [ledgerRows, providerRows, marketplaceRows] = await Promise.all([
      listRecords<StoredRecord>(TABLES.ledger, [userQuery]),
      listRecords<ProviderOrder>(TABLES.providerOrders, [userQuery]),
      listRecords<MarketplaceOrder>(TABLES.orders, [userQuery]),
    ]);
    const providerOrders = providerRows.filter(row=>row.userId===user.$id && ['logs','smm','sms'].includes(row.kind));
    const providerById = new Map(providerOrders.map(row=>[row.id,row]));
    const marketplaceById = new Map(marketplaceRows.map(row=>[row.id,row]));
    const supplierComplete = (row:ProviderOrder) => /^(completed|complete|delivered|success|successful)$/i.test(String(row.details?.supplierStatus??''));
    const transactions = ledgerRows.map((row:any)=>{
      const reference=String(row.reference??'');
      const provider = providerById.get(reference);
      const marketplace = marketplaceById.get(reference);
      if (provider) {
        const product=String(provider.details?.serviceName??provider.details?.productName??(provider.kind==='smm'?'Boost Socials':provider.kind==='sms'?'Buy Numbers':'Social Logs'));
        const orderId=String(provider.providerOrderId||provider.id);
        const refund=/provider_finalization_release|provider_cancellation_refund/i.test(String(row.type??'')) || ['refunded','released'].includes(String(provider.status));
        const payment=/provider_finalization_capture/i.test(String(row.type??''));
        return {...row,orderId,productName:product,customerDescription:refund?`Refund for Order ${orderId} - ${product} could not be delivered`:payment?`Payment for Order ${orderId} - ${product}`:String(row.description??'Wallet transaction'),...(refund?{walletState:'refunded',refundNotification:{title:'Your refund has been added',orderId,product,amountKobo:Math.max(0,Number(row.amountKobo??row.amount)||0),reason:String(provider.releaseReason||provider.failureReason||row.description||'The order could not be delivered.'),destination:'LogifyX wallet',createdAt:String(row.createdAt||provider.updatedAt||'')}}:{}),...(provider.kind==='smm'&&provider.status==='captured'&&!supplierComplete(provider)?{walletState:'reserved'}:{}),...(provider.status==='captured'&&(provider.kind==='logs'||supplierComplete(provider))?{walletState:'completed'}:{})};
      }
      if (marketplace) {
        const product=Array.isArray(marketplace.items)?marketplace.items.map((item:any)=>String(item.name??'Product')).join(', '):'Marketplace order';
        return {...row,orderId:reference,productName:product,customerDescription:`Payment for Order ${reference} - ${product}`};
      }
      if (/top.?up|wallet funding|deposit|funding/i.test(String(row.type??'')+' '+String(row.description??''))) return {...row,customerDescription:'Wallet top-up'};
      if (/refund|wallet return/i.test(String(row.type??'')+' '+String(row.description??''))) return {...row,orderId:reference,customerDescription:`Refund for Order ${reference} - Your order could not be delivered`};
      return {...row,customerDescription:String(row.description??'Wallet transaction')};
    }).sort((a:any,b:any)=>String(b.createdAt??'').localeCompare(String(a.createdAt??'')));
    const accounting = summarizeWallet(ledgerRows, providerOrders);
    const reservedKobo = accounting.reservedKobo;
    const balanceKobo = Number(wallet.balanceKobo)||0;
    const bonusBalanceKobo = Math.max(0, Number(wallet.bonusBalanceKobo)||0);
    const reconciliationDeltaKobo = accounting.depositsKobo + accounting.adjustmentCreditsKobo - accounting.adjustmentDebitsKobo - (balanceKobo + reservedKobo + accounting.spentKobo - accounting.capturedPurchaseRefundsKobo);
    const now = new Date();
    const monthStart = new Date(now.getFullYear(),now.getMonth(),1).toISOString();
    const spentThisMonthKobo = ledgerRows.filter((row:any)=>
      String(row.status??'').toLowerCase()==='successful' &&
      String(row.createdAt??'')>=monthStart &&
      ((String(row.type??'').toLowerCase()==='debit' && /purchase from logifyx marketplace/i.test(String(row.description??''))) ||
       /provider_finalization_capture/i.test(String(row.type??'')))
    ).reduce((sum:number,row:any)=>sum+Math.max(0,Number(row.amountKobo??row.amount)||0),0);

    response.status(200).json({
      balanceKobo, bonusBalanceKobo, reservedKobo, spentThisMonthKobo,
      reconciliationDeltaKobo,
      reconciliationStatus:reconciliationDeltaKobo===0?'reconciled':'needs_review',
      lifetimeDepositedKobo:accounting.depositsKobo,
      lifetimeSpentKobo:accounting.spentKobo,
      lifetimeRefundedKobo:accounting.refundsKobo,
      releasedReservationsKobo:accounting.releasedKobo,
      walletAdjustmentCreditsKobo:accounting.adjustmentCreditsKobo,
      walletAdjustmentDebitsKobo:accounting.adjustmentDebitsKobo,
      transactions, providerOrders:providerOrders.map(row=>({
        id:row.id,kind:row.kind,status:row.status,amountKobo:Number(row.amountKobo)||0,
        createdAt:row.createdAt??null,updatedAt:row.updatedAt??null,
        description:String(row.details?.serviceName??row.details?.productName??(row.kind==='smm'?'Boost Socials':row.kind==='sms'?'Buy Numbers':'Social Logs')),
      })),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Wallet could not be loaded.';
    response.status(message.includes('Authentication') ? 401 : 500).json({ error: message });
  }
}