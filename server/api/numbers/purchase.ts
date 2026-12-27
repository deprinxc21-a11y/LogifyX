import { getRecord, TABLES } from '../_lib/appwrite.js';
import { getAuthenticatedUser } from '../_lib/appwrite.js';
import { checkXclusiveSupplierFunds } from '../_lib/supplier-alerts.js';
import { reserveProviderOrder, markProviderPending, markProviderFailed, releaseProviderReservation, captureProviderReservation, encryptLogsDelivery } from '../_lib/provider-wallet.js';
type ApiResponse = { status:(code:number)=>ApiResponse; setHeader?:(name:string,value:string)=>void; json:(body:unknown)=>void };
const BASE='https://api.xclusiveplugs.com/api/v1';
export default async function handler(request:Request,response:ApiResponse){
 response.setHeader?.('Cache-Control','private, no-store, max-age=0');
 if(request.method!=='POST'){response.status(405).json({error:'Method not allowed.'});return;}
 let user:any;try{user=await getAuthenticatedUser(request);}catch{response.status(401).json({error:'Please sign in before buying a number.'});return;}
 const body:any=await request.json().catch(()=>null);
 const countryId=String(body?.countryId??'');const serviceId=String(body?.serviceId??'');const key=String(body?.idempotencyKey??'');const clientPrice=Number(body?.customerPrice);
 if(Number(body?.serverId)===2||String(body?.serverId??body?.server??'')==='logifyx:2'){
  response.status(503).json({code:'SERVER_2_DISABLED',error:'LogifyX Server 2 is not yet available for purchases. Please select Server 1.'});return;
 }
 if(false){
  if(!/^\\d+$/.test(countryId)||!serviceId||serviceId.length>80||!/^[A-Za-z0-9_-]{16,32}$/.test(key)){response.status(400).json({error:'Select a valid country and service, then try again.'});return;}
  const countryNames:Record<string,string>={'345':'United Kingdom','346':'Hong Kong','348':'Canada','350':'United States','352':'United States','353':'United States'};
  const countryName=countryNames[countryId];if(!countryName){response.status(400).json({error:'This country is not supported on the selected number server.'});return;}
  const priceRules:Record<string,Record<string,number>>={
   'United States':{'*':1215,'Whatsapp':1890,'WhatsApp':1890,'WhatsApp PREMIUM':4050,'Whatsapp Premium 2':4050,'WhatsApp STRONG':7155,'Telegram':2700,'Signal':1350,'Signal 2':1350,'Alibaba':1620,'AliExpress':1620},
   'Canada':{'Whatsapp':1890,'WhatsApp':1890},
   'Hong Kong':{'Reddit':1620,'Telegram':4725,'Whatsapp':13230,'WhatsApp':13230},
   'United Kingdom':{'Telegram':3240,'TikTok':1620,'Whatsapp':5265,'WhatsApp':5265}
  };
  const apiKey=process.env.SUREPLUGLOGS_API_KEY?.trim();if(!apiKey){response.status(503).json({error:'Number purchasing is not configured.'});return;}
  const root='https://surepluglogs.com/api/v1';const params=new URLSearchParams({api_key:apiKey});
  try{
   const svcUrl=new URL(root+'/services');for(const [k,v] of params)svcUrl.searchParams.set(k,v);svcUrl.searchParams.set('country',countryId);
   const svcRes=await fetch(svcUrl,{cache:'no-store',signal:AbortSignal.timeout(12000)});const svcRaw=await svcRes.text();let svcPayload:any;try{svcPayload=JSON.parse(svcRaw)}catch{svcPayload=null}
   if(!svcRes.ok||!svcPayload||typeof svcPayload!=='object'){response.status(502).json({error:'Could not verify the selected number service. Please try again.'});return;}
   const services=svcPayload.data&&typeof svcPayload.data==='object'?svcPayload.data:svcPayload;
   const serviceName=String(services[serviceId]||'');if(!serviceName){response.status(409).json({error:'This service is no longer listed. Refresh the service list.'});return;}
   const rules=priceRules[countryName];const exact=rules?.[serviceName]??rules?.[serviceName.trim()]??rules?.['*'];
   if(!Number.isFinite(exact)||Number(exact)<=0){response.status(409).json({error:'Pricing is not configured for this service yet.'});return;}
   const customerPrice=Number(exact);if(!Number.isFinite(clientPrice)||clientPrice!==customerPrice){response.status(409).json({reason:'PRICE_CHANGED',price:customerPrice,currency:'NGN',message:'Price updated. Review the new price and tap Buy Now to continue.'});return;}
   const amountKobo=Math.round(customerPrice*100);
   await reserveProviderOrder({id:key,userId:user.$id,kind:'sms',amountKobo,details:{provider:'surepluglogs',countryId,serviceId,serverId:2,serviceName,countryName,customerEmail:String(user.email||''),priceNaira:customerPrice,providerPriceNaira:Math.ceil(customerPrice/1.35),marginPercent:35}});
   const claimed=await markProviderPending(key);if(!claimed){response.status(202).json({orderId:key,status:'pending_reconciliation',message:'This number order is already processing. Check your number history; do not submit it again.'});return;}
   const buyUrl=new URL(root+'/get-number');for(const [k,v] of params)buyUrl.searchParams.set(k,v);buyUrl.searchParams.set('service',serviceId);buyUrl.searchParams.set('country',countryId);
   let upstream:Response;try{upstream=await fetch(buyUrl,{cache:'no-store',signal:AbortSignal.timeout(25000)});}catch{response.status(202).json({orderId:key,status:'pending_reconciliation',message:'The supplier outcome is being confirmed. Your wallet amount remains reserved; do not retry.'});return;}
   const raw=await upstream.text();let result:any;try{result=JSON.parse(raw)}catch{result=null}
   const token=String(typeof result==='string'?result:result?.status||result?.error||'').toUpperCase();
   if(!upstream.ok||!result||token!=='SUCCESS'){
    if(['NO_NUMBERS','NO_BALANCE','BAD_KEY','NO_ACTIVATION'].includes(token)){
     await markProviderFailed(key,'Supplier rejected the number purchase: '+token);await releaseProviderReservation(key,'Supplier confirmed the number purchase was not placed.');
     response.status(token==='NO_NUMBERS'?409:503).json({error:token==='NO_NUMBERS'?'No numbers are available for this service right now.':'This number service is temporarily unavailable. Your wallet reservation has been returned.'});return;
    }
    response.status(202).json({orderId:key,status:'pending_reconciliation',message:'The supplier has not confirmed the final outcome. Your wallet amount remains reserved; do not retry.'});return;
   }
   const activationId=String(result.activation_id||result.id||'');const phone=String(result.number||'');if(!activationId||!phone){response.status(202).json({orderId:key,status:'pending_reconciliation',message:'The supplier accepted the request but its number details need verification. Your wallet amount remains reserved.'});return;}
   const code=result.code==null?'':String(result.code);const ciphertext=encryptLogsDelivery({number:phone,code:code||null,providerOrderId:activationId});
   const {getRecord,getTablesDB,TABLES}=await import('../_lib/appwrite.js');const current=await getRecord(TABLES.providerOrders,key);const now=new Date().toISOString();
   if(current){const next={...current,providerOrderId:activationId,deliveryCiphertext:ciphertext,details:{...(current.details||{}),providerStatus:'success',activationId,providerPriceNaira:Number(result.price_provider_ngn)||Math.ceil(customerPrice/1.35),priceNaira:Number(result.price_customer_ngn)||customerPrice},updatedAt:now};await getTablesDB().updateRow({databaseId:'logifyx',tableId:TABLES.providerOrders,rowId:key,data:{userId:user.$id,kind:'sms',status:'provider_pending',amountKobo,providerOrderId:activationId,payload:JSON.stringify(next),createdAt:String(current.createdAt||now),updatedAt:now}});}
   await captureProviderReservation(key,activationId);
   response.status(201).json({order:{id:key,providerOrderId:activationId,status:code?'completed':'waiting_for_code',number:phone,code:code||null,country:countryName,service:serviceName,priceNaira:customerPrice,currency:'NGN',timeLeft:0}});
  }catch(error:any){
   const detail=error||{};if(detail.code==='LOW_BALANCE'||/insufficient wallet/i.test(String(detail.message||''))){response.status(402).json({code:'LOW_BALANCE',reason:'LOW_BALANCE',error:'Insufficient wallet balance.'});return;}
   console.error('[LogifyX Server 2 number purchase]',{name:error instanceof Error?error.name:'UnknownError'});
   response.status(500).json({error:'Could not prepare this number purchase safely. Please try again.'});
  }
  return;
 }
 if(!/^\d+$/.test(countryId)||!serviceId||serviceId.length>40||!/^[A-Za-z0-9_-]{16,32}$/.test(key)){response.status(400).json({error:'Select a valid country and service, then try again.'});return;}
 const marginRecord=await getRecord<any>(TABLES.providerOrders,'pc_margin_numbers').catch(()=>null);const marginPercent=marginRecord?.scope==='numbers_margin'?Number(marginRecord.marginPercent):35;if(!Number.isFinite(marginPercent)||marginPercent<0||marginPercent>99.99){response.status(503).json({error:'Number pricing is not configured yet. Please try again later.'});return;}
 const apiKey=process.env.XCLUSIVEPLUGS_API_KEY?.trim();if(!apiKey){response.status(503).json({error:'Number purchasing is not configured.'});return;}
 const headers={Accept:'application/json',Authorization:`Bearer ${apiKey}`};
 let dispatched=false;
 try{
  const quoteResponse=await fetch(BASE+'/numbers/quote?server_id=1&country_id='+encodeURIComponent(countryId)+'&service_id='+encodeURIComponent(serviceId),{headers,cache:'no-store',signal:AbortSignal.timeout(15000)});
  const quotePayload:any=await quoteResponse.json().catch(()=>null);
  if(quoteResponse.status===409||quotePayload?.code==='NUMBER_OUT_OF_STOCK'){response.status(409).json({error:'This number is no longer available. Please check availability again.'});return;}
  if(!quoteResponse.ok||!quotePayload||quotePayload.success===false){response.status(502).json({error:'Could not confirm the live number price. Please try again shortly.'});return;}
  const quote=quotePayload.data??quotePayload;
  const price=Number(quote.price);
  if(!Number.isFinite(price)||price<=0||String(quote.currency||'NGN').toUpperCase()!=='NGN'){response.status(502).json({error:'The provider returned an invalid Naira price.'});return;}
  const customerPrice=Math.ceil(price*(1+marginPercent/100));
  if(!Number.isFinite(clientPrice)||clientPrice!==customerPrice){response.status(409).json({reason:'PRICE_CHANGED',price:customerPrice,currency:'NGN',message:'Price updated. Review the new price and tap Buy Now to continue.'});return;}
  const amountKobo=Math.round(customerPrice*100);
  const supplierFunds=await checkXclusiveSupplierFunds(Math.round(price*100),{product:String(quote.service_name||serviceId),orderReference:key});
  if(!supplierFunds.sufficient){response.status(503).json({code:'SUPPLIER_INSUFFICIENT_FUNDS',reason:'SUPPLIER_INSUFFICIENT_FUNDS',message:'The supplier wallet cannot cover this order. Your LogifyX wallet was not charged.'});return;}
  await reserveProviderOrder({id:key,userId:user.$id,kind:'sms',amountKobo,details:{provider:'xclusiveplugs',countryId,serviceId,serverId:1,serviceName:String(quote.service_name||''),countryName:String(quote.country_name||''),priceNaira:customerPrice,providerPriceNaira:price,marginPercent}});
  const claimed=await markProviderPending(key);
  if(!claimed){response.status(202).json({orderId:key,status:'pending_reconciliation',message:'This number order is already processing. Check your number history; do not submit it again.'});return;}
  dispatched=true;
  let upstream:Response;
  try{upstream=await fetch(BASE+'/numbers/orders',{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({country_id:Number(countryId),service_id:/^\d+$/.test(serviceId)?Number(serviceId):serviceId,expected_price:price.toFixed(2),idempotency_key:key}),cache:'no-store',signal:AbortSignal.timeout(25000)});}
  catch{
   const check=await fetch(BASE+'/numbers/purchases/'+encodeURIComponent(key),{headers,cache:'no-store',signal:AbortSignal.timeout(12000)}).catch(()=>null);
   const outcome:any=check?await check.json().catch(()=>null):null;
   if(outcome?.order_outcome==='not_placed'){await markProviderFailed(key,'Supplier confirmed the number order was not placed.');await releaseProviderReservation(key,'Supplier confirmed the number order was not placed.');response.status(502).json({error:'The supplier did not place this order. Your wallet reservation has been returned.'});return;}
   response.status(202).json({orderId:key,status:'pending_reconciliation',message:'The supplier is confirming this number order. Your wallet amount is safely reserved. Do not retry this purchase.'});return;
  }
  const payload:any=await upstream.json().catch(()=>null);
  if(!upstream.ok||!payload||payload.success===false){
   const code=String(payload?.code||'').toUpperCase();
   const supplierMessage=String(payload?.message||'');
   if(['LOW_BALANCE','INSUFFICIENT_BALANCE','WALLET_LOW'].includes(code)||/insufficient|low.?balance|not enough balance/i.test(supplierMessage)){
    await markProviderFailed(key,'Supplier reported insufficient provider balance.');
    await releaseProviderReservation(key,'Supplier reported insufficient provider balance; customer reservation returned.');
    response.status(503).json({reason:'LOW_BALANCE',message:'This service is temporarily unavailable. Please try another server or try again later.'});return;
   }
   if(upstream.status===409&&code==='NUMBER_OUT_OF_STOCK'){await markProviderFailed(key,'Supplier confirmed no number was available at checkout.');await releaseProviderReservation(key,'Supplier confirmed no number was available at checkout.');response.status(409).json({error:'This number just sold out. Your wallet reservation has been returned. Please check availability again.'});return;}
   response.status(202).json({orderId:key,status:'pending_reconciliation',message:'The supplier did not confirm the final outcome. Your wallet amount is reserved safely; do not retry.'});return;
  }
  const order=payload.data??payload;
  const orderId=String(order.order_id||'');
  const phone=String(order.number||'');
  if(!orderId||!phone){response.status(202).json({orderId:key,status:'pending_reconciliation',message:'The supplier accepted the request but its number details need verification. Your wallet amount remains reserved.'});return;}
  const ciphertext=encryptLogsDelivery({number:phone,code:null,providerOrderId:orderId});
  const {getRecord,getTablesDB,TABLES}=await import('../_lib/appwrite.js');
  const current=await getRecord(TABLES.providerOrders,key);
  if(current){const next={...current,providerOrderId:orderId,deliveryCiphertext:ciphertext,details:{...(current.details||{}),providerStatus:String(order.status||'waiting_for_code')},updatedAt:new Date().toISOString()};await getTablesDB().updateRow({databaseId:'logifyx',tableId:TABLES.providerOrders,rowId:key,data:{userId:user.$id,kind:'sms',status:'provider_pending',amountKobo,providerOrderId:orderId,payload:JSON.stringify(next),createdAt:String(current.createdAt||new Date().toISOString()),updatedAt:next.updatedAt}});}
  response.status(201).json({order:{id:key,providerOrderId:orderId,status:String(order.status||'waiting_for_code'),number:phone,country:String(order.country_name||quote.country_name||''),service:String(order.service_name||quote.service_name||''),priceNaira:customerPrice,currency:'NGN',timeLeft:Number(order.time_left)||0}});
 }catch(error){
  console.error('[LogifyX number purchase]', error);
  const detail:any=error||{};
  if(!dispatched && (detail.code==='LOW_BALANCE' || /insufficient wallet/i.test(String(detail.message||'')))){response.status(402).json({code:'LOW_BALANCE',reason:'LOW_BALANCE',error:'Insufficient wallet balance.',balanceKobo:Number(detail.balanceKobo)||0,requiredKobo:Number(detail.requiredKobo)||0,balanceNaira:(Number(detail.balanceKobo)||0)/100,requiredNaira:(Number(detail.requiredKobo)||0)/100});return;}
  response.status(dispatched?202:500).json({code:dispatched?'PENDING_RECONCILIATION':'NUMBER_PURCHASE_FAILED',error:dispatched?'The supplier outcome is being reconciled. Do not retry this number order.':(detail.message||'Could not prepare number checkout.')});
 }
}
