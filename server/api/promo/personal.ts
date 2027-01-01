import { getAuthenticatedUser } from '../_lib/appwrite.js';
import { ensurePersonalPromoCode } from '../_lib/promo.js';

type ApiResponse={status:(code:number)=>ApiResponse;json:(body:unknown)=>void;setHeader?:(name:string,value:string)=>void};
export default async function handler(request:Request,response:ApiResponse){
  response.setHeader?.('Cache-Control','private, no-store, max-age=0');
  response.setHeader?.('Vary','Authorization');
  if(request.method!=='GET'){response.status(405).json({error:'Method not allowed.'});return;}
  try{
    const user=await getAuthenticatedUser(request);
    const promo=await ensurePersonalPromoCode(user.$id);
    if(!promo){response.status(503).json({configured:false,error:'Personal promo codes are not configured yet.'});return;}
    response.status(200).json({configured:true,...promo});
  }catch(error){
    const message=error instanceof Error?error.message:'Personal promo code could not be loaded.';
    response.status(/Authentication/i.test(message)?401:500).json({error:/Authentication/i.test(message)?'Authentication required.':'Personal promo code could not be loaded.'});
  }
}
