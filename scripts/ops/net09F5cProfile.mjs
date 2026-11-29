// Operador local: Auth real, secretos y UUID solo en memoria. No usar claves service_role.
import readline from 'node:readline';
import {randomUUID} from 'node:crypto';

if (!process.stdin.isTTY || !process.stdout.isTTY) throw new Error('F5C_REQUIERE_TERMINAL_INTERACTIVA');
const rl = readline.createInterface({input: process.stdin, output: process.stdout, terminal: true});
rl._writeToOutput = () => {};
const ask = prompt => new Promise(resolve => { process.stdout.write(prompt); rl.question('', answer => { process.stdout.write('\n'); resolve(answer.trim()); }); });
const base = 'https://tvwjtuotawpamkgtiote.supabase.co';
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
let token, key;
try {
  key = await ask('Clave publicable del proyecto (entrada oculta): ');
  if (!/^sb_publishable_[A-Za-z0-9_-]+$/.test(key)) throw new Error('F5C_CLAVE_PUBLICABLE_INVALIDA');
  const email = await ask('Correo del administrador activo (entrada oculta): ');
  const password = await ask('Contraseña del administrador (entrada oculta): ');
  const target = await ask('UUID del perfil nuevo autorizado (entrada oculta): ');
  if (!email || !password || !uuid.test(target)) throw new Error('F5C_DATOS_INVALIDOS');
  if ((await ask('Confirme identidad nueva y aprobada: escriba NUEVA (entrada oculta): ')) !== 'NUEVA') throw new Error('F5C_IDENTITY_NOT_CONFIRMED');
  const login = await fetch(`${base}/auth/v1/token?grant_type=password`, {method:'POST', redirect:'error', headers:{apikey:key,'Content-Type':'application/json'}, body:JSON.stringify({email,password})});
  if (!login.ok) throw new Error('F5C_LOGIN_FALLO');
  const session = await login.json(); token = session.access_token;
  if (!token || !uuid.test(session.user?.id ?? '')) throw new Error('F5C_SESION_INVALIDA');
  const headers = {apikey:key, Authorization:`Bearer ${token}`, 'Content-Type':'application/json'};
  async function profile(id) {
    const res = await fetch(`${base}/rest/v1/profiles?id=eq.${id}&select=role,is_active`, {headers,redirect:'error'});
    if (!res.ok) throw new Error('F5C_LECTURA_PERFIL_FALLO');
    const rows = await res.json();
    if (!Array.isArray(rows) || rows.length !== 1) throw new Error('F5C_PERFIL_NO_UNICO');
    return rows[0];
  }
  const admin = await profile(session.user.id);
  if (admin.role !== 'administrator' || admin.is_active !== true || target === session.user.id) throw new Error('F5C_ADMIN_NO_AUTORIZADO');
  let current = await profile(target);
  if (current.role !== null || current.is_active !== false) throw new Error('F5C_PERFIL_NO_INACTIVO_SIN_ROL');
  console.log('F5C_ADMIN_Y_PERFIL_INICIAL_PASS');
  if ((await ask('Para asignar net09_viewer y activar escriba ACTIVAR (entrada oculta): ')) !== 'ACTIVAR') throw new Error('F5C_ACTIVACION_CANCELADA');
  async function rpc(name, body) {
    const res = await fetch(`${base}/rest/v1/rpc/${name}`, {method:'POST', headers,redirect:'error', body:JSON.stringify(body)});
    if (!res.ok) throw new Error('F5C_RPC_FALLO_CONSULTAR_ESTADO');
  }
  await rpc('admin_set_user_role',{target_user_id:target,new_role:'net09_viewer',correlation_id:randomUUID()});
  current = await profile(target);
  if (current.role !== 'net09_viewer' || current.is_active !== false) throw new Error('F5C_ROL_ESTADO_INESPERADO');
  console.log('F5C_ROL_DIRECTO_PASS');
  await rpc('admin_set_user_active',{target_user_id:target,active:true,correlation_id:randomUUID()});
  current = await profile(target);
  if (current.role !== 'net09_viewer' || current.is_active !== true) throw new Error('F5C_ACTIVACION_ESTADO_INESPERADO');
  console.log('F5C_PERFIL_ACTIVO_PASS');
} catch (error) {
  console.error(error instanceof Error && /^F5C_[A-Z_]+$/.test(error.message) ? error.message : 'F5C_ERROR_DETENER_Y_REVISAR_ESTADO');
  process.exitCode = 1;
} finally {
  if (token && key) {
    try {
      const logout = await fetch(`${base}/auth/v1/logout?scope=local`, {method:'POST', redirect:'error', headers:{apikey:key, Authorization:`Bearer ${token}`}});
      if (!logout.ok) throw new Error('logout failed');
      console.log('F5C_ADMIN_LOGOUT_LOCAL_PASS');
    } catch {
      console.error('F5C_ADMIN_LOGOUT_NO_CONFIRMADO');
      process.exitCode = 1;
    }
  }
  token = undefined; key = undefined; rl.close();
}

