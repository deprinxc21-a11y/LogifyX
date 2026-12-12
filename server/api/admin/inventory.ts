import { requireAdmin } from '../_lib/appwrite.js';
type ApiResponse={status:(code:number)=>ApiResponse;json:(body:unknown)=>void};
export default async function handler(request:Request,response:ApiResponse){
 try{
  await requireAdmin(request);
  if(request.method==='GET'){
   response.status(200).json({items:[],notice:'Credential-based account inventory is disabled. Only licensed digital files and authorized redemption codes may be fulfilled.'});return;
  }
  if(request.method==='POST'){
   response.status(403).json({error:'Account/password inventory is disabled. Use licensed digital files or authorized redemption codes only.'});return;
  }
  response.status(405).json({error:'Method not allowed.'});
 }catch(error){
  const msg=error instanceof Error?error.message:'Inventory request failed.';
  response.status(msg.includes('Administrator')?403:msg.includes('Authentication')?401:500).json({error:msg});
 }
}
