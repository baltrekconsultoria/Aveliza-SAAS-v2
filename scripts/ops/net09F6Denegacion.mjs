// Dos lecturas NET-09, con sesión Auth real del viewer y transporte privado.
import {pathToFileURL} from 'node:url';
import {terminalInput} from './net09F5cProfile.mjs';

export async function probarDenegacion({input=terminalInput(),transport=globalThis.fetch}={}) {
  const {ask,close,cancel}=input, controller=new AbortController();
  const onSignal=()=>{controller.abort();cancel?.()};
  process.once('SIGINT',onSignal);process.once('SIGTERM',onSignal);
  const base='https://tvwjtuotawpamkgtiote.supabase.co';
  const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  let key,token;
  try {
    key=await ask('[1/6] Clave publicable (oculta): ');
    if(!/^sb_publishable_[A-Za-z0-9_-]+$/.test(key)) throw Error('F6_CLAVE_PUBLICABLE_INVALIDA');
    const email=await ask('[2/6] Correo del viewer individual (oculto): ');
    const password=await ask('[3/6] Contraseña del viewer (oculta): ');
    const negative=(await ask('[4/6] UUID de ruta negativa autorizada (oculto): ')).toLowerCase();
    const revoked=(await ask('[5/6] UUID de ruta positiva ya revocada (oculto): ')).toLowerCase();
    if(!email||!password||!uuid.test(negative)||!uuid.test(revoked)||negative===revoked)throw Error('F6_DATOS_INVALIDOS');
    if(await ask('[6/6] Para iniciar las dos lecturas escriba PROBAR: ',true)!=='PROBAR')throw Error('F6_CANCELADO');
    const login=await transport(`${base}/auth/v1/token?grant_type=password`,{method:'POST',redirect:'error',signal:controller.signal,headers:{apikey:key,'Content-Type':'application/json'},body:JSON.stringify({email,password})});
    if(!login.ok)throw Error('F6_LOGIN_FALLO');
    const session=await login.json();token=session.access_token;const actor=session.user?.id;
    if(!token||!uuid.test(actor??'')||session.user?.role!=='authenticated')throw Error('F6_SESION_INVALIDA');
    const headers={apikey:key,Authorization:`Bearer ${token}`,'Content-Type':'application/json'};
    const profile=await transport(`${base}/rest/v1/profiles?id=eq.${actor}&select=role,is_active`,{headers,redirect:'error',signal:controller.signal});
    if(!profile.ok)throw Error('F6_PERFIL_NO_VERIFICADO');
    const rows=await profile.json();if(!Array.isArray(rows)||rows.length!==1||rows[0].role!=='net09_viewer'||rows[0].is_active!==true)throw Error('F6_VIEWER_NO_AUTORIZADO');
    async function denied(route) {
      const res=await transport(`${base}/rest/v1/rpc/t1_ro_route_detail_v1`,{method:'POST',headers,redirect:'error',signal:controller.signal,body:JSON.stringify({p_route_id:route,p_line_limit:50})});
      let body;try{body=await res.json()}catch{throw Error('F6_RESPUESTA_NO_CONCLUYENTE')}
      if(res.ok||!body||Array.isArray(body)||typeof body!=='object'||body.code!=='P0002'||body.message!=='NET09_NOT_FOUND'||Object.keys(body).some(k=>!['code','message','details','hint'].includes(k))||(body.details!=null&&body.details!=='')||(body.hint!=null&&body.hint!==''))throw Error('F6_RESPUESTA_NO_CONCLUYENTE');
    }
    await denied(negative);console.log('F6_NEGATIVO_POST_REVOCACION_PASS');
    await denied(revoked);console.log('F6_POSITIVO_REVOCADO_DENEGADO_PASS');
  } catch(error) {
    console.error(error instanceof Error&&/^F6_[A-Z_]+$/.test(error.message)?error.message:'F6_ERROR_DETENER_REVISAR');process.exitCode=1;
  } finally {
    if(token&&key)try{const r=await transport(`${base}/auth/v1/logout?scope=local`,{method:'POST',redirect:'error',signal:AbortSignal.timeout(10000),headers:{apikey:key,Authorization:`Bearer ${token}`}});if(!r.ok)throw Error();console.log('F6_VIEWER_LOGOUT_LOCAL_PASS')}catch{console.error('F6_VIEWER_LOGOUT_NO_CONFIRMADO');process.exitCode=1}
    token=undefined;key=undefined;close();process.removeListener('SIGINT',onSignal);process.removeListener('SIGTERM',onSignal);
  }
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)await probarDenegacion();

