import { listRecords, requireAdmin, TABLES, type StoredRecord } from '../../_lib/appwrite.js';
type ApiResponse={status:(code:number)=>ApiResponse;json:(body:unknown)=>void};
export default async function handler(request:Request,response:ApiResponse){
 try{await requireAdmin(request);if(request.method!=='GET'){response.status(405).json({error:'Method not allowed.'});return;}
 const tickets=await listRecords<StoredRecord>(TABLES.tickets);
 response.status(200).json({tickets:tickets.sort((a,b)=>String(b.lastMessageAt ?? b.createdAt).localeCompare(String(a.lastMessageAt ?? a.createdAt)))});
 }catch(error){const msg=error instanceof Error?error.message:'Could not load support tickets.';response.status(msg.includes('Administrator')?403:401).json({error:msg});}
}
