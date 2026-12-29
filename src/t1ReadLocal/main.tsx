import {lazy,StrictMode,Suspense} from 'react';
import {createRoot} from 'react-dom/client';
import {BrowserRouter} from 'react-router-dom';
import {AuthProvider,useAuth} from '../features/auth';
import {LoginPage} from '../features/routing/pages';
import './style.css';

const enabled=import.meta.env.VITE_AUTH_MODE==='supabase' && import.meta.env.VITE_QA_MODE!=='true'
 && import.meta.env.VITE_ENABLE_T1_PURCHASE_READ==='true' && import.meta.env.VITE_ENABLE_NET09_MINIMAL_READ==='true' && import.meta.env.VITE_ENABLE_T2_PRODUCTIVE_RPC!=='true'
 && import.meta.env.VITE_ENABLE_WAREHOUSE_T2_PREVIEW!=='true'
 && import.meta.env.VITE_SUPABASE_URL?.replace(/\/$/,'')==='https://tvwjtuotawpamkgtiote.supabase.co'
 && /^sb_publishable_[A-Za-z0-9_-]+$/.test(import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? '');
const Panel=lazy(()=>import('./panel').then(x=>({default:x.T1IsolatedPanel})));
function Surface(){
 const {loading,status,user,role,signOut}=useAuth();
 if(loading)return <main role="status">Cargando sesión…</main>;
 if(status==='anonymous')return <LoginPage/>;
 if(status!=='authenticated'||!user||role!=='net09_viewer')return <main role="alert"><p>Perfil no autorizado o sesión no disponible.</p><button type="button" onClick={()=>void signOut()}>Cerrar sesión</button></main>;
 return <Suspense fallback={<main role="status">Cargando consulta…</main>}><Panel actor={user.id} role={role}/></Suspense>;
}
createRoot(document.getElementById('root')!).render(enabled?<StrictMode><BrowserRouter><AuthProvider><Surface/></AuthProvider></BrowserRouter></StrictMode>:<main role="status">Lectura T1 deshabilitada.</main>);
