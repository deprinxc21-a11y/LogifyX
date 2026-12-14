import { getRecord, getStorage, getTablesDB, listRecords, requireAdmin, TABLES, STORAGE_BUCKET_ID, updateRecord, type StoredRecord } from '../../_lib/appwrite.js';

type Order = StoredRecord & { status: string; paymentStatus?: string; transferReference?: string; fulfillmentStatus: string; email: string; items: Array<{id:number;name:string;quantity:number;unitPrice:number}> };
type Product = StoredRecord & { digitalFilePath?:string; digitalFileName?:string };
type Inventory = StoredRecord & { productId:number; status:string; account?:string; password?:string; notes?:string; createdAt?:string };
type Fulfilment = {status:'delivered'|'awaiting_stock';deliveredAccounts:Array<Record<string,unknown>>;deliveredFiles:Array<Record<string,unknown>>;assigned:Inventory[]};
type ApiResponse = { status:(code:number)=>ApiResponse; setHeader?:(name:string,value:string)=>void; json:(body:unknown)=>void };

async function buildFulfilment(order:Order):Promise<Fulfilment> {
  const [products, inventory] = await Promise.all([
    listRecords<Product>(TABLES.catalogue),
    listRecords<Inventory>(TABLES.inventory),
  ]);
  const productMap = new Map(products.map(p => [Number(p.id), p]));
  const deliveredFiles:Array<Record<string,unknown>>=[];
  const deliveredAccounts:Array<Record<string,unknown>>=[];
  const assigned:Inventory[]=[];
  const storage=getStorage();
  for(const line of order.items){
    const product=productMap.get(Number(line.id));
    if(!product || product.published===false) return {status:'awaiting_stock',assigned:[],deliveredAccounts:[],deliveredFiles:[]};
    if(product.digitalFilePath){
      const [bucketId,fileId]=product.digitalFilePath.split(':');
      if(bucketId===STORAGE_BUCKET_ID && fileId && /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,35}$/.test(fileId)){
        try {
          await storage.getFile({bucketId,fileId});
          deliveredFiles.push({
            productId:line.id,productName:line.name,
            fileName:product.digitalFileName||'download',storagePath:product.digitalFilePath,
          });
          continue;
        } catch {
          // Fall back to separately stocked account inventory when configured.
        }
      }
    }
    const matches=inventory.filter(item=>Number(item.productId)===Number(line.id)&&item.status==='available'&&!assigned.some(x=>x.id===item.id));
    if(matches.length<line.quantity) return {status:'awaiting_stock',assigned:[],deliveredAccounts:[],deliveredFiles:[]};
    for(const stock of matches.slice(0,line.quantity)){
      assigned.push(stock);
      deliveredAccounts.push({
        productId:line.id,productName:line.name,
        account:stock.account??'',password:stock.password??'',notes:stock.notes??'',
      });
    }
  }
  return {status:'delivered',assigned,deliveredAccounts,deliveredFiles};
}

export default async function handler(request:Request,response:ApiResponse){
  response.setHeader?.('Cache-Control','private, no-store, max-age=0');
  response.setHeader?.('Pragma','no-cache');
  response.setHeader?.('Vary','Authorization');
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
    const normalizedTransfer=order.transferReference.replace(/\s+/g,'').toLowerCase();
    const [otherOrders,topups,providerOrders]=await Promise.all([
      listRecords<Order>(TABLES.orders),
      listRecords<StoredRecord>(TABLES.topups),
      listRecords<StoredRecord>(TABLES.providerOrders),
    ]);
    if([...otherOrders.filter(row=>row.id!==reference),...topups,...providerOrders].some(row=>
      String(row.transferReference??'').replace(/\s+/g,'').toLowerCase()===normalizedTransfer &&
      row.status!=='payment_rejected' && row.status!=='rejected' && row.paymentStatus!=='rejected'
    )){
      response.status(409).json({error:'This transfer reference is already attached to another payment. Verify the original payment before approving this order.'});return;
    }
    const plan=await buildFulfilment(order);
    if(plan.status!=='delivered'){
      response.status(409).json({error:'Payment cannot be approved yet because this order does not have enough deliverable stock. Add stock or attach the digital file, then retry.'});
      return;
    }
    const now=new Date().toISOString();
    const tx=await getTablesDB().createTransaction();
    try{
      await updateRecord(TABLES.orders,reference,{
        status:'paid',
        paymentStatus:'approved_manually',
        paidAt:now,
        approvedAt:now,
        approvedBy:admin.email,
        fulfillmentStatus:plan.status,
        ...(plan.status==='delivered'?{deliveredAccounts:plan.deliveredAccounts,deliveredFiles:plan.deliveredFiles,deliveredAt:now}:{})
      },tx.$id,{status:order.status,paymentStatus:order.paymentStatus,transferReference:order.transferReference});
      if(plan.status==='delivered'){
        for(const stock of plan.assigned){
          await updateRecord(
            TABLES.inventory,
            stock.id,
            {status:'assigned',assignedOrder:reference,assignedTo:order.userId??''},
            tx.$id,
            {status:'available',productId:stock.productId},
          );
        }
      }
      await getTablesDB().updateTransaction({transactionId:tx.$id,commit:true});
    }catch(error){try{await getTablesDB().updateTransaction({transactionId:tx.$id,rollback:true});}catch{/* transaction may already be closed */}throw error;}
    response.status(200).json({approved:true,fulfillmentStatus:plan.status});
  }catch(error){
    const message=error instanceof Error?error.message:'Could not process order.';
    const conflict=/conflict|transaction/i.test(message);
    response.status(message.includes('Administrator')?403:message.includes('Authentication')?401:conflict?409:500).json({error:conflict?'This order or stock changed during approval. Refresh the order list and try again.':message});
  }
}
