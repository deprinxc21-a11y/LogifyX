import { getAuthenticatedUser, listRecords, TABLES, type StoredRecord } from './_lib/appwrite.js';
type ApiResponse={status:(code:number)=>ApiResponse;setHeader?:(name:string,value:string)=>void;json:(body:unknown)=>void};
type Order=StoredRecord & {userId?:string;email:string;amount:number;currency:string;items:unknown[];status:string;fulfillmentStatus:string;paymentMethod?:string;paymentStatus?:string;transferReference?:string;deliveredAccounts?:unknown[];deliveredFiles?:Array<{itemId?:string;productId:number;productName:string;fileName:string;storagePath:string}>};
const equalQuery=(attribute:string,value:string)=>JSON.stringify({method:'equal',attribute,values:[value]});
export default async function handler(request:Request,response:ApiResponse){
 response.setHeader?.('Cache-Control','private, no-store, max-age=0');
 response.setHeader?.('Pragma','no-cache');
 response.setHeader?.('Vary','Authorization');
 try{
  const user=await getAuthenticatedUser(request);
  // Fetch the signed-in user's orders in Appwrite, rather than scanning the entire table.
  const ownOrders=await listRecords<Order>(TABLES.orders,[equalQuery('userId',user.$id)]);
  // Preserve the legacy verified-email recovery path, also using indexed lookups.
  const email=user.email?.trim();
  const legacyOrders:Order[]=[];
  if(user.emailVerification===true && email){
   const variants=[...new Set([email,email.toLowerCase()])];
   const matches=await Promise.all(variants.map(value=>listRecords<Order>(TABLES.orders,[equalQuery('email',value)])));
   for(const order of matches.flat()){
    if(order.email?.toLowerCase()===email.toLowerCase() && !ownOrders.some(existing=>existing.id===order.id) && !legacyOrders.some(existing=>existing.id===order.id)) legacyOrders.push(order);
   }
  }
  const orders=[...ownOrders,...legacyOrders].map(order=>{
   const deliveredAccounts=order.status==='paid'?(order.deliveredAccounts??[]):[];
   const deliveredFiles=order.status==='paid'?(order.deliveredFiles??[]):[];
   const hasDelivery=deliveredAccounts.length>0 || deliveredFiles.length>0;
   return {
    id:order.id,email:order.email,amount:order.amount,currency:order.currency,items:order.items,status:order.status,
    paymentMethod:order.paymentMethod,paymentStatus:order.paymentStatus,transferReference:order.transferReference,
    fulfillmentStatus:hasDelivery?'delivered':(order.fulfillmentStatus||'pending'),
    deliveredAccounts,deliveredFiles:deliveredFiles.map(file=>({itemId:file.itemId,productId:file.productId,productName:file.productName,fileName:file.fileName})),
    ...(order.refundRequest ? {refundRequest:order.refundRequest} : {}),
    createdAt:order.createdAt,
   };
  });
  response.status(200).json({orders,email:user.email??''});
 }catch(error){
  const message=error instanceof Error?error.message:'Account data could not be loaded.';
  const code=(error as {code?:number})?.code;
  const isAuth=code===401 || /authentication required|unauthorized/i.test(message);
  if(!isAuth) console.error('[LogifyX account] Account data request failed:', error);
  response.status(isAuth?401:500).json({error:isAuth?'Authentication required.':'Account data could not be loaded. Please try again.'});
 }
}
