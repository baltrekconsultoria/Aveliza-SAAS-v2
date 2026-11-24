// Dedicated QA client. No general SDK, storage, service key, database access or arbitrary endpoints.
declare const __QA_TRAINING_PUBLISHABLE_KEY__: string;
const base='https://tvwjtuotawpamkgtiote.supabase.co';
type Session={access_token:string;expires_at?:number};
export function createTrainingClient(key:string,request:typeof fetch=fetch){
 let session:Session|null=null;
 const validKey=/^sb_publishable_[A-Za-z0-9_-]+$/.test(key);
 async function post(path:'/auth/v1/token?grant_type=password'|'/auth/v1/logout?scope=local'|'/functions/v1/t2-inventory-synthetic-pilot',body:unknown,token?:string){
  if(!validKey)throw new Error('QA_NOT_CONFIGURED');
  const response=await request(base+path,{method:'POST',redirect:'error',credentials:'omit',cache:'no-store',headers:{apikey:key,'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body)});
  if(!response.ok)return {data:null,error:new Error('QA_HTTP_'+response.status)};
  if(response.status===204)return {data:null,error:null};
  return {data:await response.json(),error:null};
 }
 return {auth:{
  async signInWithPassword(credentials:{email:string;password:string}){session=null;const r=await post('/auth/v1/token?grant_type=password',credentials);if(r.error||typeof r.data?.access_token!=='string'||!r.data.access_token)return {error:r.error??new Error('QA_INVALID_SESSION')};session={access_token:r.data.access_token,expires_at:r.data.expires_at};return {error:null};},
  async getSession(){if(session?.expires_at&&session.expires_at<=Date.now()/1000)session=null;return {data:{session}};},
  async signOut(_options:{scope:'local'}){const token=session?.access_token;session=null;if(!token)return {error:null};const r=await post('/auth/v1/logout?scope=local',{},token);return {error:r.error};}
 },functions:{async invoke(name:'t2-inventory-synthetic-pilot',args:{body:unknown}){if(name!=='t2-inventory-synthetic-pilot'||!session)return {data:null,error:new Error('QA_UNAUTHORIZED')};return post('/functions/v1/t2-inventory-synthetic-pilot',args.body,session.access_token);}}};
}
export const trainingClient=createTrainingClient(typeof __QA_TRAINING_PUBLISHABLE_KEY__==='string'?__QA_TRAINING_PUBLISHABLE_KEY__:'');
