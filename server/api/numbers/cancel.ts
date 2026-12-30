import { getAuthenticatedUser, getRecord, TABLES } from '../_lib/appwrite.js';
import { decryptLogsDelivery, encryptLogsDelivery, markProviderFailed, releaseProviderReservation, refundCapturedProviderReservation, saveSmsPendingState } from '../_lib/provider-wallet.js';

type ApiResponse={status:(code:number)=>ApiResponse;setHeader?:(name:string,value:string)=>void;json:(body:unknown)=>void};
const BASE='https://api.xclusiveplugs.com/api/v1';

export default async function handler(request:Request,response:ApiResponse){
  response.setHeader?.('Cache-Control','private, no-store, max-age=0');
  response.setHeader?.('Pragma','no-cache');
  response.setHeader?.('Vary','Authorization');
  if(request.method!=='POST'){response.status(405).json({error:'Method not allowed.'});return;}
  try{
    const user=await getAuthenticatedUser(request);
    const body:any=await request.json().catch(()=>null);
    const id=String(body?.orderId??'');
    if(!/^[A-Za-z0-9_-]{12,35}$/.test(id)){response.status(400).json({error:'A valid number order reference is required.'});return;}
    const order:any=await getRecord(TABLES.providerOrders,id);
    if(!order||order.userId!==user.$id||order.kind!=='sms'){response.status(404).json({error:'Number order not found.'});return;}
    if(order.status==='released'||order.status==='refunded'){response.status(200).json({status:order.status==='refunded'?'refunded':'cancelled',refunded:true,message:'This number order has already been finalized and its eligible refund has been processed.'});return;}
    if(!['provider_pending','captured'].includes(order.status)||!order.providerOrderId){response.status(409).json({error:'This number order is not eligible for cancellation. Contact support if you need help.'});return;}
    if(order.details?.cancelConfirmationPending===true){response.status(202).json({status:'cancel_pending',refunded:false,message:'A cancellation request is already awaiting supplier confirmation. Check the number status before requesting cancellation again; your wallet reservation remains held.'});return;}
    let prior:any={};
    if(order.deliveryCiphertext){try{prior=decryptLogsDelivery(order.deliveryCiphertext) as any;}catch{response.status(409).json({error:'The number order cannot be safely verified for cancellation. Contact support.'});return;}}
    if(prior?.code){response.status(409).json({error:'An SMS code has already been received. This number can no longer be cancelled.'});return;}
    // Historical SMS records without a provider are XclusivePlugs orders. Fail closed for any unimplemented provider.
    const provider=String(order.details?.provider||'xclusiveplugs').toLowerCase();
    if(provider!=='xclusiveplugs'){response.status(503).json({error:'Cancellation is not enabled for this order provider yet. No refund has been issued.'});return;}
    const apiKey=process.env.XCLUSIVEPLUGS_API_KEY?.trim();
    if(!apiKey){response.status(503).json({error:'The number cancellation service is temporarily unavailable.'});return;}
    const headers={Accept:'application/json',Authorization:'Bearer '+apiKey};
    const cancelResponse=await fetch(BASE+'/numbers/orders/'+encodeURIComponent(String(order.providerOrderId))+'/cancel',{method:'POST',headers,cache:'no-store',signal:AbortSignal.timeout(15000)});
    const cancelRaw=await cancelResponse.text();let cancelPayload:any=null;try{cancelPayload=JSON.parse(cancelRaw);}catch{}
    if(!cancelResponse.ok||!cancelPayload||cancelPayload.success===false){
      const code=String(cancelPayload?.code??'').toUpperCase();
      console.error('[LogifyX SMS cancel upstream rejected]',{localOrderId:id,providerOrderId:order.providerOrderId,httpStatus:cancelResponse.status,providerCode:code||'INVALID_PROVIDER_RESPONSE',providerMessage:String(cancelPayload?.message||cancelPayload?.error||'Non-JSON/empty response').slice(0,240)});
      response.status(cancelResponse.status>=400&&cancelResponse.status<500?409:502).json({code:'SMS_CANCEL_UPSTREAM_ERROR',providerCode:code||'INVALID_PROVIDER_RESPONSE',providerStatus:cancelResponse.status,error:code==='NUMBER_CODE_ALREADY_RECEIVED'?'An SMS code has already been received; this number cannot be cancelled.':`Number cancellation failed at the supplier (HTTP ${cancelResponse.status}, ${code||'INVALID_PROVIDER_RESPONSE'}). Please try again later.`});
      return;
    }
    // Never refund from the cancel-request response alone; confirm the supplier's final status.
    const checkResponse=await fetch(BASE+'/numbers/orders/'+encodeURIComponent(String(order.providerOrderId))+'/check',{method:'POST',headers,cache:'no-store',signal:AbortSignal.timeout(15000)});
    const checkRaw=await checkResponse.text();let checkPayload:any=null;try{checkPayload=JSON.parse(checkRaw);}catch{}
    if(!checkResponse.ok||!checkPayload||checkPayload.success===false){
      // Persist the accepted cancellation request even when the supplier's
      // immediate status check is unavailable. Keep funds reserved until a
      // later check confirms the final supplier outcome.
      await saveSmsPendingState(id,{details:{cancelRequestedAt:new Date().toISOString(),cancelConfirmationPending:true}});
      response.status(202).json({status:'cancel_pending',refunded:false,message:'Cancellation was submitted. The supplier has not yet confirmed the final status; your wallet reservation remains held safely.'});
      return;
    }
    const result=checkPayload.data??checkPayload;
    const status=String(result.status??'').toLowerCase();
    const code=result.code==null?'':String(result.code);
    const terminalNoCode=!code&&(['cancelled','canceled','refunded','expired'].includes(status)||result.refunded===true);
    await saveSmsPendingState(id,{details:{providerStatus:status,refunded:Boolean(result.refunded),charged:Boolean(result.charged),cancelRequestedAt:new Date().toISOString()},deliveryCiphertext:encryptLogsDelivery({number:String(result.number||prior.number||''),code:null,providerOrderId:order.providerOrderId})});
    if(terminalNoCode){
      const latest:any=await getRecord(TABLES.providerOrders,id);
      if(latest?.status==='captured'){
        if(result.refunded===true){
          await refundCapturedProviderReservation(id,'Supplier confirmed the previously charged SMS activation was refunded after cancellation.');
          response.status(200).json({status:'refunded',refunded:true,message:'The supplier confirmed cancellation and refunded the previously charged activation. The full amount has been returned to your LogifyX wallet.'});
          return;
        }
        response.status(202).json({status:status||'cancel_pending',refunded:false,message:'The supplier confirmed the cancellation status but has not confirmed the refund of this previously charged order. Your wallet has not been credited; reconciliation is still required.'});
        return;
      }
      if(latest?.status==='provider_pending'&&(result.charged===false||result.refunded===true)){
        await markProviderFailed(id,'Supplier confirmed number cancellation or expiry without a customer charge.');
        await releaseProviderReservation(id,'Supplier confirmed number cancellation without a customer charge; customer wallet reservation returned.');
        response.status(200).json({status:'cancelled',refunded:true,message:'The supplier confirmed cancellation without a charge. The reserved amount has been returned to your LogifyX wallet.'});
        return;
      }
    }
    response.status(202).json({status:status||'cancel_pending',refunded:false,message:'The supplier has not confirmed the final cancellation and billing outcome yet. Your wallet amount remains reserved; no refund has been issued.'});
  }catch(error){
    const message=error instanceof Error?error.message:'Number cancellation could not be processed.';
    console.error('[LogifyX SMS cancellation exception]',{errorName:error instanceof Error?error.name:'UnknownError',message:message.slice(0,240)});
    const auth=message.toLowerCase().includes('authentication');
    response.status(auth?401:500).json({error:auth?'Please sign in to continue.':'Number cancellation could not be completed safely. Contact support if the issue continues.'});
  }
}
