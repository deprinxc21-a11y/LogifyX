import { createRecord, listRecords, requireAdmin, TABLES, updateRecord, getTablesDB, DATABASE_ID, type StoredRecord } from '../_lib/appwrite.js';
type ApiResponse={status:(code:number)=>ApiResponse;setHeader?:(name:string,value:string)=>void;json:(body:unknown)=>void};
type Inventory=StoredRecord & {productId:number;account:string;password:string;notes:string;status:string;createdAt:string};
export default async function handler(request:Request,response:ApiResponse){
 response.setHeader?.('Cache-Control','private, no-store, max-age=0');
 response.setHeader?.('Pragma','no-cache');
 response.setHeader?.('Vary','Authorization');
 try{
  await requireAdmin(request);
  if(request.method==='GET'){
   const items=await listRecords<Inventory>(TABLES.inventory);
   response.status(200).json({items:items.map(item=>({id:item.id,productId:item.productId,account:item.account,notes:item.notes,status:item.status,createdAt:item.createdAt}))});return;
  }
  if(request.method!=='POST'){response.status(405).json({error:'Method not allowed.'});return;}
  response.status(410).json({error:'Credential-based inventory is disabled. Do not add, edit, or assign account usernames or passwords. Use verified digital-file delivery instead.'});return;
  const body=await request.json() as {action?:string;id?:string;status?:string;productId?:number;account?:string;password?:string;notes?:string;items?:Array<Record<string,unknown>>};
  if(body.action==='status'){
   const id=typeof body.id==='string'?body.id.trim():'';
   if(!id||!['available','unavailable'].includes(String(body.status))){response.status(400).json({error:'A valid item ID and status are required.'});return;}
   const items=await listRecords<Inventory>(TABLES.inventory);
   const current=items.find(item=>item.id===id);
   if(!current){response.status(404).json({error:'Inventory item not found.'});return;}
   if(!['available','unavailable'].includes(String(current.status))){response.status(409).json({error:'Assigned or sold inventory cannot be changed here.'});return;}
   const tx=await getTablesDB().createTransaction();
   try{
    await updateRecord(TABLES.inventory,id,{status:body.status},tx.$id,{status:current.status});
    await getTablesDB().updateTransaction({transactionId:tx.$id,commit:true});
   }catch(error){
    try{await getTablesDB().updateTransaction({transactionId:tx.$id,rollback:true});}catch{/* transaction may already be closed */}
    throw error;
   }
   response.status(200).json({updated:true,status:body.status});return;
  }
  if(body.action==='edit'){
   const id=typeof body.id==='string'?body.id.trim():'';
   const productId=Number(body.productId);
   const account=typeof body.account==='string'?body.account.trim():'';
   const password=typeof body.password==='string'?body.password.trim():'';
   const notes=typeof body.notes==='string'?body.notes.trim():'';
   if(!id||!Number.isInteger(productId)||!account||account.length>500||password.length>500||notes.length>2000){response.status(400).json({error:'Provide a valid product and account/login.'});return;}
   const [items,catalogue]=await Promise.all([listRecords<Inventory>(TABLES.inventory),listRecords<StoredRecord>(TABLES.catalogue)]);
   const current=items.find(item=>item.id===id);
   const validIds=new Set([1,2,3,4,5,6,7,8,9,10,11,12,13,...catalogue.map(p=>Number(p.id))]);
   if(!current){response.status(404).json({error:'Inventory item not found.'});return;}
   if(!['available','unavailable'].includes(String(current.status))){response.status(409).json({error:'Assigned or sold inventory cannot be edited.'});return;}
   if(!validIds.has(productId)){response.status(400).json({error:'Select a valid catalogue product.'});return;}
   const tx=await getTablesDB().createTransaction();
   try{
    await updateRecord(TABLES.inventory,id,{productId,account,notes,...(password?{password}:{})},tx.$id,{status:current.status,productId:current.productId});
    await getTablesDB().updateTransaction({transactionId:tx.$id,commit:true});
   }catch(error){
    try{await getTablesDB().updateTransaction({transactionId:tx.$id,rollback:true});}catch{/* transaction may already be closed */}
    throw error;
   }
   response.status(200).json({updated:true});return;
  }
  if(body.action==='delete'){
   const id=typeof body.id==='string'?body.id.trim():'';
   if(!id){response.status(400).json({error:'A valid inventory item ID is required.'});return;}
   const items=await listRecords<Inventory>(TABLES.inventory);
   const current=items.find(item=>item.id===id);
   if(!current){response.status(404).json({error:'Inventory item not found.'});return;}
   if(!['available','unavailable'].includes(String(current.status))){response.status(409).json({error:'Assigned or sold inventory cannot be deleted.'});return;}
   // First reserve the row as unavailable in a transaction. This makes it
   // ineligible for fulfilment before the physical delete is attempted.
   // If a concurrent order assignment wins the write race, this transaction
   // conflicts and the delete is never attempted.
   const tx=await getTablesDB().createTransaction();
   try{
    await updateRecord(TABLES.inventory,id,{status:'unavailable'},tx.$id,{status:current.status});
    // Stage the physical delete in the same transaction. This closes the
    // gap where another admin could re-enable the row after reservation.
    await getTablesDB().deleteRow({databaseId:DATABASE_ID,tableId:TABLES.inventory,rowId:id,transactionId:tx.$id});
    await getTablesDB().updateTransaction({transactionId:tx.$id,commit:true});
   }catch(error){
    try{await getTablesDB().updateTransaction({transactionId:tx.$id,rollback:true});}catch{/* transaction may already be closed */}
    throw error;
   }
   response.status(200).json({deleted:true});return;
  }
  if(body.action){response.status(400).json({error:'Unsupported inventory action.'});return;}
  if(!Array.isArray(body.items)||body.items.length<1||body.items.length>100){response.status(400).json({error:'Add between 1 and 100 inventory accounts at a time.'});return;}
  const catalogue=await listRecords<StoredRecord>(TABLES.catalogue);
  const validIds=new Set([1,2,3,4,5,6,7,8,9,10,11,12,13,...catalogue.map(p=>Number(p.id))]);
  const records=body.items.map(raw=>{
   const productId=Number(raw.productId),account=typeof raw.account==='string'?raw.account.trim():'',password=typeof raw.password==='string'?raw.password.trim():'',notes=typeof raw.notes==='string'?raw.notes.trim():'';
   if(!validIds.has(productId)||!account||!password||account.length>500||password.length>500||notes.length>2000)return null;
   return {productId,account,password,notes,status:'available',createdAt:new Date().toISOString()};
  });
  if(records.some(x=>!x)){response.status(400).json({error:'Each row needs a valid product ID, account/login and password.'});return;}
  const tx=await getTablesDB().createTransaction();
  try{
   for(const item of records) await createRecord(TABLES.inventory,crypto.randomUUID(),item!,tx.$id);
   await getTablesDB().updateTransaction({transactionId:tx.$id,commit:true});
  }catch(error){
   try{await getTablesDB().updateTransaction({transactionId:tx.$id,rollback:true});}catch{/* transaction may already be closed */}
   throw error;
  }
  response.status(200).json({added:records.length});
 }catch(error){const msg=error instanceof Error?error.message:'Could not save inventory.';const conflict=/conflict|transaction|changed before/i.test(msg);response.status(msg.includes('Administrator')?403:msg.includes('Authentication')?401:conflict?409:500).json({error:conflict?'Inventory changed while this request was being saved. Refresh the stock list and try again.':msg});}
}
