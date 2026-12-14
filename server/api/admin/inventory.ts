import { listRecords, requireAdmin, TABLES, type StoredRecord } from '../_lib/appwrite.js';

type ApiResponse={status:(code:number)=>ApiResponse;setHeader?:(name:string,value:string)=>void;json:(body:unknown)=>void};
type Inventory=StoredRecord & {productId:number;status:string;createdAt?:string};

export default async function handler(request:Request,response:ApiResponse){
  response.setHeader?.('Cache-Control','private, no-store, max-age=0');
  response.setHeader?.('Pragma','no-cache');
  response.setHeader?.('Vary','Authorization');
  try{
    await requireAdmin(request);
    if(request.method==='GET'){
      const items=await listRecords<Inventory>(TABLES.inventory);
      response.status(200).json({
        credentialInventoryDisabled:true,
        items:items.map(item=>({id:item.id,productId:item.productId,status:item.status,createdAt:item.createdAt})),
      });
      return;
    }
    if(request.method==='POST'){
      response.status(410).json({
        error:'Credential-based inventory is disabled. Account usernames and passwords cannot be added, edited, assigned, or delivered. Use verified digital-file fulfilment instead.',
      });
      return;
    }
    response.status(405).json({error:'Method not allowed.'});
  }catch(error){
    const msg=error instanceof Error?error.message:'Could not load inventory.';
    response.status(msg.includes('Administrator')?403:msg.includes('Authentication')?401:500).json({error:msg});
  }
}
