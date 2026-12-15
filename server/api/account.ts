import { getAuthenticatedUser, listRecords, TABLES, type StoredRecord } from './_lib/appwrite.js';
type ApiResponse={status:(code:number)=>ApiResponse;json:(body:unknown)=>void};
type Order=StoredRecord & {userId?:string;email:string;amount:number;currency:string;items:unknown[];status:string;fulfillmentStatus:string;deliveredAccounts?:unknown[];deliveredFiles?:Array<{productId:number;productName:string;fileName:string;storagePath:string}>};
export default async function handler(request:Request,response:ApiResponse){
 try{
  const user=await getAuthenticatedUser(request);
  const records=await listRecords<Order>(TABLES.orders);
  const orders=records.filter(order=>order.userId===user.$id || (user.emailVerification === true && order.email?.toLowerCase() === user.email?.toLowerCase())).map(order=>({
   id:order.id,email:order.email,amount:order.amount,currency:order.currency,items:order.items,status:order.status,
   fulfillmentStatus:order.fulfillmentStatus,deliveredAccounts:order.status==='paid'?(order.deliveredAccounts??[]):[],
   deliveredFiles:order.status==='paid'?(order.deliveredFiles??[]).map(file=>({productId:file.productId,productName:file.productName,fileName:file.fileName})):[],
   createdAt:order.createdAt,
  }));
  response.status(200).json({orders,email:user.email??''});
 }catch(error){
  const message=error instanceof Error?error.message:'Account data could not be loaded.';
  const code=(error as {code?:number})?.code;
  const isAuth=code===401 || /authentication required|unauthorized/i.test(message);
  if(!isAuth) console.error('[LogifyX account] Account data request failed:', error);
  response.status(isAuth?401:500).json({error:isAuth?'Authentication required.':'Account data could not be loaded. Please try again.'});
 }
}
