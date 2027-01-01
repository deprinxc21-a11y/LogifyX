import { createHash } from 'node:crypto';
import { createRecord, listRecords, getRecord, requireAdmin, TABLES, updateRecord, getTablesDB, getStorage, DATABASE_ID, STORAGE_BUCKET_ID, type StoredRecord } from '../_lib/appwrite.js';
type ApiResponse={status:(code:number)=>ApiResponse;json:(body:unknown)=>void};
type Inventory=StoredRecord & {productId:number;account:string;password:string;notes:string;status:string;createdAt:string};
const fingerprint=(productId:number,account:string,password:string,contentHash='')=>createHash('sha256').update([productId,contentHash?('file:'+contentHash):account.trim().toLowerCase(),password.trim()].join('\u0000')).digest('hex').slice(0,32);
export default async function handler(request:Request,response:ApiResponse){
 try{
  await requireAdmin(request);
  if(request.method==='GET'){
   const items=await listRecords<Inventory>(TABLES.inventory);
   response.status(200).json({items:items.map(item=>({id:item.id,productId:item.productId,account:item.account,notes:item.notes,status:item.status,createdAt:item.createdAt,orderId:item.orderId||'',customerEmail:item.customerEmail||''}))});return;
  }
  if(request.method!=='POST'){response.status(405).json({error:'Method not allowed.'});return;}
  const body=await request.json() as {action?:string;id?:string;status?:string;items?:Array<Record<string,unknown>>};
  if(body.action==='status'){
   const id=typeof body.id==='string'?body.id.trim():'';
   if(!id||!['available','unavailable'].includes(String(body.status))){response.status(400).json({error:'A valid item ID and status are required.'});return;}
   const items=await listRecords<Inventory>(TABLES.inventory);
   const current=items.find(item=>item.id===id);
   if(!current){response.status(404).json({error:'Inventory item not found.'});return;}
   if(!['available','unavailable'].includes(String(current.status))){response.status(409).json({error:'Assigned or sold inventory cannot be changed here.'});return;}
   const db=getTablesDB();
   const statusTx=await db.createTransaction({ttl:60});
   try{
    await updateRecord(TABLES.inventory,id,{status:body.status},statusTx.$id,{status:current.status});
    // Re-read after staging so a concurrent reservation or inventory edit
    // cannot be overwritten by this administrator's stale status request.
    const latest=await getRecord<Inventory>(TABLES.inventory,id);
    if(!latest||latest.status!==current.status||latest.updatedAt!==current.updatedAt){
     throw new Error('Inventory item changed before its status update could commit.');
    }
    await db.updateTransaction({transactionId:statusTx.$id,commit:true});
   }catch(error){
    try{await db.updateTransaction({transactionId:statusTx.$id,rollback:true});}catch{/* transaction may already be closed */}
    const latest=await getRecord<Inventory>(TABLES.inventory,id);
    if(!latest||latest.status!==current.status){response.status(409).json({error:'This stock item changed while you were updating it. Refresh inventory and try again.'});return;}
    throw error;
   }
   response.status(200).json({updated:true,status:body.status});return;
  }
  if(body.action==='delete'){
   const id=typeof body.id==='string'?body.id.trim():'';
   if(!id){response.status(400).json({error:'A valid item ID is required.'});return;}
   const items=await listRecords<Inventory>(TABLES.inventory);
   const current=items.find(item=>item.id===id);
   if(!current){response.status(404).json({error:'Inventory item not found.'});return;}
   if(!['available','unavailable'].includes(String(current.status))){response.status(409).json({error:'Assigned or sold inventory cannot be deleted.'});return;}
   const db=getTablesDB();
   const deleteTx=await db.createTransaction({ttl:60});
   try{
    await db.deleteRow({databaseId:DATABASE_ID,tableId:TABLES.inventory,rowId:id,transactionId:deleteTx.$id});
    // The row may have been reserved after the initial listRecords() check.
    // Confirm its live state after staging the delete, before committing it.
    const latest=await getRecord<Inventory>(TABLES.inventory,id);
    if(!latest||!['available','unavailable'].includes(String(latest.status))||latest.status!==current.status||latest.updatedAt!==current.updatedAt){
     throw new Error('Inventory item changed before deletion could commit.');
    }
    await db.updateTransaction({transactionId:deleteTx.$id,commit:true});
   }catch(error){
    try{await db.updateTransaction({transactionId:deleteTx.$id,rollback:true});}catch{/* transaction may already be closed */}
    const latest=await getRecord<Inventory>(TABLES.inventory,id);
    if(!latest||!['available','unavailable'].includes(String(latest.status))){response.status(409).json({error:'This stock item changed while you were deleting it. Refresh inventory and try again.'});return;}
    throw error;
   }
   response.status(200).json({deleted:true});return;
  }
  if(body.action){response.status(400).json({error:'Unsupported inventory action.'});return;}
  if(!Array.isArray(body.items)||body.items.length<1||body.items.length>100){response.status(400).json({error:'Add between 1 and 100 inventory items at a time.'});return;}
  const catalogue=await listRecords<StoredRecord>(TABLES.catalogue);
  const validIds=new Set([1,2,3,4,5,6,7,8,9,10,11,12,13,...catalogue.map(p=>Number(p.id))]);
  const existing=await listRecords<Inventory>(TABLES.inventory);
  const known=new Set(existing.map(item=>fingerprint(Number(item.productId),String(item.account||''),String(item.password||''),String(item.contentHash||''))));
  const batch=new Set<string>();
  const records:Array<{id:string;record:Record<string,unknown>}>=[];
  const duplicates:string[]=[];
  for(let index=0;index<body.items.length;index++){
   const raw=body.items[index];
   const productId=Number(raw.productId),filePath=typeof raw.filePath==='string'?raw.filePath.trim():'',fileName=typeof raw.fileName==='string'?raw.fileName.trim().slice(0,140):'',fileMimeType=typeof raw.fileMimeType==='string'?raw.fileMimeType.slice(0,120):'',contentHash=typeof raw.contentHash==='string'?raw.contentHash.trim().toLowerCase():'',account=typeof raw.account==='string'?raw.account.trim():'',password=typeof raw.password==='string'?raw.password.trim():'',notes=typeof raw.notes==='string'?raw.notes.trim():'';
   const fileMatch=filePath.match(/^([^:]+):([A-Za-z0-9][A-Za-z0-9._-]{0,35})$/);
   if(!validIds.has(productId)||(!account&&!filePath)||account.length>2000||password.length>500||notes.length>2000||(filePath&&(!fileMatch||fileMatch[1]!==STORAGE_BUCKET_ID||!fileName||!/^[a-f0-9]{64}$/.test(contentHash)))){response.status(400).json({error:'Each stock item needs a valid product ID and either a credential line or a valid private uploaded file.'});return;}
   if(filePath){
    const fileId=fileMatch![2];
    const storage=getStorage();
    const storedFile=await storage.getFile({bucketId:STORAGE_BUCKET_ID,fileId});
    if(Number(storedFile.sizeOriginal)>10*1024*1024||storedFile.name!==fileName||(fileMimeType&&storedFile.mimeType!==fileMimeType)){
     response.status(400).json({error:'The uploaded digital file metadata does not match this stock record.'});return;
    }
    const permissions=Array.isArray(storedFile.$permissions)?storedFile.$permissions as string[]:[];
    if(permissions.some(permission => permission.trim() === 'read("any")')){
     response.status(400).json({error:'Digital stock files must remain private. This file has public read access.'});return;
    }
    const downloaded=await storage.getFileDownload({bucketId:STORAGE_BUCKET_ID,fileId});
    const actualHash=createHash('sha256').update(Buffer.from(downloaded as ArrayBuffer)).digest('hex');
    if(actualHash!==contentHash){
     response.status(400).json({error:'The uploaded digital file failed its integrity check. Re-upload the file before adding it to stock.'});return;
    }
   }
   const key=fingerprint(productId,account||fileName,password,contentHash);
   if(known.has(key)||batch.has(key)){duplicates.push('Row '+(index+1));continue;}
   batch.add(key);
   records.push({id:'inv_'+key,record:{productId,account:account||fileName,password,notes,status:'available',createdAt:new Date().toISOString(),...(filePath?{filePath,fileName,fileMimeType,contentHash}:{})}});
  }
  let added=0;
  if(records.length){
   const db=getTablesDB();
   const tx=await db.createTransaction({ttl:60});
   try{
    for(const item of records)await createRecord(TABLES.inventory,item.id,item.record,tx.$id);
    await db.updateTransaction({transactionId:tx.$id,commit:true});
    added=records.length;
   }catch(error){
    try{await db.updateTransaction({transactionId:tx.$id,rollback:true});}catch{/* transaction may already be closed */}
    const message=error instanceof Error?error.message:'';
    if(/already exists|duplicate|conflict/i.test(message)){
     response.status(409).json({error:'A duplicate stock item was uploaded concurrently. No new stock was saved; refresh inventory and retry.',duplicateCount:1});
     return;
    }
    throw error;
   }
  }
  response.status(200).json({added,duplicateCount:duplicates.length,duplicates,message:duplicates.length?added+' added; '+duplicates.length+' duplicate item(s) skipped.':'All '+added+' inventory item(s) added.'});
 }catch(error){const msg=error instanceof Error?error.message:'Could not save inventory.';response.status(msg.includes('Administrator')?403:msg.includes('Authentication')?401:500).json({error:msg});}
}
