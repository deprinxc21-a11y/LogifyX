import { listRecords, TABLES, type StoredRecord } from './_lib/appwrite.js';
type ApiResponse={status:(code:number)=>ApiResponse;setHeader?:(name:string,value:string)=>void;json:(body:unknown)=>void};
type Topup=StoredRecord&{userId:string;amountKobo:number;status:string;paymentMethod?:string;createdAt:string;email?:string};
type Order=StoredRecord&{userId?:string;email?:string;amount:number;status:string;paymentStatus?:string;fulfillmentStatus:string;items?:Array<{name?:string;quantity?:number}>;createdAt:string};
const masked=(email:string)=>{const local=(email.split('@')[0]||'Customer').replace(/[^a-z]/gi,'');const first=local.charAt(0)||'C';return first.toUpperCase()+'***'+(local.length>4?local.charAt(local.length-1).toLowerCase():'');};
const validDate=(value:unknown)=>typeof value==='string'&&Number.isFinite(Date.parse(value));
export default async function handler(request:Request,response:ApiResponse){
 if(request.method!=='GET'){response.status(405).json({error:'Method not allowed.'});return;}
 try{
  response.setHeader?.('Cache-Control','no-store, max-age=0');
  const [topups,orders]=await Promise.all([listRecords<Topup>(TABLES.topups),listRecords<Order>(TABLES.orders)]);
  const deposits=topups.filter(x=>x.status==='credited'&&x.paymentMethod==='opay_bank_transfer'&&Number.isSafeInteger(Number(x.amountKobo))&&Number(x.amountKobo)>0&&validDate(x.createdAt))
   .sort((a,b)=>Date.parse(b.createdAt)-Date.parse(a.createdAt)).slice(0,12).map(x=>({id:x.id,name:masked(String(x.email||'')),detail:'via Bank Transfer',amountKobo:Number(x.amountKobo),createdAt:x.createdAt,kind:'deposit'}));
  const purchases=orders.filter(x=>x.status==='paid'&&x.paymentStatus!=='rejected'&&x.fulfillmentStatus==='delivered'&&Number.isSafeInteger(Number(x.amount))&&Number(x.amount)>0&&Array.isArray(x.items)&&x.items.length>0&&validDate(x.createdAt))
   .sort((a,b)=>Date.parse(b.createdAt)-Date.parse(a.createdAt)).slice(0,12).map(x=>({id:x.id,name:masked(String(x.email||'')),detail:(x.items||[]).map(item=>String(item.name||'Digital Product')).join(', ').slice(0,90)+' Purchased',amountKobo:Number(x.amount),createdAt:x.createdAt,kind:'purchase'}));
  response.status(200).json({deposits,purchases});
 }catch(error){response.status(200).json({deposits:[],purchases:[],available:false});}
}
