import { createRecord, getAuthenticatedUser, listRecords, TABLES, type StoredRecord } from '../_lib/appwrite.js';
type ApiResponse={status:(code:number)=>ApiResponse;setHeader?:(name:string,value:string)=>void;json:(body:unknown)=>void};
type Ticket=StoredRecord & {userId:string;customerEmail:string;status:string;messages:Array<{sender:string;body:string;createdAt:string}>;createdAt:string;updatedAt:string};
export default async function handler(request:Request,response:ApiResponse){
 response.setHeader?.('Cache-Control','private, no-store, max-age=0');
 response.setHeader?.('Pragma','no-cache');
 response.setHeader?.('Vary','Authorization');
 try{
  const user=await getAuthenticatedUser(request);
  if(request.method==='GET'){
   const tickets=await listRecords<Ticket>(TABLES.tickets);
   response.status(200).json({tickets:tickets.filter(t=>t.userId===user.$id).sort((a,b)=>String(b.updatedAt).localeCompare(String(a.updatedAt)))});return;
  }
  if(request.method!=='POST'){response.status(405).json({error:'Method not allowed.'});return;}
  const body=await request.json() as {message?:unknown};
  const message=typeof body.message==='string'?body.message.trim():'';
  if(message.length<3||message.length>1000){response.status(400).json({error:'Write a message between 3 and 1,000 characters.'});return;}
  const now=new Date().toISOString(),id=crypto.randomUUID();
  const ticket={id,userId:user.$id,customerEmail:user.email??'',status:'open',createdAt:now,updatedAt:now,messages:[{sender:'customer',body:message,createdAt:now}]};
  await createRecord(TABLES.tickets,id,ticket);
  response.status(201).json({ticket});
 }catch(error){
  const message=error instanceof Error?error.message:'';
  const status=message.toLowerCase().includes('authentication')?401:500;
  response.status(status).json({error:status===401?'Authentication required.':'Support request could not be processed. Please try again.'});
 }
}
