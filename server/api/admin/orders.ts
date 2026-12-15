import { listRecords, requireAdmin, TABLES, type StoredRecord } from '../_lib/appwrite.js';
type ApiResponse={status:(code:number)=>ApiResponse;setHeader?:(name:string,value:string)=>void;json:(body:unknown)=>void};
export default async function handler(request:Request,response:ApiResponse){
 response.setHeader?.('Cache-Control','private, no-store, max-age=0');
 response.setHeader?.('Pragma','no-cache');
 response.setHeader?.('Vary','Authorization');
 try{await requireAdmin(request);if(request.method!=='GET'){response.status(405).json({error:'Method not allowed.'});return;}
 const orders=await listRecords<StoredRecord>(TABLES.orders);
 response.status(200).json({orders:orders.sort((a,b)=>String(b.createdAt).localeCompare(String(a.createdAt)))});
 }catch(error){const msg=error instanceof Error?error.message:'Could not load orders.';response.status(msg.includes('Administrator')?403:401).json({error:msg});}
}
