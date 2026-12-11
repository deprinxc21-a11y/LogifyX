import { getRecord, getTablesDB, listRecords, requireAdmin, TABLES, updateRecord, type StoredRecord } from '../../_lib/appwrite.js';

type Order = StoredRecord & { status: string; paymentStatus?: string; transferReference?: string; fulfillmentStatus: string; email: string; items: Array<{id:number;name:string;quantity:number;unitPrice:number}> };
type Inventory = StoredRecord & { productId:number; status:string; account:string; password:string; notes:string };
type Product = StoredRecord & { digitalFilePath?:string; digitalFileName?:string };
type ApiResponse = { status:(code:number)=>ApiResponse; json:(body:unknown)=>void };

async function buildFulfilment(order:Order) {
  const [products, inventory] = await Promise.all([listRecords<Product>(TABLES.catalogue),listRecords<Inventory>(TABLES.inventory)]);
  const productMap=new Map(products.map(p=>[Number(p.id),p]));
  const available=inventory.filter(i=>i.status==='available');
  const assigned:Inventory[]=[];
  const deliveredAccounts:unknown[]=[];
  const deliveredFiles:unknown[]=[];
  for(const line of order.items){
    const product=productMap.get(line.id);
    if(product?.digitalFilePath){
      deliveredFiles.push({productId:line.id,productName:line.name,fileName:product.digitalFileName||'download',storagePath:product.digitalFilePath});
      continue;
    }
    const matches=available.filter(i=>i.productId===line.id&&!assigned.some(a=>a.id===i.id));
    if(matches.length<line.quantity) return {status:'awaiting_stock' as const,assigned:[],deliveredAccounts:[],deliveredFiles:[]};
    assigned.push(...matches.slice(0,line.quantity));
    for(const item of matches.slice(0,line.quantity)) deliveredAccounts.push({productId:line.id,productName:line.name,account:item.account,password:item.password,notes:item.notes});
  }
  return {status:'delivered' as const,assigned,deliveredAccounts,deliveredFiles};
}

export default async function handler(request:Request,response:ApiResponse){
  try{
    const admin = await requireAdmin(request);
    const path=request.url||'';
    if(request.method==='GET'){
      const orders=await listRecords<Order>(TABLES.orders);
      response.status(200).json({orders:orders.sort((a,b)=>String(b.createdAt).localeCompare(String(a.createdAt)))});
      return;
    }
    if(request.method!=='POST'){response.status(405).json({error:'Method not allowed.'});return;}
    const match=path.match(/\/api\/admin\/orders\/([^/?]+)\/(approve|reject)/);
    if(!match){response.status(404).json({error:'Order action not found.'});return;}
    const [,rawReference,action]=match;
    const reference=decodeURIComponent(rawReference);
    const order=await getRecord<Order>(TABLES.orders,reference);
    if(!order){response.status(404).json({error:'Order not found.'});return;}
    if(action==='reject'){
      if(order.status==='paid'){response.status(409).json({error:'A paid order cannot be rejected.'});return;}
      const tx=await getTablesDB().createTransaction();
      try{
        await updateRecord(TABLES.orders,reference,{status:'payment_rejected',paymentStatus:'rejected',rejectedAt:new Date().toISOString()},tx.$id,{status:order.status,paymentStatus:order.paymentStatus});
        await getTablesDB().updateTransaction({transactionId:tx.$id,commit:true});
      }catch(error){try{await getTablesDB().updateTransaction({transactionId:tx.$id,rollback:true});}catch{/* transaction may already be closed */}throw error;}
      response.status(200).json({rejected:true});return;
    }
    if(order.status==='paid'){response.status(200).json({approved:true,alreadyApproved:true,fulfillmentStatus:order.fulfillmentStatus});return;}
    if(order.paymentStatus!=='awaiting_verification'||!order.transferReference){response.status(409).json({error:'Customer has not submitted a transfer reference.'});return;}
    const plan=await buildFulfilment(order);
    const now=new Date().toISOString();
    const tx=await getTablesDB().createTransaction();
    try{
      for(const item of plan.assigned){
        await updateRecord(TABLES.inventory,item.id,{status:'assigned',assignedOrder:reference,assignedTo:order.email},tx.$id,{status:'available'});
      }
      await updateRecord(TABLES.orders,reference,{
        status:'paid',
        paymentStatus:'approved_manually',
        paidAt:now,
        approvedAt:now,
        approvedBy:admin.email,
        fulfillmentStatus:plan.status,
        ...(plan.status==='delivered'?{deliveredAccounts:plan.deliveredAccounts,deliveredFiles:plan.deliveredFiles,deliveredAt:now}:{})
      },tx.$id,{status:order.status,paymentStatus:order.paymentStatus,transferReference:order.transferReference});
      await getTablesDB().updateTransaction({transactionId:tx.$id,commit:true});
    }catch(error){try{await getTablesDB().updateTransaction({transactionId:tx.$id,rollback:true});}catch{/* transaction may already be closed */}throw error;}
    response.status(200).json({approved:true,fulfillmentStatus:plan.status});
  }catch(error){
    const message=error instanceof Error?error.message:'Could not process order.';
    const conflict=/conflict|transaction/i.test(message);
    response.status(message.includes('Administrator')?403:message.includes('Authentication')?401:conflict?409:500).json({error:conflict?'This order or stock changed during approval. Refresh the order list and try again.':message});
  }
}
