import {lazy,Suspense,useState} from 'react';
import {BrowserRouter, Route, Routes} from 'react-router-dom';
import {AuthProvider,useAuth} from '../features/auth';
import {ForgotPasswordPage,LoginPage,PasswordResetRoute} from '../features/routing/pages';
import type {PurchaseRow} from '../features/warehouseT2/intF035PurchaseTypes';
import {SalesWorkspace} from './SalesWorkspace';
import {T2Masters} from './T2Masters';
import {visibilityFor,type View} from './navigationVisibility';
import './dispatchWorkspace.css';

// AVZ-ENTREGA-02: apagado por defecto. Sin el indicador, el reparto ni se incluye en el paquete.
const DeliveryAccess=import.meta.env.VITE_F2_DELIVERY==='true'?lazy(()=>import('./DeliveryAccess')):null;

function AuthorizedWorkspace({actor,name,role}:{actor:string;name:string;role:string}){
 const {signOut}=useAuth();const [showMasters,setShowMasters]=useState(false);const [view,setView]=useState<View|null>('dispatch'),[routeRows,setRouteRows]=useState<PurchaseRow[]>([]),[logoutError,setLogoutError]=useState(false);
 const {t1,sales,operations,allowed,primary,secondary}=visibilityFor(role);
 const active=view&&allowed.includes(view)?view:allowed[0];
 const labels:Record<View,string>={t1:'Compras y rutas T1',sales:'Pedidos de venta',assignment:'Asignación de jabas',sheet:'Hoja de despacho',dispatch:'Asignación de pedidos',weighing:'Pesadas',stock:'Almacén y stock',purchases:'Tráileres programados',grid:'Grilla de ventas'};
 return <div className="warehouse-t2-qa min-h-screen"><header className="bg-amber-100 px-4 py-2 text-sm text-amber-950"><strong>Aveliza · Fase 2</strong> · Evaluación preoperativa · Cambios en sesión <span className="float-right">{name} <button className="ml-2 underline" onClick={()=>void signOut().catch(()=>setLogoutError(true))}>Cerrar sesión</button></span></header>{logoutError&&<p role="alert">No se pudo confirmar el cierre de sesión. Contacte a soporte.</p>}<main className="space-y-3 p-3 sm:p-4 md:p-6"><header className="rounded-xl border border-zinc-300 bg-white p-3"><h1 className="text-lg font-bold">Almacén / Pesadas T2</h1><p className="text-sm">Consulta de fuentes autorizadas; las operaciones comerciales no se modifican.</p></header>{allowed.length>0?<><nav aria-label="Vistas de Fase 2" className="flex gap-1 overflow-x-auto rounded-xl border border-zinc-300 bg-white p-2">{primary.map(id=><button key={id} type="button" aria-pressed={!showMasters&&active===id} onClick={()=>{setShowMasters(false);setView(id)}} className={'min-h-10 shrink-0 rounded-lg border px-3 text-sm font-bold '+(!showMasters&&active===id?'border-cyan-800 bg-cyan-800 text-white':'border-zinc-300 bg-white text-zinc-900')}>{labels[id]}</button>)}{role==='administrator'&&import.meta.env.VITE_F2_T2_MASTERS==='true'&&<button type="button" className="min-h-10 shrink-0 rounded-lg border px-3 text-sm font-bold" aria-pressed={showMasters} onClick={()=>setShowMasters(true)}>Maestros T2</button>}{secondary.length>0&&<details className="f2-live-tools"><summary>Herramientas de consulta</summary><div>{secondary.map(id=><button key={id} type="button" aria-pressed={!showMasters&&active===id} onClick={()=>{setShowMasters(false);setView(id)}} className={'min-h-10 rounded-lg border px-3 text-sm font-bold '+(!showMasters&&active===id?'border-cyan-800 bg-cyan-800 text-white':'border-zinc-300 bg-white text-zinc-900')}>{labels[id]}</button>)}</div></details>}</nav><section className="f2-live-content rounded-xl border border-zinc-300 bg-white p-4 text-zinc-900">{showMasters&&role==='administrator'&&import.meta.env.VITE_F2_T2_MASTERS==='true'&&<T2Masters/>}<div hidden={showMasters||active!=='t1'}>{t1&&<p role='status'>La herramienta general de rutas está fuera del alcance de esta evaluación. Consulte el contexto de la jornada en Gestión.</p>}</div>{sales&&<div className="f2-live-sales-shell" hidden={showMasters||active==='t1'}><SalesWorkspace physicalScale={import.meta.env.VITE_F2_PHYSICAL_SCALE==='1'} captureAnnulment={import.meta.env.VITE_F2_CAPTURE_ANNULMENT==='1'} actor={actor} role={role} view={active==='t1'?'inactive':active} canPlan={operations} onNavigate={setView} routeRows={routeRows}/></div>}</section></>:<p role="alert">Su perfil no tiene vistas Fase 2 habilitadas. Contacte a TI.</p>}</main></div>;
}
export function Session(){const {loading,status,user,role,signOut,error}=useAuth();const [logoutError,setLogoutError]=useState(false);
 if(loading)return <main role="status" className="p-6">Cargando sesión…</main>;
 if(status==='anonymous')return <LoginPage/>;
 if(status!=='authenticated'||!user||!role)return <main className="p-6" role="alert"><p>La sesión o el perfil no están habilitados para esta aplicación. {error?.message}</p><button type="button" onClick={()=>void signOut().catch(()=>setLogoutError(true))}>Cerrar sesión</button>{logoutError&&<p>No se pudo confirmar el cierre de sesión. Contacte a soporte.</p>}</main>;
 if(DeliveryAccess&&role==='driver')return <Suspense fallback={<p role="status" className="p-6">Cargando reparto…</p>}><DeliveryAccess key={user.id} userId={user.id} name={user.name} onSignOut={signOut}/></Suspense>;
 return <div key={user.id+role}><AuthorizedWorkspace actor={user.id} name={user.name} role={role}/></div>;
}
export default function LiveApp(){return <BrowserRouter><AuthProvider><Routes><Route path="/forgot-password" element={<ForgotPasswordPage/>}/><Route path="/reset-password" element={<PasswordResetRoute/>}/><Route path="*" element={<Session/>}/></Routes></AuthProvider></BrowserRouter>;}
