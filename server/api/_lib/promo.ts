import { randomBytes, randomInt } from 'node:crypto';
import { getRecord, getTablesDB, listRecords, TABLES, type StoredRecord } from './appwrite.js';

const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export async function ensurePersonalPromoCode(userId:string){
  const settings=await getRecord<StoredRecord & {rewardKobo:number;minimumDepositKobo:number}>(TABLES.promoSettings,'personal-defaults');
  if(!settings || !Number.isSafeInteger(Number(settings.rewardKobo)) || Number(settings.rewardKobo)<1 || !Number.isSafeInteger(Number(settings.minimumDepositKobo)) || Number(settings.minimumDepositKobo)<0) return null;
  const existing=(await listRecords<StoredRecord & {ownerId?:string;code:string;rewardKobo:number;minimumDepositKobo:number}>(TABLES.promoCodes)).find(item=>item.ownerId===userId);
  if(existing)return {code:existing.code,rewardKobo:Number(existing.rewardKobo),minimumDepositKobo:Number(existing.minimumDepositKobo)};
  const db=getTablesDB();
  for(let attempt=0;attempt<8;attempt++){
    const code='LGX-'+Array.from({length:5},()=>alphabet[randomInt(alphabet.length)]).join('');
    const rowId=randomBytes(18).toString('hex');
    const now=new Date().toISOString();
    const record={code,ownerId:userId,codeType:'personal',rewardKobo:Number(settings.rewardKobo),minimumDepositKobo:Number(settings.minimumDepositKobo),usageCount:0,usageLimit:1,expiresAt:null,active:true,createdAt:now};
    try{
      await db.createRow({databaseId:'logifyx',tableId:TABLES.promoCodes,rowId,data:{...record,payload:JSON.stringify(record)}});
      return {code,rewardKobo:record.rewardKobo,minimumDepositKobo:record.minimumDepositKobo};
    }catch(error){
      const message=error instanceof Error?error.message:'';
      if(/owner_once_unique|unique|duplicate|already exists|conflict/i.test(message)){
        const winner=(await listRecords<StoredRecord & {ownerId?:string;code:string;rewardKobo:number;minimumDepositKobo:number}>(TABLES.promoCodes)).find(item=>item.ownerId===userId);
        if(winner)return {code:winner.code,rewardKobo:Number(winner.rewardKobo),minimumDepositKobo:Number(winner.minimumDepositKobo)};
        if(/owner_once_unique|unique|duplicate|already exists|conflict/i.test(message)&&attempt<7)continue;
      }
      throw error;
    }
  }
  throw new Error('Personal promo code could not be generated.');
}
