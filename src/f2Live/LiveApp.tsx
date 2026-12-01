import {useState} from 'react';
import {BrowserRouter, Route, Routes} from 'react-router-dom';
import {AuthProvider,useAuth} from '../features/auth';
import {ForgotPasswordPage,LoginPage,PasswordResetRoute} from '../features/routing/pages';
import {Net09ReadCandidate} from '../t1ReadLocal/Net09ReadCandidate';
import {P07T1ReadCandidate} from '../features/warehouseT2/P07T1ReadCandidate';
import {R7DispatchHeader} from '../features/warehouseT2/WarehouseT2R7Presentation';
import {SalesRead} from './SalesRead';

type View='t1'|'sales'|'sheet'|'dispatch'|'weighing';
export function Session(){
 const {loading,status,user,role,signOut,error}=useAuth();
 const [view,setView]=useState<View|null>(null);
 const [logoutError,setLogoutError]=useState(false);
 if(loading)return <main role="status" className="p-6">Cargando sesión…</main>;
 if(status==='anonymous')return <LoginPage/>;
 if(status!=='authenticated'||!user||!role)return <main className="p-6" role="alert"><p>La sesión o el perfil no están habilitados para esta aplicación. {error?.message}</p><button type="button" onClick={()=>void signOut().catch(()=>setLogoutError(true))}>Cerrar sesión</button>{logoutError&&<p>No se pudo confirmar el cierre de sesión. Contacte a soporte.</p>}</main>;
 const t1=['net09_viewer','administrator','t1_programmer'].includes(role);
 const sales=['administrator','buyer'].includes(role);
 const operations=role==='administrator';
 const allowed:View[]=[...(t1?['t1' as const]:[]),...(sales?['sales' as const]:[]),...(operations?['sheet' as const,'dispatch' as const,'weighing' as const]:[])];
 const active=view&&allowed.includes(view)?view:allowed[0];
 const labels:Record<View,string>={t1:'Compras y rutas T1',sales:'Pedidos de venta',sheet:'Hoja de despacho',dispatch:'Tablero de despacho',weighing:'Pesadas'};
 return <div className="warehouse-t2-qa min-h-screen"><header className="bg-amber-100 px-4 py-2 text-sm text-amber-950"><strong>Aveliza · Fase 2</strong> · Evaluación preoperativa · Solo lectura <span className="float-right">{user.name} <button className="ml-2 underline" onClick={()=>void signOut().catch(()=>setLogoutError(true))}>Cerrar sesión</button></span></header>{logoutError&&<p role="alert">No se pudo confirmar el cierre de sesión. Contacte a soporte.</p>}<main className="space-y-3 p-3 sm:p-4 md:p-6"><header className="rounded-xl border border-zinc-300 bg-white p-3"><h1 className="text-lg font-bold">Almacén / Pesadas T2</h1><p className="text-sm">Consulta de fuentes autorizadas; las operaciones comerciales no se modifican.</p></header>{allowed.length>0?<><nav aria-label="Vistas de Fase 2" className="flex gap-1 overflow-x-auto rounded-xl border border-zinc-300 bg-white p-2">{allowed.map(id=><button key={id} type="button" aria-pressed={active===id} onClick={()=>setView(id)} className={'min-h-10 shrink-0 rounded-lg border px-3 text-sm font-bold '+(active===id?'border-cyan-800 bg-cyan-800 text-white':'border-zinc-300 bg-white text-zinc-900')}>{labels[id]}</button>)}</nav><section key={user.id+role} className="rounded-xl border border-zinc-300 bg-white p-4 text-zinc-900">{active==='t1'&&(role==='net09_viewer'?<Net09ReadCandidate actor={user.id} role={role}/>:<P07T1ReadCandidate actor={user.id} role={role}/>)}{active==='sales'&&<SalesRead actor={user.id}/>} {active==='dispatch'&&<R7DispatchHeader description="El contrato de despacho real aún no está disponible." status="Sin datos operativos conectados"/>}{active==='sheet'&&<><h2 className="font-bold">Hoja de despacho</h2><p>La fuente real y su contrato de lectura aún no están disponibles.</p></>}{active==='weighing'&&<><h2 className="font-bold">Pesadas</h2><p>La fuente de pesadas y el contexto operativo aún no están disponibles.</p></>}</section></>:<p role="alert">Su perfil no tiene vistas Fase 2 habilitadas. Contacte a TI.</p>}</main></div>;
}
export default function LiveApp(){return <BrowserRouter><AuthProvider><Routes><Route path="/forgot-password" element={<ForgotPasswordPage/>}/><Route path="/reset-password" element={<PasswordResetRoute/>}/><Route path="*" element={<Session/>}/></Routes></AuthProvider></BrowserRouter>;}
