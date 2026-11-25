const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export const HOST="aws-1-us-west-2.pooler.supabase.com";
export const PROJECT="tvwjtuotawpamkgtiote";
export function dbConfig(url:string,ca:string){
 try{
  const u=new URL(url);
  if(u.protocol!=="postgresql:"||u.hostname!==HOST||u.port!=="5432"||u.pathname!=="/postgres"||u.username!=="aveliza_t2_pilot_rw."+PROJECT||!u.password||u.search!=="?sslmode=verify-full"||u.hash||!ca.startsWith("-----BEGIN CERTIFICATE-----")||!ca.endsWith("-----END CERTIFICATE-----"))return null;
  return {url:url.split("?")[0],ssl:{ca,rejectUnauthorized:true as const,servername:HOST}};
 }catch{return null;}
}
export function verifiedIdentity(user:{id:string;is_anonymous?:boolean},claims:Record<string,unknown>,now=Date.now()/1000){
 if(user.is_anonymous||!UUID.test(user.id)||claims.sub!==user.id||claims.role!=="authenticated"||claims.iss!=="https://"+PROJECT+".supabase.co/auth/v1"||!(claims.aud==="authenticated"||(Array.isArray(claims.aud)&&claims.aud.includes("authenticated")))||typeof claims.exp!=="number"||!Number.isFinite(claims.exp)||claims.exp<=now||typeof claims.session_id!=="string"||!UUID.test(claims.session_id))return null;
 return {actor:user.id,session:claims.session_id};
}

/** Fixed boolean fields only. Never log URL, PEM, password, token, or exception text. */
export function configDiagnostics(url:string,ca:string){
 let u:URL|null=null;
 try{u=new URL(url);}catch{}
 return {
  urlParsed:u!==null,
  protocolOk:u?.protocol==="postgresql:",
  hostOk:u?.hostname===HOST,
  portOk:u?.port==="5432",
  pathOk:u?.pathname==="/postgres",
  roleOk:u?.username==="aveliza_t2_pilot_rw."+PROJECT,
  passwordPresent:!!u?.password,
  tlsOptionOk:u?.search==="?sslmode=verify-full",
  noFragment:u!==null&&!u.hash,
  caBegin:ca.startsWith("-----BEGIN CERTIFICATE-----"),
  caEnd:ca.endsWith("-----END CERTIFICATE-----"),
  caHasLineBreak:ca.includes("\n"),
  adapterReady:dbConfig(url,ca)!==null
 };
}
