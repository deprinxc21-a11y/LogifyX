import { requireAdmin, getRecord, listRecords, TABLES } from '../../_lib/appwrite.js';
import { decryptLogsDelivery, encryptLogsDelivery, markProviderFailed, releaseProviderReservation, refundCapturedProviderReservation, captureProviderReservation, saveSmsPendingState } from '../../_lib/provider-wallet.js';

type ApiResponse = { status:(code:number)=>ApiResponse; setHeader?:(name:string,value:string)=>void; json:(body:unknown)=>void };
const BASE='https://api.xclusiveplugs.com/api/v1';
const safe=(o:any)=>({id:o.id,userId:o.userId,amountKobo:Number(o.amountKobo)||0,status:o.status,providerOrderId:o.providerOrderId||null,serviceName:o.details?.serviceName||o.details?.service_name||'Buy Numbers order',country:o.details?.countryName||o.details?.country_name||'',provider:o.details?.provider||'xclusiveplugs',adminCancelRequestedAt:o.details?.adminCancelRequestedAt||null,createdAt:o.createdAt||null,updatedAt:o.updatedAt||null});

export default async function handler(request:Request,response:ApiResponse){
  response.setHeader?.('Cache-Control','private, no-store, max-age=0');
  response.setHeader?.('Pragma','no-cache');
  response.setHeader?.('Vary','Authorization');
  let admin:any;
  try{admin=await requireAdmin(request);}catch{response.status(403).json({error:'Administrator access is required.'});return;}
  if(request.method==='GET'){
    try{
      const rows=await listRecords(TABLES.providerOrders);
      response.status(200).json({orders:rows.filter((o:any)=>o.kind==='sms'&&o.status==='provider_pending').map(safe)});
    }catch{response.status(500).json({error:'Pending Buy Numbers orders could not be loaded.'});}
    return;
  }
  if(request.method!=='POST'){response.status(405).json({error:'Method not allowed.'});return;}
  let id='';
  try{
    const body:any=await request.json().catch(()=>null);id=String(body?.orderId||'');const action=body?.action==='check'?'check':'cancel';
    if(!/^[A-Za-z0-9_-]{12,35}$/.test(id)){response.status(400).json({error:'A valid Buy Numbers order reference is required.'});return;}
    const order:any=await getRecord(TABLES.providerOrders,id);
    if(!order||order.kind!=='sms'){response.status(404).json({error:'Buy Numbers order not found.'});return;}
    if(order.status==='released'){response.status(200).json({status:'cancelled',refunded:true,message:'This order was already cancelled and its reservation released.'});return;}
    if(order.status!=='provider_pending'||!order.providerOrderId){response.status(409).json({error:'Only pending supplier orders can be cancelled.'});return;}
    if(action==='check'&&!order.details?.adminCancelRequestedAt){response.status(409).json({error:'No administrator cancellation request is awaiting confirmation.'});return;}
    if(action==='cancel'&&order.details?.adminCancelRequestedAt){response.status(202).json({status:'cancel_pending',refunded:false,message:'An administrator cancellation request is already awaiting supplier confirmation. Check supplier status before retrying; customer funds remain reserved.'});return;}
    let prior:any={};
    if(order.deliveryCiphertext){try{prior=decryptLogsDelivery(order.deliveryCiphertext) as any;}catch{response.status(409).json({error:'Order delivery could not be safely checked. No refund was issued.'});return;}}
    if(prior?.code&&action==='cancel'){response.status(409).json({error:'An SMS code has already been received. This order cannot be cancelled.'});return;}
    const provider=String(order.details?.provider||'xclusiveplugs').toLowerCase();
    if(provider!=='xclusiveplugs'){response.status(503).json({error:'This supplier is not supported for admin cancellation. No refund was issued.'});return;}
    const key=process.env.XCLUSIVEPLUGS_API_KEY?.trim();
    if(!key){response.status(503).json({error:'Supplier cancellation is temporarily unavailable.'});return;}
    const headers={Accept:'application/json',Authorization:'Bearer '+key};
    if(action==='check'){
      const checkedResponse=await fetch(BASE+'/numbers/orders/'+encodeURIComponent(String(order.providerOrderId))+'/check',{method:'POST',headers,cache:'no-store',signal:AbortSignal.timeout(15000)});
      const checkedRaw=await checkedResponse.text();let checked:any=null;try{checked=JSON.parse(checkedRaw);}catch{}
      if(!checkedResponse.ok||!checked||checked.success===false){response.status(502).json({status:'cancel_pending',refunded:false,error:'Supplier status is still unavailable. Customer funds remain reserved; check again later.'});return;}
      const result=checked.data??checked;const status=String(result.status||'').toLowerCase();const code=result.code==null?'':String(result.code);
      if(code||result.charged===true) await captureProviderReservation(id,order.providerOrderId);
      await saveSmsPendingState(id,{details:{providerStatus:status,refunded:Boolean(result.refunded),charged:Boolean(result.charged),adminCancelRequestedAt:null,adminCancelRequestedBy:null},deliveryCiphertext:encryptLogsDelivery({number:String(result.number||prior.number||''),code:code||null,providerOrderId:order.providerOrderId})});
      if(result.refunded===true){
        const latest:any=await getRecord(TABLES.providerOrders,id);
        if(latest?.status==='captured') await refundCapturedProviderReservation(id,'Supplier confirmed the SMS activation charge was refunded.');
        else if(latest?.status==='provider_pending'){await markProviderFailed(id,'Supplier confirmed SMS order refund without a captured activation.');await releaseProviderReservation(id,'Supplier confirmed the SMS order was refunded without an activation charge.');}
        response.status(200).json({status,refunded:true,message:'Supplier confirmed the refund. The customer wallet has been reconciled.'});return;
      }
      if(!code&&!result.charged&&['cancelled','canceled','expired','refunded'].includes(status)){
        await markProviderFailed(id,'Administrator cancellation confirmed by supplier without an SMS code.');
        await releaseProviderReservation(id,'Administrator cancellation confirmed by supplier; reserved customer funds returned to wallet.');
        response.status(200).json({status:'cancelled',refunded:true,message:'Supplier confirmed cancellation. The full reserved amount has been returned to the customer wallet.'});return;
      }
      response.status(200).json({status:status||'pending',refunded:false,message:code?'An SMS code has been received; cancellation is no longer available.': 'Supplier status was refreshed. The pending cancellation lock has been cleared; funds remain reserved.'});return;
    }
    const upstream=await fetch(BASE+'/numbers/orders/'+encodeURIComponent(String(order.providerOrderId))+'/cancel',{method:'POST',headers,cache:'no-store',signal:AbortSignal.timeout(15000)});
    const raw=await upstream.text();let payload:any=null;try{payload=JSON.parse(raw);}catch{}
    if(!upstream.ok||!payload||payload.success===false){
      const code=String(payload?.code||'').toUpperCase();
      response.status(upstream.status>=400&&upstream.status<500?409:502).json({error:code==='NUMBER_CODE_ALREADY_RECEIVED'?'An SMS code has already been received; cancellation is blocked.':'Supplier did not accept the cancellation request. No refund was issued.',providerCode:code||'INVALID_PROVIDER_RESPONSE'});return;
    }
    const check=await fetch(BASE+'/numbers/orders/'+encodeURIComponent(String(order.providerOrderId))+'/check',{method:'POST',headers,cache:'no-store',signal:AbortSignal.timeout(15000)});
    const checkRaw=await check.text();let checked:any=null;try{checked=JSON.parse(checkRaw);}catch{}
    if(!check.ok||!checked||checked.success===false){
      await saveSmsPendingState(id,{details:{adminCancelRequestedAt:new Date().toISOString(),adminCancelRequestedBy:admin.email||admin.$id}});
      response.status(202).json({status:'cancel_pending',refunded:false,message:'Cancellation request submitted. Supplier confirmation is still pending; customer funds remain reserved.'});return;
    }
    const result=checked.data??checked;const status=String(result.status||'').toLowerCase();const code=result.code==null?'':String(result.code);
    const confirmed=!code&&(['cancelled','canceled','refunded','expired'].includes(status)||result.refunded===true);
    await saveSmsPendingState(id,{details:{providerStatus:status,refunded:Boolean(result.refunded),adminCancelRequestedAt:new Date().toISOString(),adminCancelRequestedBy:admin.email||admin.$id},deliveryCiphertext:encryptLogsDelivery({number:String(result.number||prior.number||''),code:code||null,providerOrderId:order.providerOrderId})});
    if(confirmed){
      await markProviderFailed(id,'Administrator requested cancellation; supplier confirmed cancellation/expiry without an SMS code.');
      await releaseProviderReservation(id,'Administrator cancellation confirmed by supplier; reserved customer funds returned to wallet.');
      response.status(200).json({status:'cancelled',refunded:true,message:'Supplier confirmed cancellation. The full reserved amount has been returned to the customer wallet.'});return;
    }
    response.status(202).json({status:status||'cancel_pending',refunded:false,message:'Supplier has not confirmed cancellation. Customer funds remain reserved; no refund was issued.'});
  }catch(error){
    console.error('[LogifyX admin SMS cancellation]',{orderId:id,error:error instanceof Error?error.message.slice(0,180):'unknown'});
    response.status(500).json({error:'Admin cancellation could not be completed safely. Check supplier status before retrying.'});
  }
}
