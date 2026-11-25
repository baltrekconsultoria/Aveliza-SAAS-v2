// Dedicated QA client. No general SDK, storage, service key, database access or arbitrary endpoints.
declare const __QA_TRAINING_PUBLISHABLE_KEY__: string;
const base='https://tvwjtuotawpamkgtiote.supabase.co';
type Session={access_token:string;expires_at?:number};
const knownCodes=new Set(['PILOT_DISABLED','UNAUTHORIZED','FORBIDDEN','ORIGIN_NOT_ALLOWED','SERVER_NOT_CONFIGURED','AUTH_UNAVAILABLE','COMMAND_DENIED','COMMAND_UNAVAILABLE','INVALID_COMMAND','INVALID_BODY','INVALID_CONTENT_TYPE','PAYLOAD_TOO_LARGE']);
const messages:Record<string,string>={PILOT_DISABLED:'Piloto QA deshabilitado. TI debe abrir una ventana de prueba.',UNAUTHORIZED:'Sesión QA no válida o vencida. Inicie sesión nuevamente.',FORBIDDEN:'Identidad sin autorización para el piloto.',ORIGIN_NOT_ALLOWED:'Origen QA no autorizado.',SERVER_NOT_CONFIGURED:'Configuración del piloto incompleta.',AUTH_UNAVAILABLE:'Autenticación no disponible.',COMMAND_DENIED:'Operación denegada por el servidor.',COMMAND_UNAVAILABLE:'No se pudo confirmar la operación en el servidor.'};
export function trainingErrorMessage(error:unknown,fallback:string){return error instanceof Error?messages[error.message]??fallback:fallback;}
export function createTrainingClient(key:string,request:typeof fetch=fetch){
 let session:Session|null=null;
 const validKey=/^sb_publishable_[A-Za-z0-9_-]+$/.test(key);
 async function post(path:'/auth/v1/token?grant_type=password'|'/auth/v1/logout?scope=local'|'/functions/v1/t2-inventory-synthetic-pilot',body:unknown,token?:string){
  if(!validKey)throw new Error('QA_NOT_CONFIGURED');
  const response=await request(base+path,{method:'POST',redirect:'error',credentials:'omit',cache:'no-store',headers:{apikey:key,'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body)});
  if(!response.ok){
    let code='QA_HTTP_'+response.status;
    if(path==='/functions/v1/t2-inventory-synthetic-pilot'){
      try{const body=await response.json();if(typeof body?.code==='string'&&knownCodes.has(body.code))code=body.code;}catch{}
    }
    return {data:null,error:new Error(code)};
  }
  if(response.status===204)return {data:null,error:null};
  return {data:await response.json(),error:null};
 }
 return {auth:{
  async signInWithPassword(credentials:{email:string;password:string}){session=null;const r=await post('/auth/v1/token?grant_type=password',credentials);if(r.error||typeof r.data?.access_token!=='string'||!r.data.access_token)return {error:r.error??new Error('QA_INVALID_SESSION')};session={access_token:r.data.access_token,expires_at:r.data.expires_at};return {error:null};},
  async getSession(){if(session?.expires_at&&session.expires_at<=Date.now()/1000)session=null;return {data:{session}};},
  async signOut(_options:{scope:'local'}){const token=session?.access_token;session=null;if(!token)return {error:null};const r=await post('/auth/v1/logout?scope=local',{},token);return {error:r.error};}
 },functions:{async invoke(name:'t2-inventory-synthetic-pilot',args:{body:unknown}){if(session?.expires_at&&session.expires_at<=Date.now()/1000)session=null;if(name!=='t2-inventory-synthetic-pilot'||!session)return {data:null,error:new Error('QA_UNAUTHORIZED')};return post('/functions/v1/t2-inventory-synthetic-pilot',args.body,session.access_token);}}};
}
export const trainingClient=createTrainingClient(typeof __QA_TRAINING_PUBLISHABLE_KEY__==='string'?__QA_TRAINING_PUBLISHABLE_KEY__:'');
