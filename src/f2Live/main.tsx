import {Component, Suspense, lazy, type ReactNode} from 'react';
import {createRoot} from 'react-dom/client';
import '../qaDemo/style.css';

class ErrorBoundary extends Component<{children:ReactNode},{failed:boolean}> {
 declare readonly props: {children:ReactNode};
 state={failed:false};
 static getDerivedStateFromError(){return {failed:true};}
 render(){return this.state.failed ? <main role="alert" style={{padding:'2rem'}}>No fue posible iniciar Aveliza. Recargue la página y, si persiste, contacte a soporte.</main> : this.props.children;}
}
const LiveApp=lazy(()=>import('./LiveApp'));
const configured=import.meta.env.VITE_AUTH_MODE==='supabase' && import.meta.env.VITE_QA_MODE!=='true'
 && import.meta.env.VITE_SUPABASE_URL?.replace(/\/$/,'')==='https://tvwjtuotawpamkgtiote.supabase.co'
 && /^sb_publishable_[A-Za-z0-9_-]+$/.test(import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? '');
const root=document.getElementById('root');
if(root) createRoot(root).render(configured ? <ErrorBoundary><Suspense fallback={<main role="status">Cargando Aveliza…</main>}><LiveApp/></Suspense></ErrorBoundary> : <main role="alert">La configuración de conexión no está disponible. Contacte a soporte.</main>);
