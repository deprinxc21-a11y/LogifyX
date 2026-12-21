import { getAuthenticatedUser, getRecord, createRecord, listRecords, TABLES, type StoredRecord } from '../_lib/appwrite.js';
type ApiResponse = { status: (code: number) => ApiResponse; json: (body: unknown) => void };
type Wallet = StoredRecord & { userId: string; balanceKobo: number };
type ProviderOrder = StoredRecord & { userId:string; kind:string; status:string; amountKobo:number; details?:Record<string,unknown> };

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
    if (request.method !== 'GET') { response.status(405).json({ error: 'Method not allowed.' }); return; }
    const user = await getAuthenticatedUser(request);
    const wallet = await ensureWallet(user.$id);
    const userQuery = JSON.stringify({ method: 'equal', attribute: 'userId', values: [user.$id] });
    const [ledgerRows, providerRows] = await Promise.all([
      listRecords<StoredRecord>(TABLES.ledger, [userQuery]),
      listRecords<ProviderOrder>(TABLES.providerOrders, [userQuery]),
    ]);
    const transactions = ledgerRows.sort((a:any,b:any)=>String(b.createdAt??'').localeCompare(String(a.createdAt??'')));
    const providerOrders = providerRows.filter(row=>row.userId===user.$id && ['logs','smm'].includes(row.kind));
    const reservedKobo = providerOrders.filter(row=>['reserved','provider_pending'].includes(String(row.status))).reduce((sum,row)=>sum+Math.max(0,Number(row.amountKobo)||0),0);
    const now = new Date();
    const monthStart = new Date(now.getFullYear(),now.getMonth(),1).toISOString();
    const ledgerSpentKobo = transactions.filter((row:any)=>
      String(row.createdAt??'')>=monthStart &&
      String(row.type??'').toLowerCase()==='debit' &&
      String(row.status??'').toLowerCase()==='successful' &&
      /purchase from logifyx marketplace/i.test(String(row.description??''))
    ).reduce((sum:number,row:any)=>sum+Math.abs(Number(row.amountKobo)||0),0);
    const providerSpentKobo = providerOrders.filter(row=>
      row.status==='captured' && String(row.createdAt??'')>=monthStart
    ).reduce((sum,row)=>sum+Math.max(0,Number(row.amountKobo)||0),0);
    const spentThisMonthKobo = ledgerSpentKobo + providerSpentKobo;
    response.status(200).json({
      balanceKobo:Number(wallet.balanceKobo)||0, reservedKobo, spentThisMonthKobo,
      transactions, providerOrders:providerOrders.map(row=>({
        id:row.id,kind:row.kind,status:row.status,amountKobo:Number(row.amountKobo)||0,
        createdAt:row.createdAt??null,updatedAt:row.updatedAt??null,
        description:String(row.details?.serviceName??row.details?.productName??(row.kind==='smm'?'Boost Socials':'Social Logs')),
      })),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Wallet could not be loaded.';
    response.status(message.includes('Authentication') ? 401 : 500).json({ error: message });
  }
}