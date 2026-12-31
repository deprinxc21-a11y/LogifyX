import { getRecord, getAuthenticatedUser, TABLES } from '../_lib/appwrite.js';
import { checkXclusiveSupplierFunds } from '../_lib/supplier-alerts.js';
import { reserveProviderOrder, markProviderPending, markProviderFailed, releaseProviderReservation, captureProviderReservation, encryptLogsDelivery, saveSmsPendingState } from '../_lib/provider-wallet.js';

type ApiResponse = { status:(code:number)=>ApiResponse; setHeader?:(name:string,value:string)=>void; json:(body:unknown)=>void };
const BASE='https://api.xclusiveplugs.com/api/v1';

export default async function handler(request:Request,response:ApiResponse){
  response.setHeader?.('Cache-Control','private, no-store, max-age=0');
  if(request.method!=='POST'){response.status(405).json({error:'Method not allowed.'});return;}
  let user:any;
  try{user=await getAuthenticatedUser(request);}catch{response.status(401).json({error:'Please sign in before buying a number.'});return;}
  const body:any=await request.json().catch(()=>null);
  const countryId=String(body?.countryId??'').trim();
  const serviceId=String(body?.serviceId??'').trim();
  const key=String(body?.idempotencyKey??'').trim();
  const serverId=Number(body?.serverId)===2?2:1;
  // Deliberately fail closed: never send Server 2 through the Server 1
  // XclusivePlugs adapter. The SurePlugLogs purchase contract is not verified.
  // This hard-off guard cannot be enabled by changing a runtime environment flag.
  const SERVER_2_PURCHASE_ENABLED = false;
  if (serverId === 2 && !SERVER_2_PURCHASE_ENABLED) {
    response.status(503).json({ code:'SERVER_2_PURCHASE_DISABLED', error:'Server 2 purchases are temporarily unavailable while the supplier integration is being verified. Your wallet has not been charged.' });
    return;
  }
  const clientPrice=Number(body?.customerPrice);
  if(!/^\d+$/.test(countryId)||!serviceId||serviceId.length>40||!/^[A-Za-z0-9_-]{16,32}$/.test(key)){
    response.status(400).json({error:'Select a valid country and service, then try again.'});return;
  }
  const marginRecord=await getRecord<any>(TABLES.providerOrders,'pc_margin_numbers').catch(()=>null);
  const marginPercent=marginRecord?.scope==='numbers_margin'?Number(marginRecord.marginPercent):35;
  if(!Number.isFinite(marginPercent)||marginPercent<0||marginPercent>99.99){
    response.status(503).json({error:'Number pricing is not configured yet. Please try again later.'});return;
  }
  const apiKey=process.env.XCLUSIVEPLUGS_API_KEY?.trim();
  if(!apiKey){response.status(503).json({error:'Number purchasing is not configured.'});return;}
  const headers={Accept:'application/json',Authorization:`Bearer ${apiKey}`};
  let dispatched=false;
  const releaseNotPlaced=async(reason:string)=>{
    await markProviderFailed(key,reason);
    await releaseProviderReservation(key,reason+' Customer wallet reservation returned.');
  };
  try{
    const quoteResponse=await fetch(BASE+'/numbers/quote?'+(serverId===2?'server_id=2&':'')+'country_id='+encodeURIComponent(countryId)+'&service_id='+encodeURIComponent(serviceId),{
      headers,cache:'no-store',signal:AbortSignal.timeout(15000)
    });
    const quotePayload:any=await quoteResponse.json().catch(()=>null);
    const quoteCode=String(quotePayload?.code||'').toUpperCase();
    if(quoteResponse.status===409||quoteCode==='NUMBER_OUT_OF_STOCK'){
      response.status(409).json({code:'NUMBER_OUT_OF_STOCK',error:'This number is no longer available. Please check availability again.'});return;
    }
    if(!quoteResponse.ok||!quotePayload||quotePayload.success===false){
      response.status(502).json({error:'Could not confirm the live number price. Please try again shortly.'});return;
    }
    const quote=quotePayload.data??quotePayload;
    const providerPrice=Number(quote.price);
    if(!Number.isFinite(providerPrice)||providerPrice<=0||String(quote.currency||'NGN').toUpperCase()!=='NGN'){
      response.status(502).json({error:'The provider returned an invalid Naira price.'});return;
    }
    const customerPrice=Math.ceil(providerPrice*(1+marginPercent/100));
    if(!Number.isFinite(clientPrice)||clientPrice!==customerPrice){
      response.status(409).json({reason:'PRICE_CHANGED',price:customerPrice,currency:'NGN',message:'Price updated. Review the new price and tap Buy Now to continue.'});return;
    }
    const supplierFunds=await checkXclusiveSupplierFunds(Math.round(providerPrice*100),{
      product:String(quote.service_name||serviceId),orderReference:key
    });
    if(!supplierFunds.sufficient){
      response.status(503).json({code:'SUPPLIER_INSUFFICIENT_FUNDS',reason:'SUPPLIER_INSUFFICIENT_FUNDS',message:'Provider out of funds. Your LogifyX wallet has not been charged.'});return;
    }
    const amountKobo=Math.round(customerPrice*100);
    await reserveProviderOrder({
      id:key,userId:user.$id,kind:'sms',amountKobo,
      details:{
        provider:'xclusiveplugs',supplier:'xclusiveplugs',server:'logifyx:1',serverId:1,countryId,serviceId,
        serviceName:String(quote.service_name||serviceId),
        countryName:String(quote.country_name||''),
        priceNaira:customerPrice,providerPriceNaira:providerPrice,marginPercent
      }
    });
    const claimed=await markProviderPending(key);
    if(!claimed){
      response.status(202).json({orderId:key,status:'pending_reconciliation',message:'This number order is already processing. Check your number history; do not submit it again.'});return;
    }
    dispatched=true;
    let upstream:Response;
    try{
      upstream=await fetch(BASE+'/numbers/orders',{
        method:'POST',
        headers:{...headers,'Content-Type':'application/json'},
        body:JSON.stringify({
          ...(serverId===2?{server_id:2}:{}),
          country_id:Number(countryId),
          service_id:serverId===2?serviceId:(/^\d+$/.test(serviceId)?Number(serviceId):serviceId),
          expected_price:providerPrice.toFixed(2),
          idempotency_key:key
        }),
        cache:'no-store',signal:AbortSignal.timeout(25000)
      });
    }catch{
      const statusCheck=await fetch(BASE+'/numbers/purchases/'+encodeURIComponent(key),{
        headers,cache:'no-store',signal:AbortSignal.timeout(12000)
      }).catch(()=>null);
      const outcome:any=statusCheck?await statusCheck.json().catch(()=>null):null;
      if(outcome?.order_outcome==='not_placed'){
        await releaseNotPlaced('XclusivePlugs confirmed this number order was not placed.');
        response.status(502).json({error:'The supplier did not place this order. Your wallet reservation has been returned.'});return;
      }
      if(outcome?.data?.status==='succeeded'&&outcome?.data?.order_id){
        const recovered=await fetch(BASE+'/numbers/orders/'+encodeURIComponent(String(outcome.data.order_id)),{
          headers,cache:'no-store',signal:AbortSignal.timeout(12000)
        }).catch(()=>null);
        const recoveredPayload:any=recovered?await recovered.json().catch(()=>null):null;
        const order=recoveredPayload?.data??recoveredPayload;
        if(recovered?.ok&&order?.order_id&&order?.number){
          await saveSmsPendingState(key,{
            providerOrderId:String(order.order_id),
            deliveryCiphertext:encryptLogsDelivery({number:String(order.number),code:order.code==null?null:String(order.code),providerOrderId:String(order.order_id)}),
            details:{providerStatus:String(order.status||'waiting_for_code'),charged:Boolean(order.charged),timeLeft:Number(order.time_left)||0}
          });
          if(order.code||order.charged===true){
            await captureProviderReservation(key,String(order.order_id));
          }
          response.status(201).json({order:{
            id:key,providerOrderId:String(order.order_id),status:String(order.status||'waiting_for_code'),
            number:String(order.number),code:order.code==null?null:String(order.code),
            country:String(order.country_name||quote.country_name||''),service:String(order.service_name||quote.service_name||''),
            priceNaira:customerPrice,currency:'NGN',timeLeft:Number(order.time_left)||0
          }});return;
        }
      }
      response.status(202).json({orderId:key,status:'pending_reconciliation',message:'The supplier is confirming this number order. Your wallet amount remains safely reserved. Do not retry this purchase.'});return;
    }
    const payload:any=await upstream.json().catch(()=>null);
    if(!upstream.ok||!payload||payload.success===false){
      const code=String(payload?.code||'').toUpperCase();
      const outcome=String(payload?.order_outcome||'').toLowerCase();
      const supplierMessage=String(payload?.message||'');
      if(outcome==='not_placed'){
        await releaseNotPlaced('XclusivePlugs confirmed the number purchase was not placed ('+(code||'rejected')+').');
        if(code==='INSUFFICIENT_BALANCE'){
          response.status(503).json({code:'SUPPLIER_INSUFFICIENT_FUNDS',reason:'SUPPLIER_INSUFFICIENT_FUNDS',message:'Provider out of funds. Your LogifyX wallet was not charged.'});return;
        }
        if(code==='NUMBER_PRICE_CHANGED'){
          const refreshed=await fetch(BASE+'/numbers/quote?'+(serverId===2?'server_id=2&':'')+'country_id='+encodeURIComponent(countryId)+'&service_id='+encodeURIComponent(serviceId),{headers,cache:'no-store',signal:AbortSignal.timeout(12000)}).catch(()=>null);
          const refreshedPayload:any=refreshed?await refreshed.json().catch(()=>null):null;
          const refreshedPrice=Number((refreshedPayload?.data??refreshedPayload)?.price);
          if(refreshed?.ok&&Number.isFinite(refreshedPrice)&&refreshedPrice>0){
            response.status(409).json({reason:'PRICE_CHANGED',price:Math.ceil(refreshedPrice*(1+marginPercent/100)),currency:'NGN',message:'Price updated. Review the new price and tap Buy Now to continue.'});return;
          }
        }
        response.status(upstream.status===409?409:502).json({code:code||'NUMBER_PURCHASE_REJECTED',error:code==='NUMBER_OUT_OF_STOCK'?'This number just sold out. Your wallet reservation has been returned. Please check availability again.':(supplierMessage||'The supplier did not place this order. Your wallet reservation has been returned.')});return;
      }
      // Unknown outcomes must remain reserved. Never retry a provider order that may exist.
      response.status(202).json({orderId:key,status:'pending_reconciliation',code:code||'NUMBER_PURCHASE_OUTCOME_UNKNOWN',message:'The supplier has not confirmed the final outcome. Your wallet amount remains reserved safely; do not retry.'});return;
    }
    const order=payload.data??payload;
    const orderId=String(order.order_id||'');
    const phone=String(order.number||'');
    if(!orderId||!phone){
      response.status(202).json({orderId:key,status:'pending_reconciliation',message:'The supplier accepted the request but its number details need verification. Your wallet amount remains reserved.'});return;
    }
    const code=order.code==null?'':String(order.code);
    await saveSmsPendingState(key,{
      providerOrderId:orderId,
      deliveryCiphertext:encryptLogsDelivery({number:phone,code:code||null,providerOrderId:orderId}),
      details:{providerStatus:String(order.status||'waiting_for_code'),charged:Boolean(order.charged),timeLeft:Number(order.time_left)||0}
    });
    if(code||order.charged===true){
      await captureProviderReservation(key,orderId);
    }
    response.status(201).json({order:{
      id:key,providerOrderId:orderId,status:String(order.status||'waiting_for_code'),
      number:phone,code:code||null,country:String(order.country_name||quote.country_name||''),
      service:String(order.service_name||quote.service_name||''),priceNaira:customerPrice,currency:'NGN',
      timeLeft:Number(order.time_left)||0
    }});
  }catch(error){
    console.error('[LogifyX number purchase]',{serverId,errorName:error instanceof Error?error.name:'UnknownError',message:(error instanceof Error?error.message:'Unknown failure').slice(0,200)});
    const detail:any=error||{};
    if(!dispatched&&(detail.code==='LOW_BALANCE'||/insufficient wallet/i.test(String(detail.message||'')))){
      response.status(402).json({code:'LOW_BALANCE',reason:'LOW_BALANCE',error:'Insufficient wallet balance.',balanceKobo:Number(detail.balanceKobo)||0,requiredKobo:Number(detail.requiredKobo)||0,balanceNaira:(Number(detail.balanceKobo)||0)/100,requiredNaira:(Number(detail.requiredKobo)||0)/100});return;
    }
    response.status(dispatched?202:500).json({
      code:dispatched?'PENDING_RECONCILIATION':'NUMBER_PURCHASE_FAILED',
      error:dispatched?'The supplier outcome is being reconciled. Do not retry this number order.':(detail.message||'Could not prepare number checkout.')
    });
  }
}
