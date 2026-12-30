import retryHandler from '../server/api/admin/refund-email-retry.js';

type Incoming={url?:string;method?:string;headers?:Record<string,string|string[]|undefined>};
type ApiResponse={status:(code:number)=>ApiResponse;json:(body:unknown)=>void};

export default async function handler(incoming:Incoming,response:ApiResponse){
 const headers=new Headers();
 for(const [key,value] of Object.entries(incoming.headers||{})){
  if(Array.isArray(value)) headers.set(key,value.join(', '));
  else if(typeof value==='string') headers.set(key,value);
 }
 const host=headers.get('host')||'localhost';
 const url=new URL(incoming.url||'/api/admin-refund-email-retry',`https://${host}`);
 return retryHandler(new Request(url,{method:(incoming.method||'GET').toUpperCase(),headers}),response);
}
