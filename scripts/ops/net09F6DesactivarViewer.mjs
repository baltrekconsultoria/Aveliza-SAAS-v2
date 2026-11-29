// Preparado para cierre posterior expresamente decidido; no se ejecuta automáticamente.
import {randomUUID} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {terminalInput} from './net09F5cProfile.mjs';

export async function desactivar({input=terminalInput(),transport=globalThis.fetch}={}) {
  const {ask,close,cancel}=input,controller=new AbortController();
  const onSignal=()=>{controller.abort();cancel?.()};process.once('SIGINT',onSignal);process.once('SIGTERM',onSignal);
  const base='https://tvwjtuotawpamkgtiote.supabase.co',uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  let key,token,started=false;
  try{
    console.log('Cierre propuesto: ejecutar solo tras decisión de desactivar y verificar grants y sesiones.');
    key=await ask('[1/6] Clave publicable (oculta): ');
    if(!/^sb_publishable_[A-Za-z0-9_-]+$/.test(key))throw Error('F6_CLAVE_PUBLICABLE_INVALIDA');
    const email=await ask('[2/6] Correo del administrador activo (oculto): '),password=await ask('[3/6] Contraseña del administrador (oculta): ');
    const target=(await ask('[4/6] UUID del viewer que se desactivará (oculto): ')).toLowerCase();
    if(!email||!password||!uuid.test(target))throw Error('F6_DATOS_INVALIDOS');
    if(await ask('[5/6] Sin grants activos ni sesiones, cierre autorizado: escriba REVISADO: ',true)!=='REVISADO')throw Error('F6_CANCELADO');
    const login=await transport(`${base}/auth/v1/token?grant_type=password`,{method:'POST',redirect:'error',signal:controller.signal,headers:{apikey:key,'Content-Type':'application/json'},body:JSON.stringify({email,password})});
    if(!login.ok)throw Error('F6_ADMIN_LOGIN_FALLO');const session=await login.json();token=session.access_token;const actor=session.user?.id?.toLowerCase();
    if(!token||!uuid.test(actor??'')||actor===target)throw Error('F6_ADMIN_INVALIDO');
    const headers={apikey:key,Authorization:`Bearer ${token}`,'Content-Type':'application/json'};
    const profile=async id=>{const r=await transport(`${base}/rest/v1/profiles?id=eq.${id}&select=role,is_active`,{headers,redirect:'error',signal:controller.signal});if(!r.ok)throw Error('F6_PERFIL_NO_VERIFICADO');const rows=await r.json();if(!Array.isArray(rows)||rows.length!==1)throw Error('F6_PERFIL_NO_VERIFICADO');return rows[0]};
    const validate=async()=>{const a=await profile(actor),v=await profile(target);if(a.role!=='administrator'||a.is_active!==true||v.role!=='net09_viewer'||v.is_active!==true)throw Error('F6_PERFILES_NO_CONFORMES')};
    await validate();console.log('F6_DESACTIVACION_PREFLIGHT_PASS');
    if(await ask('[6/6] Para desactivar solo este viewer escriba DESACTIVAR: ',true)!=='DESACTIVAR')throw Error('F6_CANCELADO');
    await validate();const correlation=randomUUID();started=true;
    const rpc=await transport(`${base}/rest/v1/rpc/admin_set_user_active`,{method:'POST',headers,redirect:'error',signal:controller.signal,body:JSON.stringify({target_user_id:target,active:false,correlation_id:correlation})});if(!rpc.ok)throw Error('F6_DESACTIVACION_INCIERTA');
    const v=await profile(target);if(v.role!=='net09_viewer'||v.is_active!==false)throw Error('F6_DESACTIVACION_INCIERTA');
    const audit=await transport(`${base}/rest/v1/profile_access_audit?correlation_id=eq.${correlation}&select=profile_id,actor_user_id,action,old_is_active,new_is_active`,{headers,redirect:'error',signal:controller.signal});
    if(!audit.ok)throw Error('F6_AUDITORIA_NO_ACREDITADA');const rows=await audit.json();
    if(!Array.isArray(rows)||rows.length!==1||rows[0].profile_id!==target||rows[0].actor_user_id!==actor||rows[0].action!=='set_active'||rows[0].old_is_active!==true||rows[0].new_is_active!==false)throw Error('F6_AUDITORIA_NO_ACREDITADA');
    console.log('F6_VIEWER_DESACTIVADO_AUDITADO_PASS');
  }catch(error){console.error(error instanceof Error&&/^F6_[A-Z_]+$/.test(error.message)?error.message:'F6_ERROR_DETENER_REVISAR');if(started)console.error('F6_NO_REINTENTAR_CONSULTAR_ESTADO');process.exitCode=1}
  finally{if(token&&key)try{const r=await transport(`${base}/auth/v1/logout?scope=local`,{method:'POST',redirect:'error',signal:AbortSignal.timeout(10000),headers:{apikey:key,Authorization:`Bearer ${token}`}});if(!r.ok)throw Error();console.log('F6_ADMIN_LOGOUT_LOCAL_PASS')}catch{console.error('F6_ADMIN_LOGOUT_NO_CONFIRMADO');process.exitCode=1}token=undefined;key=undefined;close();process.removeListener('SIGINT',onSignal);process.removeListener('SIGTERM',onSignal)}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)await desactivar();

