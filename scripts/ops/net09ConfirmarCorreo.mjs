// Preparación para operador autorizado; solo una identidad, no usar en navegador.
import {createClient} from '@supabase/supabase-js';
import {pathToFileURL} from 'node:url';
import {terminalInput} from './net09F5cProfile.mjs';

export async function confirmarCorreo({input = terminalInput(), makeClient = createClient} = {}) {
  const {ask, close, cancel} = input;
  const controller = new AbortController();
  const onSignal = () => { controller.abort(); cancel?.(); };
  process.once('SIGINT', onSignal); process.once('SIGTERM', onSignal);
  const base='https://tvwjtuotawpamkgtiote.supabase.co';
  let secret, adminClient, authClient, hasSession=false, loggingOut=false, mutationStarted=false;
  try {
    console.log('No continuar sin autorización específica y control del alias acreditado.');
    const publishable = await ask('[1/8] Clave publicable (oculta): ');
    if (!/^sb_publishable_[A-Za-z0-9_-]+$/.test(publishable)) throw new Error('F5C_CLAVE_PUBLICABLE_INVALIDA');
    const adminEmail = await ask('[2/8] Correo del administrador activo (oculto): ');
    const password = await ask('[3/8] Contraseña del administrador (oculta): ');
    secret = await ask('[4/8] Clave administrativa Auth del proyecto (oculta): ');
    if (!secret || !(/^(sb_secret_[A-Za-z0-9_-]+|eyJ[A-Za-z0-9_.-]+)$/.test(secret))) throw new Error('F5C_CLAVE_INVALIDA');
    const id = (await ask('[5/8] UUID de la identidad existente (oculto): ')).toLowerCase();
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) throw new Error('F5C_UUID_INVALIDO');
    const email = await ask('[6/8] Correo del alias acreditado (oculto): ');
    if (!email || !email.includes('@') || !adminEmail || !password) throw new Error('F5C_DATOS_INVALIDOS');
    if (await ask('[7/8] Con autorización y control del alias acreditados escriba ACREDITADO: ', true) !== 'ACREDITADO') throw new Error('F5C_CANCELADO');
    const options={auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},global:{fetch:(url, request) => fetch(url, {...request,signal:loggingOut?AbortSignal.timeout(10000):controller.signal,redirect:'error'})}};
    authClient = makeClient(base, publishable, options);
    const login = await authClient.auth.signInWithPassword({email:adminEmail,password});
    hasSession=Boolean(login.data?.session?.access_token);
    const actor=login.data?.user?.id?.toLowerCase();
    if (login.error || !hasSession || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(actor??'') || actor===id) throw new Error('F5C_ADMIN_LOGIN_NO_CONFORME');
    adminClient = makeClient(base, secret, options);
    async function check(confirmed) {
      const actorProfile = await authClient.from('profiles').select('role,is_active').eq('id', actor).maybeSingle();
      if (actorProfile.error || !actorProfile.data || actorProfile.data.role !== 'administrator' || actorProfile.data.is_active !== true) throw new Error('F5C_ADMIN_NO_AUTORIZADO');
      const {data, error} = await adminClient.auth.admin.getUserById(id);
      if (error || !data?.user || data.user.id?.toLowerCase() !== id || data.user.email?.toLowerCase() !== email.toLowerCase() || data.user.last_sign_in_at != null || Boolean(data.user.email_confirmed_at) !== confirmed) throw new Error('F5C_IDENTIDAD_NO_CONFORME');
      const result = await authClient.from('profiles').select('role,is_active').eq('id', id).maybeSingle();
      if (result.error || !result.data || result.data.role !== null || result.data.is_active !== false) throw new Error('F5C_PERFIL_NO_CONFORME');
    }
    await check(false);
    console.log('F5C_CONFIRMACION_PREFLIGHT_PASS');
    if (await ask('[8/8] Para confirmar solo este correo escriba CONFIRMAR: ', true) !== 'CONFIRMAR') throw new Error('F5C_CANCELADO');
    if (controller.signal.aborted) throw new Error('F5C_CANCELADO');
    await check(false);
    mutationStarted=true;
    const {error} = await adminClient.auth.admin.updateUserById(id, {email_confirm:true});
    if (error) throw new Error('F5C_RESULTADO_NO_CONFIRMADO');
    await check(true);
    console.log('F5C_CORREO_CONFIRMADO_PERFIL_INACTIVO_PASS');
  } catch (error) {
    console.error(error instanceof Error && /^F5C_[A-Z_]+$/.test(error.message) ? error.message : 'F5C_ERROR_DETENER_REVISAR_ESTADO');
    if (mutationStarted) console.error('F5C_CONFIRMACION_NO_REINTENTAR_CONSULTAR_ESTADO');
    process.exitCode = 1;
  } finally {
    if(hasSession && authClient){
      try {loggingOut=true;const {error}=await authClient.auth.signOut({scope:'local'});if(error)throw error;console.log('F5C_ADMIN_LOGOUT_LOCAL_PASS')}
      catch {console.error('F5C_ADMIN_LOGOUT_NO_CONFIRMADO');process.exitCode=1}
    }
    secret = undefined; adminClient = undefined; authClient = undefined; close();
    process.removeListener('SIGINT', onSignal); process.removeListener('SIGTERM', onSignal);
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await confirmarCorreo();

