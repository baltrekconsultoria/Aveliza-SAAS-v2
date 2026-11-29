// Cambio auditado por sesión Auth real; no usar service_role ni simular claims.
import {randomUUID} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {terminalInput} from './net09F5cProfile.mjs';

export async function cambioAdmin({input=terminalInput(),transport=globalThis.fetch,recovery=false}={}) {
  const {ask,close,cancel}=input, controller=new AbortController();
  const onSignal=()=>{controller.abort();cancel?.()};
  process.once('SIGINT',onSignal);process.once('SIGTERM',onSignal);
  const base='https://tvwjtuotawpamkgtiote.supabase.co';
  const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const oldRole=recovery?'administrator':'buyer', newRole=recovery?'buyer':'administrator';
  let key,token,mutationStarted=false;
  try {
    console.log(recovery?'Recuperación: otro administrador autorizado restaurará buyer.':'Cambio autorizado: buyer a administrator.');
    key=await ask('[1/6] Clave publicable (oculta): ');
    if (!/^sb_publishable_[A-Za-z0-9_-]+$/.test(key)) throw new Error('F5C_CLAVE_INVALIDA');
    const email=await ask('[2/6] Correo del administrador actor (oculto): ');
    const password=await ask('[3/6] Contraseña del administrador actor (oculta): ');
    const target=(await ask('[4/6] UUID del perfil corporativo objetivo (oculto): ')).toLowerCase();
    if (!email||!password||!uuid.test(target)) throw new Error('F5C_DATOS_INVALIDOS');
    if (await ask('[5/6] Asociaciones e impacto revisados y ventana estable: escriba REVISADO: ',true)!=='REVISADO') throw new Error('F5C_CANCELADO');
    const login=await transport(`${base}/auth/v1/token?grant_type=password`,{method:'POST',redirect:'error',signal:controller.signal,headers:{apikey:key,'Content-Type':'application/json'},body:JSON.stringify({email,password})});
    if(!login.ok) throw new Error('F5C_LOGIN_FALLO');
    const session=await login.json();token=session.access_token;
    const actor=session.user?.id?.toLowerCase();
    if(!token||!uuid.test(actor??'')||actor===target) throw new Error('F5C_ACTOR_INVALIDO');
    const headers={apikey:key,Authorization:`Bearer ${token}`,'Content-Type':'application/json'};
    const profile=async id=>{
      const res=await transport(`${base}/rest/v1/profiles?id=eq.${id}&select=role,is_active`,{headers,redirect:'error',signal:controller.signal});
      if(!res.ok) throw new Error('F5C_LECTURA_FALLO');
      const rows=await res.json(); if(!Array.isArray(rows)||rows.length!==1) throw new Error('F5C_PERFIL_NO_UNICO'); return rows[0];
    };
    const validate=async()=>{const a=await profile(actor),t=await profile(target);if(a.role!=='administrator'||a.is_active!==true||t.role!==oldRole||t.is_active!==true)throw new Error('F5C_PERFILES_NO_CONFORMES')};
    await validate(); console.log('F5C_ADMIN_CAMBIO_PREFLIGHT_PASS');
    const word=recovery?'RESTAURAR':'ASCENDER';
    if(await ask(`[6/6] Para ${oldRole} → ${newRole}, escriba ${word}: `,true)!==word) throw new Error('F5C_CANCELADO');
    await validate();
    const correlation=randomUUID();
    mutationStarted=true;
    const rpc=await transport(`${base}/rest/v1/rpc/admin_set_user_role`,{method:'POST',headers,redirect:'error',signal:controller.signal,body:JSON.stringify({target_user_id:target,new_role:newRole,correlation_id:correlation})});
    if(!rpc.ok) throw new Error('F5C_CAMBIO_RESULTADO_INCIERTO');
    const result=await profile(target);
    if(result.role!==newRole||result.is_active!==true) throw new Error('F5C_CAMBIO_RESULTADO_INCIERTO');
    const audit=await transport(`${base}/rest/v1/profile_access_audit?correlation_id=eq.${correlation}&select=profile_id,actor_user_id,action,old_role,new_role`,{headers,redirect:'error',signal:controller.signal});
    if(!audit.ok) throw new Error('F5C_AUDITORIA_NO_ACREDITADA');
    const rows=await audit.json();
    if(!Array.isArray(rows)||rows.length!==1||rows[0].profile_id!==target||rows[0].actor_user_id!==actor||rows[0].action!=='set_role'||rows[0].old_role!==oldRole||rows[0].new_role!==newRole) throw new Error('F5C_AUDITORIA_NO_ACREDITADA');
    console.log(recovery?'F5C_ROL_BUYER_RESTAURADO_AUDITADO_PASS':'F5C_ADMIN_INDIVIDUAL_AUDITADO_PASS');
  } catch(error) {
    console.error(error instanceof Error&&/^F5C_[A-Z_]+$/.test(error.message)?error.message:'F5C_ERROR_DETENER_REVISAR_ESTADO');
    if(mutationStarted) console.error('F5C_CAMBIO_NO_REINTENTAR_CONSULTAR_ESTADO');
    process.exitCode=1;
  } finally {
    if(token&&key)try{const r=await transport(`${base}/auth/v1/logout?scope=local`,{method:'POST',redirect:'error',signal:AbortSignal.timeout(10000),headers:{apikey:key,Authorization:`Bearer ${token}`}});if(!r.ok)throw Error();console.log('F5C_ADMIN_LOGOUT_LOCAL_PASS')}catch{console.error('F5C_ADMIN_LOGOUT_NO_CONFIRMADO');process.exitCode=1}
    token=undefined;key=undefined;close();process.removeListener('SIGINT',onSignal);process.removeListener('SIGTERM',onSignal);
  }
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){if(process.argv.length>3||(process.argv[2]&&process.argv[2]!=='--recuperar')){console.error('F5C_ARGUMENTO_INVALIDO');process.exitCode=1}else await cambioAdmin({recovery:process.argv[2]==='--recuperar'});}

