import { getRecord, getTablesDB, getUserEmailById, listRecords, requireAdmin, TABLES, updateRecord, type StoredRecord } from '../../_lib/appwrite.js';

type Order = StoredRecord & { status: string; paymentStatus?: string; transferReference?: string; fulfillmentStatus: string; email: string; userId?:string; items: Array<{id:number;name:string;quantity:number;unitPrice:number}>; reservedInventoryIds?:string[] };
type Product = StoredRecord & { digitalFilePath?:string; digitalFileName?:string };
type ApiResponse = { status:(code:number)=>ApiResponse; json:(body:unknown)=>void };

type InventoryItem = StoredRecord & {productId:number;account:string;password?:string;notes?:string;status:string;createdAt?:string;orderId?:string;filePath?:string;fileName?:string;fileMimeType?:string};
async function buildFulfilment(order:Order,allowAvailableStock=false) {
  const inventory = await listRecords<InventoryItem>(TABLES.inventory);
  const totalQuantity=order.items.reduce((sum,line)=>sum+Number(line.quantity||0),0);
  const reservedIds=Array.isArray(order.reservedInventoryIds)?order.reservedInventoryIds:[];
  const reserved=reservedIds.length?inventory.filter(item=>reservedIds.includes(item.id)&&item.status==='reserved'&&item.orderId===order.id):[];
  // Initial approval must use only stock reserved for this order. A paid order
  // awaiting stock may later be retried with newly imported available stock.
  const available = allowAvailableStock
    ? [...reserved,...inventory.filter(item=>item.status==='available')]
    : reservedIds.length?reserved:inventory.filter(item=>item.status==='available');
  const assignments:InventoryItem[]=[];
  const used=new Set<string>();
  for (const line of order.items) {
    const matching=available.filter(item=>Number(item.productId)===Number(line.id)&&!used.has(item.id));
    if(matching.length<line.quantity) return {status:'awaiting_stock' as const,assignments:[],deliveredAccounts:[],deliveredFiles:[]};
    for(const item of matching.slice(0,line.quantity)){assignments.push(item);used.add(item.id);}
  }
  if(assignments.length!==totalQuantity) return {status:'awaiting_stock' as const,assignments:[],deliveredAccounts:[],deliveredFiles:[]};
  const productMap=new Map((await listRecords<Product>(TABLES.catalogue)).map(p=>[Number(p.id),p]));
  const deliveredAccounts=assignments.filter(item=>!item.filePath).map(item=>({
    productId:Number(item.productId),
    productName:productMap.get(Number(item.productId))?.name||'Digital product',
    account:String(item.account||''),
    password:String(item.password||''),
    notes:String(item.notes||''),
  }));
  const deliveredFiles=assignments.filter(item=>Boolean(item.filePath)).map(item=>({
    itemId:item.id,productId:Number(item.productId),
    productName:productMap.get(Number(item.productId))?.name||'Digital product',
    fileName:String(item.fileName||item.account||'download'),
    storagePath:String(item.filePath),
  }));
  return {status:'delivered' as const,assignments,deliveredAccounts,deliveredFiles};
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
    const refundMatch=path.match(/\/api\/admin\/orders\/([^/?]+)\/refund-(approve|reject)/);
    if(refundMatch){
      const [,rawRefundReference,refundAction]=refundMatch;
      const refundReference=decodeURIComponent(rawRefundReference);
      const refundOrder=await getRecord<StoredRecord & {refundRequest?:Record<string,any>}>(TABLES.orders,refundReference);
      if(!refundOrder){response.status(404).json({error:'Order not found.'});return;}
      const currentRequest=refundOrder.refundRequest;
      if(!currentRequest){response.status(404).json({error:'No refund request exists for this order.'});return;}
      if(currentRequest.status!=='submitted'){response.status(409).json({error:'This refund request has already been reviewed.',refundRequest:currentRequest});return;}
      const now=new Date().toISOString();
      const nextRequest={...currentRequest,status:refundAction==='approve'?'approved_pending_payout':'rejected',reviewedAt:now,reviewedBy:admin.email};
      // Serialize competing approve/reject requests against the same refund state.
      const reviewDb=getTablesDB();
      const reviewTx=await reviewDb.createTransaction({ttl:60});
      try{
        await updateRecord(TABLES.orders,refundReference,{refundRequest:nextRequest,updatedAt:now},reviewTx.$id,{refundRequest:currentRequest});
        await reviewDb.updateTransaction({transactionId:reviewTx.$id,commit:true});
      }catch(error){
        try{await reviewDb.updateTransaction({transactionId:reviewTx.$id,rollback:true});}catch{/* transaction may already be closed */}
        const latest=await getRecord<StoredRecord & {refundRequest?:Record<string,any>}>(TABLES.orders,refundReference);
        if(latest?.refundRequest?.status!=='submitted'){
          response.status(409).json({error:'This refund request has already been reviewed.',refundRequest:latest?.refundRequest||null});return;
        }
        throw error;
      }
      let reviewEmailStatus='not_configured';
      const reviewEmail=await getUserEmailById(String(currentRequest.customerId||refundOrder.userId||''))||'';
      const reviewKey=process.env.RESEND_API_KEY?.trim(),reviewFrom=process.env.RESEND_FROM_EMAIL?.trim();
      if(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(reviewEmail)&&reviewKey&&reviewFrom){
        const esc=(v:string)=>v.replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]||ch));
        const approved=refundAction==='approve';
        const subject=approved?'Your LogifyX refund request was approved':'Update on your LogifyX refund request';
        const message=approved?'Your refund request has been approved. The wallet credit has not yet been made; we will notify you again after it is successfully credited.':'Your refund request was reviewed and could not be approved.';
        try{
          const sent=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+reviewKey,'Content-Type':'application/json'},body:JSON.stringify({from:reviewFrom,to:[reviewEmail],subject,html:`<div style="font-family:Arial,sans-serif;max-width:600px;margin:auto;color:#172940;line-height:1.6"><div style="text-align:center;margin:20px 0"><img src="https://www.logifyx.xyz/logifyx-logo.svg" alt="LogifyX" width="220"></div><h2>${esc(subject)}</h2><p>${esc(message)}</p><p><b>Order:</b> ${esc(refundReference)}</p><p><a href="https://www.logifyx.xyz/">Visit LogifyX</a></p></div>`}),signal:AbortSignal.timeout(12000)});
          reviewEmailStatus=sent.ok?'accepted':'failed';
        }catch{reviewEmailStatus='failed';}
      }
      // Persist email metadata without overwriting a payout that may have
      // completed while the email request was in flight. Merge into the latest
      // refund state and commit against that exact state transactionally.
      let responseRefundRequest: Record<string, any> = nextRequest;
      try{
        const latestOrder=await getRecord<StoredRecord & {refundRequest?:Record<string,any>}>(TABLES.orders,refundReference);
        const latestRequest=latestOrder?.refundRequest;
        if(latestRequest){
          responseRefundRequest={...latestRequest,reviewEmailStatus,reviewEmailUpdatedAt:new Date().toISOString()};
          const emailMetaDb=getTablesDB();
          const emailMetaTx=await emailMetaDb.createTransaction({ttl:60});
          try{
            await updateRecord(TABLES.orders,refundReference,{refundRequest:responseRefundRequest,updatedAt:new Date().toISOString()},emailMetaTx.$id,{refundRequest:latestRequest});
            await emailMetaDb.updateTransaction({transactionId:emailMetaTx.$id,commit:true});
          }catch(error){
            try{await emailMetaDb.updateTransaction({transactionId:emailMetaTx.$id,rollback:true});}catch{}
            throw error;
          }
        }
      }catch{
        const latestOrder=await getRecord<StoredRecord & {refundRequest?:Record<string,any>}>(TABLES.orders,refundReference).catch(()=>null);
        responseRefundRequest=latestOrder?.refundRequest||nextRequest;
      }
      response.status(200).json({reviewed:true,refundRequest:responseRefundRequest,refundCredited:responseRefundRequest.status==='processed',reviewEmailStatus,message:refundAction==='approve'?'Refund request approved for payout review. No wallet credit has been made.':'Refund request rejected.'});
      return;
    }
    const payoutMatch=path.match(/\/api\/admin\/orders\/([^/?]+)\/refund-payout/);
    if(payoutMatch){
      const orderId=decodeURIComponent(payoutMatch[1]);
      const order=await getRecord<StoredRecord & {refundRequest?:Record<string,any>;userId?:string;email?:string;amount?:number;bonusUsedKobo?:number;cashPaidKobo?:number;paymentStatus?:string;paymentMethod?:string;items?:Array<{name?:string}>}>(TABLES.orders,orderId);
      if(!order){response.status(404).json({error:'Order not found.'});return;}
      const refund=order.refundRequest;
      if(!refund || refund.status!=='approved_pending_payout'){response.status(409).json({error:'Only an approved refund request can be paid.'});return;}
      if(refund.status==='processed'){response.status(409).json({error:'This refund has already been credited.'});return;}
      const userId=String(order.userId||refund.customerId||'');
      const amountKobo=Number(order.amount);
      if(!/^[A-Za-z0-9][A-Za-z0-9._-]{0,35}$/.test(userId) || !Number.isSafeInteger(amountKobo) || amountKobo<=0){
        response.status(409).json({error:'The order is missing a valid customer wallet or refundable amount.'});return;
      }
      if(!['paid','approved_manually'].includes(String(order.paymentStatus||''))){
        response.status(409).json({error:'Payment for this order has not been confirmed. No refund was credited.'});return;
      }
      const wallet=await getRecord<StoredRecord & {balanceKobo:number}>(TABLES.wallets,userId);
      if(!wallet){response.status(409).json({error:'Customer wallet was not found. No refund was credited.'});return;}
      const now=new Date().toISOString();
      const db=getTablesDB();
      const tx=await db.createTransaction({ttl:60});
      const bonusReturnedKobo=Math.min(amountKobo,Math.max(0,Number(order.bonusUsedKobo)||0));
      const cashReturnedKobo=amountKobo-bonusReturnedKobo;
      const ledgerId=('mrf_'+orderId).slice(0,36);
      const nextRefund={...refund,status:'processed',processedAt:now,processedBy:admin.email,amountKobo,cashReturnedKobo,bonusReturnedKobo,destination:'LogifyX wallet',emailStatus:'pending'};
      try{
        if(cashReturnedKobo>0){
          await db.createRow({databaseId:'logifyx',tableId:TABLES.ledger,rowId:ledgerId,data:{
            userId,status:'successful',amount:cashReturnedKobo,createdAt:now,
            payload:JSON.stringify({id:ledgerId,userId,type:'marketplace_refund',amountKobo:cashReturnedKobo,reference:orderId,orderId,description:'Cash portion of marketplace order refund',status:'successful',createdAt:now,refundNotification:{title:'Your refund has been added',orderId,product:(order.items||[]).map(x=>String(x.name||'')).join(', '),amountKobo, cashReturnedKobo, bonusReturnedKobo,reason:String(refund.reason||'Approved refund'),destination:'LogifyX wallet',createdAt:now}})
          },transactionId:tx.$id});
          await db.incrementRowColumn({databaseId:'logifyx',tableId:TABLES.wallets,rowId:userId,column:'balanceKobo',value:cashReturnedKobo,transactionId:tx.$id});
        }
        if(bonusReturnedKobo>0){
          const bonusRefundId=('prf_'+orderId).slice(0,36);
          await db.createRow({databaseId:'logifyx',tableId:TABLES.ledger,rowId:bonusRefundId,data:{
            userId,status:'successful',amount:bonusReturnedKobo,createdAt:now,
            payload:JSON.stringify({id:bonusRefundId,userId,type:'promo_bonus_refund',amountKobo:bonusReturnedKobo,reference:orderId,orderId,description:'Promotional bonus returned after marketplace refund',status:'successful',createdAt:now,withdrawable:false})
          },transactionId:tx.$id});
          await db.incrementRowColumn({databaseId:'logifyx',tableId:TABLES.wallets,rowId:userId,column:'bonusBalanceKobo',value:bonusReturnedKobo,transactionId:tx.$id});
        }
        await updateRecord(TABLES.orders,orderId,{refundRequest:nextRefund,updatedAt:now},tx.$id,{refundRequest:refund});
        await db.updateTransaction({transactionId:tx.$id,commit:true});
      }catch(error){
        try{await db.updateTransaction({transactionId:tx.$id,rollback:true});}catch{}
        const latest=await getRecord<StoredRecord & {refundRequest?:Record<string,any>}>(TABLES.orders,orderId);
        if(latest?.refundRequest?.status==='processed'){response.status(409).json({error:'This refund has already been processed.'});return;}
        throw error;
      }
      let emailStatus='not_configured';
      const customerEmail=await getUserEmailById(userId)||'';
      const apiKey=process.env.RESEND_API_KEY?.trim(),from=process.env.RESEND_FROM_EMAIL?.trim();
      if(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail)&&apiKey&&from){
        const esc=(v:string)=>v.replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]||ch));
        const amount=(amountKobo/100).toLocaleString('en-NG',{style:'currency',currency:'NGN'});
        const product=(order.items||[]).map(x=>String(x.name||'')).join(', ')||'LogifyX order';
        const balance=await getRecord<StoredRecord & {balanceKobo:number}>(TABLES.wallets,userId);
        try{
          const sent=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+apiKey,'Content-Type':'application/json'},body:JSON.stringify({from,to:[customerEmail],subject:'Your LogifyX refund has been credited',html:`<div style="font-family:Arial,sans-serif;max-width:600px;margin:auto;color:#172940;line-height:1.6"><div style="text-align:center;margin:20px 0"><img src="https://www.logifyx.xyz/logifyx-logo.svg" alt="LogifyX" width="220"></div><h2>Your refund has been credited</h2><p>Your approved refund is now in your LogifyX wallet.</p><p><b>Order:</b> ${esc(orderId)}<br><b>Product:</b> ${esc(product)}<br><b>Amount:</b> ${esc(amount)}<br><b>Wallet balance:</b> ${esc(((Number(balance?.balanceKobo)||0)/100).toLocaleString('en-NG',{style:'currency',currency:'NGN'}))}</p><p><b>Destination:</b> LogifyX wallet</p><p><a href="https://www.logifyx.xyz/">Visit LogifyX</a></p></div>`}),signal:AbortSignal.timeout(12000)});
          emailStatus=sent.ok?'accepted':'failed';
        }catch{emailStatus='failed';}
      }
      // Update only notification metadata on the latest refund state. Never
      // write the pre-email order snapshot after the wallet-credit transaction:
      // another admin action may have updated unrelated order fields meanwhile.
      let finalRefund:Record<string,any>={...nextRefund,emailStatus,emailUpdatedAt:new Date().toISOString()};
      try{
        const latestOrder=await getRecord<StoredRecord & {refundRequest?:Record<string,any>}>(TABLES.orders,orderId);
        const latestRequest=latestOrder?.refundRequest;
        if(latestRequest?.status==='processed'){
          finalRefund={...latestRequest,emailStatus,emailUpdatedAt:new Date().toISOString()};
          const metadataDb=getTablesDB();
          const metadataTx=await metadataDb.createTransaction({ttl:60});
          try{
            await updateRecord(TABLES.orders,orderId,{refundRequest:finalRefund,updatedAt:new Date().toISOString()},metadataTx.$id,{refundRequest:latestRequest});
            await metadataDb.updateTransaction({transactionId:metadataTx.$id,commit:true});
          }catch(error){
            try{await metadataDb.updateTransaction({transactionId:metadataTx.$id,rollback:true});}catch{/* transaction may already be closed */}
            throw error;
          }
        }
      }catch{
        const latestOrder=await getRecord<StoredRecord & {refundRequest?:Record<string,any>}>(TABLES.orders,orderId).catch(()=>null);
        finalRefund=latestOrder?.refundRequest||finalRefund;
      }
      response.status(200).json({processed:true,amountKobo,destination:'LogifyX wallet',refundRequest:finalRefund,emailStatus});
      return;
    }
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
        const reserved=await listRecords<InventoryItem>(TABLES.inventory);
        for(const stock of reserved.filter(item=>item.status==='reserved'&&item.orderId===reference)){
          await updateRecord(TABLES.inventory,stock.id,{status:'available',orderId:'',reservationExpiresAt:'',reservedAt:''},tx.$id,{status:'reserved',orderId:reference});
        }
        await updateRecord(TABLES.orders,reference,{status:'payment_rejected',paymentStatus:'rejected',rejectedAt:new Date().toISOString()},tx.$id,{status:order.status,paymentStatus:order.paymentStatus});
        await getTablesDB().updateTransaction({transactionId:tx.$id,commit:true});
      }catch(error){try{await getTablesDB().updateTransaction({transactionId:tx.$id,rollback:true});}catch{/* transaction may already be closed */}throw error;}
      response.status(200).json({rejected:true,stockReleased:true});return;
    }
    if(order.status==='paid'){
      if(order.paymentStatus!=='approved_manually'||order.fulfillmentStatus!=='awaiting_stock'){
        response.status(200).json({approved:true,alreadyApproved:true,fulfillmentStatus:order.fulfillmentStatus});return;
      }
      const retryPlan=await buildFulfilment(order,true);
      if(retryPlan.status!=='delivered'){
        response.status(409).json({error:'This order is paid but there is still not enough available stock to complete delivery.',fulfillmentStatus:'awaiting_stock'});return;
      }
      const retryNow=new Date().toISOString();
      const retryTx=await getTablesDB().createTransaction();
      try{
        for(const stock of retryPlan.assignments){
          await updateRecord(TABLES.inventory,stock.id,{
            status:'sold',orderId:reference,customerEmail:order.email,
            assignedToUserId:order.userId||'',soldAt:retryNow,
          },retryTx.$id,{status:stock.status,orderId:stock.status==='reserved'?reference:stock.orderId});
        }
        await updateRecord(TABLES.orders,reference,{
          fulfillmentStatus:'delivered',
          deliveredAccounts:retryPlan.deliveredAccounts,
          deliveredFiles:retryPlan.deliveredFiles,
          deliveredAt:retryNow,
          fulfillmentRetriedAt:retryNow,
          fulfillmentRetriedBy:admin.email,
        },retryTx.$id,{status:'paid',paymentStatus:'approved_manually',fulfillmentStatus:'awaiting_stock'});
        await getTablesDB().updateTransaction({transactionId:retryTx.$id,commit:true});
      }catch(error){
        try{await getTablesDB().updateTransaction({transactionId:retryTx.$id,rollback:true});}catch{/* transaction may already be closed */}
        throw error;
      }
      response.status(200).json({approved:true,alreadyApproved:true,fulfillmentStatus:'delivered',fulfillmentRetried:true});return;
    }
    if(order.paymentStatus!=='awaiting_verification'||!order.transferReference){response.status(409).json({error:'Customer has not submitted a transfer reference.'});return;}
    const plan=await buildFulfilment(order);
    const now=new Date().toISOString();
    const tx=await getTablesDB().createTransaction();
    try{
      for(const stock of plan.assignments){
        await updateRecord(TABLES.inventory,stock.id,{
          status:'sold',orderId:reference,customerEmail:order.email,
          assignedToUserId:order.userId||'',soldAt:now,
        },tx.$id,{status:stock.status,orderId:stock.status==='reserved'?reference:stock.orderId});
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
