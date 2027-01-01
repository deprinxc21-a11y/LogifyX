import { randomBytes, randomInt } from 'node:crypto';
import { getRecord, getTablesDB, getUserEmailById, listRecords, requireAdmin, TABLES, type StoredRecord } from '../_lib/appwrite.js';

type ApiResponse = { status: (code:number)=>ApiResponse; json:(body:unknown)=>void; setHeader?:(name:string,value:string)=>void };
type Promo = StoredRecord & { code:string; codeType:string; rewardKobo:number; minimumDepositKobo:number; usageCount:number; usageLimit?:number|null; active:boolean; expiresAt?:string|null; ownerId?:string|null; createdAt:string };
const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const makeCode=()=> 'LGX-'+Array.from({length:5},()=>alphabet[randomInt(alphabet.length)]).join('');
const safeInt=(v:unknown,min:number,max:number)=>Number.isSafeInteger(v)&&Number(v)>=min&&Number(v)<=max;
const id=()=>randomBytes(18).toString('hex');
const validDate=(v:unknown)=>v===null||v===undefined||v===''||(typeof v==='string'&&!Number.isNaN(Date.parse(v)));

async function createPromo(input:{code?:string;codeType:string;rewardKobo:number;minimumDepositKobo:number;usageLimit?:number|null;expiresAt?:string|null;active?:boolean}) {
  const db=getTablesDB();
  for(let attempt=0;attempt<8;attempt++){
    const code=input.code??makeCode();
    const rowId=id();
    const now=new Date().toISOString();
    const data={code,codeType:input.codeType,rewardKobo:input.rewardKobo,minimumDepositKobo:input.minimumDepositKobo,usageCount:0,usageLimit:input.usageLimit??null,expiresAt:input.expiresAt??null,active:input.active!==false,createdAt:now,payload:JSON.stringify({code,codeType:input.codeType,rewardKobo:input.rewardKobo,minimumDepositKobo:input.minimumDepositKobo,usageCount:0,usageLimit:input.usageLimit??null,expiresAt:input.expiresAt??null,active:input.active!==false,createdAt:now})};
    try { await db.createRow({databaseId:'logifyx',tableId:TABLES.promoCodes,rowId,data}); return {id:rowId,...data,payload:undefined}; }
    catch(error){ const message=error instanceof Error?error.message:''; if(input.code||!/(unique|duplicate|already exists|conflict)/i.test(message)||attempt===7) throw error; }
  }
  throw new Error('Could not generate a unique promo code.');
}

