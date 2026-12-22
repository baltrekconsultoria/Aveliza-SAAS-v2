import {Fragment,useState} from 'react';
import {ConnectedDeliveryApp} from '../features/driverRepartoT2/mobile/ConnectedDeliveryApp';
import type {Rpc} from '../features/driverRepartoT2/mobile/serverTransport';
import {openIdbStore} from '../features/driverRepartoT2/mobile/store';
import {supabase} from '../lib/supabase';
import './delivery.css';

/**
 * AVZ-ENTREGA-02 · acceso del chofer desde la aplicación. Usa la sesión ya iniciada; quién ve una ruta lo decide el
 * servidor (vínculo chofer–usuario y carga acreditada como QA sintético). La operación productiva sigue cerrada.
 */
const rpc=((name:string,args:Record<string,unknown>)=>(supabase.rpc as unknown as Rpc).call(supabase,name,args)) as Rpc;
const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Lima'}).format(new Date());

export default function DeliveryAccess({userId,name,onSignOut}:{userId:string;name:string;onSignOut:()=>Promise<unknown>}){
 const [day,setDay]=useState(today),[logoutError,setLogoutError]=useState(false);
 // Contenedor claro propio: fuera de las vistas claras la paleta de la aplicación es la oscura.
 return <div className="f2-delivery-access min-h-screen"><main className="mx-auto max-w-[430px] space-y-2 p-2 text-zinc-900">
  <p className="flex items-center justify-between gap-2 rounded bg-amber-100 px-3 py-2 text-sm"><span><b>Aveliza · Reparto</b> · evaluación · {name}</span><button type="button" className="underline" onClick={()=>void onSignOut().catch(()=>setLogoutError(true))}>Cerrar sesión</button></p>
  {logoutError&&<p role="alert">No se pudo confirmar el cierre de sesión. Contacte a soporte.</p>}
  <label className="block text-sm">Jornada <input type="date" aria-label="Jornada de reparto" className="min-h-10 rounded border px-2" value={day} onChange={e=>e.target.value&&setDay(e.target.value)}/></label>
  <Fragment key={day}><ConnectedDeliveryApp userId={userId} day={day} rpc={rpc} openStore={openIdbStore}/></Fragment>
 </main></div>;
}
