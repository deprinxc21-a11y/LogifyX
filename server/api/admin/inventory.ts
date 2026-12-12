import { createRecord, listRecords, requireAdmin, TABLES, type StoredRecord } from '../_lib/appwrite.js';
type ApiResponse={status:(code:number)=>ApiResponse;json:(body:unknown)=>void};
type Inventory=StoredRecord & {productId:number;account:string;password:string;notes:string;status:string;createdAt:string};
export default async function handler(request:Request,response:ApiResponse){
 try{
  await requireAdmin(request);
  if(request.method==='GET'){
   const items=await listRecords<Inventory>(TABLES.inventory);
   response.status(200).json({items:items.map(item=>({id:item.id,productId:item.productId,account:item.account,notes:item.notes,status:item.status,createdAt:item.createdAt}))});return;
  }
  if(request.method!=='POST'){response.status(405).json({error:'Method not allowed.'});return;}
  const body=await request.json() as {items?:Array<Record<string,unknown>>};
  if(!Array.isArray(body.items)||body.items.length<1||body.items.length>100){response.status(400).json({error:'Add between 1 and 100 inventory accounts at a time.'});return;}
  const catalogue=await listRecords<StoredRecord>(TABLES.catalogue);
  const validIds=new Set([1,2,3,4,5,6,7,8,9,10,11,12,13,...catalogue.map(p=>Number(p.id))]);
  const records=body.items.map(raw=>{
   const productId=Number(raw.productId),account=typeof raw.account==='string'?raw.account.trim():'',password=typeof raw.password==='string'?raw.password.trim():'',notes=typeof raw.notes==='string'?raw.notes.trim():'';
   if(!validIds.has(productId)||!account||!password||account.length>500||password.length>500||notes.length>2000)return null;
   return {productId,account,password,notes,status:'available',createdAt:new Date().toISOString()};
  });
  if(records.some(x=>!x)){response.status(400).json({error:'Each row needs a valid product ID, account/login and password.'});return;}
  for(const item of records) await createRecord(TABLES.inventory,crypto.randomUUID(),item!);
  response.status(200).json({added:records.length});
 }catch(error){const msg=error instanceof Error?error.message:'Could not save inventory.';response.status(msg.includes('Administrator')?403:msg.includes('Authentication')?401:500).json({error:msg});}
}