export default async function handler(request:Request,response:ApiResponse){
  response.setHeader?.('Cache-Control','private, no-store, max-age=0');
  try{
    await requireAdmin(request);
    if(request.method==='GET'){
      const rows=await listRecords<Promo>(TABLES.promoCodes);
      rows.sort((a,b)=>String(b.createdAt??'').localeCompare(String(a.createdAt??'')));
      const claims=await listRecords<StoredRecord & {codeId:string;code:string;userId:string;depositReference:string;depositAmountKobo:number;rewardKobo:number;status:string;createdAt:string}>(TABLES.promoClaims);
      const report=await Promise.all(claims.map(async claim=>({id:claim.id,code:claim.code,userId:claim.userId,email:await getUserEmailById(claim.userId),depositReference:claim.depositReference,depositAmountKobo:claim.depositAmountKobo,rewardKobo:claim.rewardKobo,status:claim.status,createdAt:claim.createdAt})));
      const personalDefaults=await getRecord<StoredRecord & {rewardKobo:number;minimumDepositKobo:number}>(TABLES.promoSettings,'personal-defaults');
      response.status(200).json({codes:rows.map(({id,code,codeType,rewardKobo,minimumDepositKobo,usageCount,usageLimit,active,expiresAt,ownerId,createdAt})=>({id,code,codeType,rewardKobo,minimumDepositKobo,usageCount,usageLimit,active,expiresAt,ownerId,createdAt})),claims:report,personalDefaults:personalDefaults?{rewardKobo:personalDefaults.rewardKobo,minimumDepositKobo:personalDefaults.minimumDepositKobo}:null});
      return;
    }
    if(request.method!=='POST'){response.status(405).json({error:'Method not allowed.'});return;}
    const body=await request.json().catch(()=>({})) as Record<string,unknown>;
    const action=String(body.action??'create');
    if(action==='set-personal-defaults'){
      const reward=Number(body.rewardKobo),minimum=Number(body.minimumDepositKobo);
      if(!safeInt(reward,1,100000000000)||!safeInt(minimum,0,100000000000)){response.status(400).json({error:'Personal-code reward and minimum deposit must be valid whole kobo amounts.'});return;}
      const db=getTablesDB();
      const payload=JSON.stringify({key:'personal-defaults',rewardKobo:reward,minimumDepositKobo:minimum,updatedAt:new Date().toISOString()});
      const existing=await getRecord(TABLES.promoSettings,'personal-defaults');
      if(existing) await db.updateRow({databaseId:'logifyx',tableId:TABLES.promoSettings,rowId:'personal-defaults',data:{key:'personal-defaults',payload}});
      else await db.createRow({databaseId:'logifyx',tableId:TABLES.promoSettings,rowId:'personal-defaults',data:{key:'personal-defaults',payload}});
      response.status(200).json({saved:true,rewardKobo:reward,minimumDepositKobo:minimum});
      return;
    }
    if(action==='create'||action==='bulk'){
      const quantity=action==='bulk'?(safeInt(body.quantity,1,500)?Number(body.quantity):0):1;
      const reward=Number(body.rewardKobo),minimum=Number(body.minimumDepositKobo);
      if(!quantity||!safeInt(reward,1,100000000000)||!safeInt(minimum,0,100000000000)||!validDate(body.expiresAt)){
        response.status(400).json({error:'Enter a valid quantity, reward, minimum deposit and expiry.'});return;
      }
      const usageLimit=body.usageLimit===null||body.usageLimit===undefined||body.usageLimit===''?null:(safeInt(body.usageLimit,1,1000000)?Number(body.usageLimit):0);
      if(usageLimit===0){response.status(400).json({error:'Usage limit must be a positive whole number.'});return;}
      const custom=action==='create'&&typeof body.code==='string'&&body.code.trim()!=='';
      const code=custom?body.code!.toString().trim().toUpperCase():undefined;
      if(code&&!/^[A-Z0-9]{3,24}$/.test(code)){response.status(400).json({error:'Custom codes must contain 3–24 letters or numbers.'});return;}
      const created=[];
      for(let i=0;i<quantity;i++){
        created.push(await createPromo({code:custom?code:undefined,codeType:custom?'public':'bulk',rewardKobo:reward,minimumDepositKobo:minimum,usageLimit,expiresAt:body.expiresAt?String(body.expiresAt):null,active:true}));
      }
      response.status(201).json({created:created.length,codes:created});
      return;
    }
    if(action==='update'||action==='deactivate'||action==='activate'){
      const promoId=String(body.id??'');
      if(!/^[A-Za-z0-9][A-Za-z0-9._-]{0,35}$/.test(promoId)){response.status(400).json({error:'A valid promo-code ID is required.'});return;}
      const db=getTablesDB();
      const existing=await db.getRow({databaseId:'logifyx',tableId:TABLES.promoCodes,rowId:promoId}) as any;
      const previous=(()=>{try{return JSON.parse(existing.payload||'{}')}catch{return {}}})();
      const current={...previous,...existing};
      const patch:any={...current};
      if(action==='deactivate')patch.active=false;
      else if(action==='activate')patch.active=true;
      else{
        if(body.rewardKobo!==undefined){if(!safeInt(body.rewardKobo,1,100000000000)){response.status(400).json({error:'Reward must be a positive whole number of kobo.'});return;}patch.rewardKobo=Number(body.rewardKobo);}
        if(body.minimumDepositKobo!==undefined){if(!safeInt(body.minimumDepositKobo,0,100000000000)){response.status(400).json({error:'Minimum deposit must be a non-negative whole number of kobo.'});return;}patch.minimumDepositKobo=Number(body.minimumDepositKobo);}
        if(body.usageLimit!==undefined){if(body.usageLimit!==null&&!safeInt(body.usageLimit,1,1000000)){response.status(400).json({error:'Usage limit must be a positive whole number.'});return;}patch.usageLimit=body.usageLimit;}
        if(body.expiresAt!==undefined){if(!validDate(body.expiresAt)){response.status(400).json({error:'Expiry date is invalid.'});return;}patch.expiresAt=body.expiresAt||null;}
      }
      const { $id, ...columns }=patch;
      const data={code:current.code,...(current.ownerId?{ownerId:current.ownerId}:{}),codeType:current.codeType,rewardKobo:patch.rewardKobo,minimumDepositKobo:patch.minimumDepositKobo,usageCount:Number(current.usageCount)||0,usageLimit:patch.usageLimit??null,expiresAt:patch.expiresAt??null,active:patch.active!==false,createdAt:current.createdAt,payload:JSON.stringify({...current,...patch})};
      await db.updateRow({databaseId:'logifyx',tableId:TABLES.promoCodes,rowId:promoId,data});
      response.status(200).json({updated:true,id:promoId,active:data.active});
      return;
    }
    response.status(400).json({error:'Unsupported promo-code action.'});
  }catch(error){
    const message=error instanceof Error?error.message:'Promo-code operation failed.';
    const code=/Administrator/i.test(message)?403:/Authentication/i.test(message)?401:/not found/i.test(message)?404:/unique|duplicate|already exists|conflict/i.test(message)?409:500;
    response.status(code).json({error:code===500?'Promo-code operation failed.':message});
  }
}
