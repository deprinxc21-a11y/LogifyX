import { listRecords, TABLES, type StoredRecord } from './_lib/appwrite.js';

type PriceRecord = StoredRecord & { kind?:string; productName?:string; sellingPrice?:number; status?:string; availability?:string; hidden?:boolean };
type Res = { status:(code:number)=>Res; json:(body:unknown)=>void };

// Public catalogue is deliberately allowlisted. It never returns supplier names,
// supplier costs, profit, internal IDs, or account/login products.
const classify = (name:string) => {
  const value=name.toLowerCase();
  if (/vpn|virtual private network/.test(value)) return 'VPN & Privacy';
  if (/proxy|proxies/.test(value)) return 'Proxy Services';
  if (/subscription|software|productivity|digital tool|license|licence/.test(value)) return 'Digital Subscriptions';
  return null;
};
export default async function handler(request:Request,response:Res){
  if(request.method!=='GET'){response.status(405).json({error:'Method not allowed.'});return;}
  try{
    const records=await listRecords<PriceRecord>(TABLES.providerOrders);
    const products=records.filter(item=>item.kind==='price_control'&&item.status==='approved'&&item.hidden!==true&&item.availability==='in_stock')
      .map(item=>({name:String(item.productName??''),price:Number(item.sellingPrice),category:classify(String(item.productName??''))}))
      .filter(item=>item.category&&item.name.length>0&&Number.isSafeInteger(item.price)&&item.price>0)
      .map(item=>({name:item.name,price:item.price,category:item.category}));
    response.status(200).json({products});
  }catch(error){response.status(503).json({error:'The approved digital-services catalogue is temporarily unavailable.'});}
}
