// Preparación para operador autorizado; solo una identidad, no usar en navegador.
import {createClient} from '@supabase/supabase-js';
import {pathToFileURL} from 'node:url';
import {terminalInput} from './net09F5cProfile.mjs';

export async function confirmarCorreo({input = terminalInput(), makeClient = createClient} = {}) {
  const {ask, close, cancel} = input;
  const controller = new AbortController();
  const onSignal = () => { controller.abort(); cancel?.(); };
  process.once('SIGINT', onSignal); process.once('SIGTERM', onSignal);
  let key, client;
  try {
    console.log('No continuar sin autorización específica y control del alias acreditado.');
    key = await ask('[1/5] Clave administrativa del proyecto (oculta): ');
    if (!key || !(/^(sb_secret_[A-Za-z0-9_-]+|eyJ[A-Za-z0-9_.-]+)$/.test(key))) throw new Error('F5C_CLAVE_INVALIDA');
    const id = await ask('[2/5] UUID de la identidad existente (oculto): ');
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) throw new Error('F5C_UUID_INVALIDO');
    const email = await ask('[3/5] Correo del alias acreditado (oculto): ');
    if (!email || !email.includes('@')) throw new Error('F5C_CORREO_INVALIDO');
    if (await ask('[4/5] Con autorización y control del alias acreditados escriba ACREDITADO: ', true) !== 'ACREDITADO') throw new Error('F5C_CANCELADO');
    client = makeClient('https://tvwjtuotawpamkgtiote.supabase.co', key, {auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},global:{fetch:(url, options) => fetch(url, {...options,signal:controller.signal,redirect:'error'})}});
    async function check(confirmed) {
      const {data, error} = await client.auth.admin.getUserById(id);
      if (error || !data?.user || data.user.id !== id || data.user.email?.toLowerCase() !== email.toLowerCase() || data.user.last_sign_in_at != null || Boolean(data.user.email_confirmed_at) !== confirmed) throw new Error('F5C_IDENTIDAD_NO_CONFORME');
      const result = await client.from('profiles').select('role,is_active').eq('id', id).maybeSingle();
      if (result.error || !result.data || result.data.role !== null || result.data.is_active !== false) throw new Error('F5C_PERFIL_NO_CONFORME');
    }
    await check(false);
    console.log('F5C_CONFIRMACION_PREFLIGHT_PASS');
    if (await ask('[5/5] Para confirmar solo este correo escriba CONFIRMAR: ', true) !== 'CONFIRMAR') throw new Error('F5C_CANCELADO');
    if (controller.signal.aborted) throw new Error('F5C_CANCELADO');
    const {error} = await client.auth.admin.updateUserById(id, {email_confirm:true});
    if (error) throw new Error('F5C_RESULTADO_NO_CONFIRMADO');
    await check(true);
    console.log('F5C_CORREO_CONFIRMADO_PERFIL_INACTIVO_PASS');
  } catch (error) {
    console.error(error instanceof Error && /^F5C_[A-Z_]+$/.test(error.message) ? error.message : 'F5C_ERROR_DETENER_REVISAR_ESTADO');
    process.exitCode = 1;
  } finally {
    key = undefined; client = undefined; close();
    process.removeListener('SIGINT', onSignal); process.removeListener('SIGTERM', onSignal);
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await confirmarCorreo();

