import { getRecord, listRecords, requireAdmin, TABLES, updateRecord, type StoredRecord } from '../../../_lib/appwrite.js';
type ApiResponse={status:(code:number)=>ApiResponse;json:(body:unknown)=>void};
type Ticket=StoredRecord & {messages:Array<{sender:string;body:string;createdAt:string}>;status:string;lastMessageAt?:string};
export default async function handler(request:Request,response:ApiResponse){
 try{
  await requireAdmin(request);
  if(request.method==='GET'){
   const tickets=await listRecords<Ticket>(TABLES.tickets);
   response.status(200).json({tickets:tickets.sort((a,b)=>String(b.lastMessageAt ?? b.createdAt).localeCompare(String(a.lastMessageAt ?? a.createdAt)))});return;
  }
  if(request.method!=='POST'){response.status(405).json({error:'Method not allowed.'});return;}
  const match=(request.url||'').match(/\/api\/admin(?:-api)?\/support\/tickets\/([^/?]+)\/reply/);
  if(!match){response.status(404).json({error:'Support route not found.'});return;}
  const id=decodeURIComponent(match[1]),body=await request.json() as {message?:unknown};
  const message=typeof body.message==='string'?body.message.trim():'';
  if(message.length<2||message.length>1000){response.status(400).json({error:'Write a reply between 2 and 1,000 characters.'});return;}
  const ticket=await getRecord<Ticket>(TABLES.tickets,id);
  if(!ticket){response.status(404).json({error:'Support conversation was not found.'});return;}
  const now=new Date().toISOString(),messages=[...(ticket.messages??[]),{sender:'support',body:message,createdAt:now}];
  await updateRecord(TABLES.tickets,id,{messages,status:'replied',lastMessageAt:now});
  response.status(200).json({replied:true,ticket:{...ticket,messages,status:'replied',lastMessageAt:now}});
 }catch(error){const msg=error instanceof Error?error.message:'Could not process support request.';response.status(msg.includes('Administrator')?403:msg.includes('Authentication')?401:500).json({error:msg});}
}
