/** Columna derecha de Pesadas: origen T1 arriba y destino T2 abajo, a la vista a la vez. Solo lee lo ya cargado; no consulta. */
import {describeMix,shortProduct} from './LoadAdjustments';
import {originKind,type SupplyRow} from './originPrefill';
import {goalOf} from './TruckLoadPanel';
import type {BoardPlan} from './WeighingBoard';

export type StationOrigin={id:string;assignmentId:string;rowId:string;product:string;label:string};
export type StationDriver={drivers:readonly {id:string;name:string}[];selected:string;onSelect:(driverId:string)=>void;closedName:string|null;plate:string|null;suggested:string;error:string};
const th='border border-zinc-300 px-1 font-semibold';
const td='border border-zinc-200 px-1';
const action='min-h-11 touch-manipulation rounded border border-zinc-500 bg-white px-2 text-sm font-bold text-zinc-950 disabled:opacity-40';
export const sameRow=(row:SupplyRow,origin:{rowId:string;product:string})=>row.id===origin.rowId&&row.product===origin.product;

export function OriginPanel({supply,origins,selected,browsed,onBrowse,plan,linkable,busy,onLink,locked}:{supply:readonly SupplyRow[];origins:readonly StationOrigin[];selected:StationOrigin|undefined;browsed:string;onBrowse:(key:string,row:SupplyRow)=>void;
 plan:BoardPlan|undefined;linkable:number;busy:boolean;onLink?:(row:SupplyRow)=>void;locked:boolean}){
 const keyOf=(r:SupplyRow)=>r.id+'|'+r.product;
 const own=supply.find(r=>keyOf(r)===browsed),linked=own&&origins.find(o=>sameRow(own,o));
 return <section data-f2-origin aria-label="Origen de abastecimiento T1" className="rounded border-2 border-emerald-700 bg-white p-1">
  <p className="flex flex-wrap items-center justify-between gap-1 text-xs"><b className="text-sm">ORIGEN · abastecimiento T1</b><span>{supply.length} línea(s)</span></p>
  <div className="max-h-24 overflow-auto [@media(min-height:1000px)]:max-h-56"><table className="w-full border-collapse text-xs"><thead className="sticky top-0 bg-zinc-100"><tr>{['Cód','Placa','Proveedor','Producto','Jabas','Ave/j','Envase'].map(h=><th key={h} className={th}>{h}</th>)}</tr></thead>
   <tbody>{supply.map((r,i)=>{const active=!!selected&&sameRow(r,selected),mine=origins.some(o=>sameRow(r,o)),kind=originKind(r.product);
    return <tr key={keyOf(r)} data-f2-origin-row={r.id} aria-selected={active} tabIndex={0} onClick={()=>onBrowse(keyOf(r),r)} onKeyDown={e=>{if(e.key==='Enter')onBrowse(keyOf(r),r);}} className={'h-10 cursor-pointer '+(active?'bg-blue-600 text-white':browsed===keyOf(r)?'bg-amber-100':mine?'bg-emerald-50':'')}>
     <td className={td}>{i+1}</td><td className={td+' font-bold'}>{r.plate??r.trailer??'—'}</td><td className={td}>{r.supplier}</td><td className={td}>{(kind==='M'||kind==='H'?kind+' · ':'')+shortProduct(r.product)}</td><td className={td}>{r.crates??'—'}</td><td className={td}>{r.density||'—'}</td><td className={td}>{describeMix(r.mix??[])}</td></tr>;})}
    {!supply.length&&<tr><td className={td} colSpan={7}>Sin rutas consultadas.</td></tr>}</tbody></table></div>
  {selected?<p data-f2-origin-selected className="truncate text-xs font-bold text-blue-900">Seleccionado: {selected.label}</p>:<p className="text-xs text-zinc-600">Sin origen seleccionado para este pedido.</p>}
  {own&&!linked&&plan&&onLink&&(locked?<p className="text-xs font-semibold text-amber-900">Este pedido ya tiene pesadas: sus orígenes no se cambian desde aquí.</p>
   :linkable>0?<button type="button" className={action+' w-full border-emerald-800 bg-emerald-100'} disabled={busy} onClick={()=>onLink(own)}>{busy?'Verificando destino…':'Usar como origen de '+plan.customer+' ('+linkable+' jabas)'}</button>
   :<p className="text-xs font-semibold text-amber-900">No quedan jabas de esa línea o del pedido por vincular.</p>)}
 </section>;
}

/** Orden de carga sugerido: se carga primero lo que se entrega al final. No cambia la ruta ni el pedido. */
export function loadingRank(plans:readonly BoardPlan[],truck:string):ReadonlyMap<string,number>{
 const own=plans.filter(p=>p.trailer===truck&&p.delivery!==undefined).sort((a,b)=>b.delivery!-a.delivery!);
 const stops=[...new Set(own.map(p=>p.delivery!))];
 return new Map(own.map(p=>[p.id,stops.indexOf(p.delivery!)+1]));
}
export function DestinationPanel({plans,trucks,truck,onTruck,weighed,selectedPlan,onPick,listOpen,onList,driver,unavailable,onClients,onAdditional}:{plans:readonly BoardPlan[];trucks:readonly string[];truck:string;onTruck:(t:string)=>void;
 weighed:(planId:string)=>number;selectedPlan:string|undefined;onPick:(planId:string)=>void;listOpen:boolean;onList:()=>void;driver?:StationDriver;unavailable?:Readonly<Record<string,string>>;onClients:()=>void;onAdditional?:()=>void}){
 const rank=loadingRank(plans,truck),own=plans.filter(p=>p.trailer===truck).sort((a,b)=>(rank.get(a.id)??99)-(rank.get(b.id)??99));
 return <section data-f2-destination aria-label="Destino: camión T2" className="rounded border-2 border-blue-700 bg-white p-1">
  <div data-f2-truck-picker className="flex items-center gap-1"><b className="text-sm">DESTINO</b><select aria-label="Camión confirmado" className="min-h-12 min-w-0 flex-[3] rounded border-2 border-blue-700 bg-white px-1 text-base font-bold" value={truck} disabled={!trucks.length} onChange={e=>onTruck(e.target.value)}>{!trucks.length&&<option value="">Sin camiones confirmados</option>}{trucks.map(t=><option key={t} value={t}>{t} · {plans.filter(x=>x.trailer===t).reduce((n,x)=>n+goalOf(x),0)} jabas</option>)}</select>
   {driver&&truck&&!driver.closedName&&<select aria-label={'Chofer asociado a '+truck} className={'min-h-12 min-w-0 flex-[2] rounded border-2 px-1 text-sm font-semibold '+(driver.selected?'border-sky-700 bg-sky-50':'border-amber-500 bg-amber-50')} value={driver.selected} onChange={e=>driver.onSelect(e.target.value)}><option value="">Chofer: sin elegir</option>{driver.drivers.map(d=><option key={d.id} value={d.id}>{d.name}{d.id===driver.suggested?' · asignado al vehículo':''}</option>)}</select>}
   <button type="button" className="min-h-12 rounded bg-blue-700 px-4 text-lg font-bold text-white disabled:opacity-40" disabled={!truck} aria-expanded={listOpen} onClick={onList}>LISTA</button></div>
  {driver&&truck&&<p data-f2-truck-driver className="truncate text-xs">Vehículo <b>{driver.plate??'sin vehículo del maestro'}</b> · {driver.closedName?<b className="text-emerald-800">Chofer {driver.closedName}, confirmado en el cierre</b>:driver.selected?<span>chofer elegido: se confirma al cerrar la carga</span>:<span className="font-bold text-amber-800">falta el chofer para cerrar la carga</span>}{driver.error&&<b role="alert" className="text-red-800"> · {driver.error}</b>}</p>}
  <div className="mt-1 max-h-28 space-y-1 overflow-auto [@media(min-height:1000px)]:max-h-60" data-f2-truck-orders>{own.map(p=>{const done=weighed(p.id),goal=goalOf(p),pending=Math.max(0,goal-done);
    return <button key={p.id} type="button" aria-pressed={selectedPlan===p.id} className={'flex min-h-11 w-full items-center gap-2 rounded border px-2 text-left text-xs text-zinc-950 '+(selectedPlan===p.id?'border-cyan-700 bg-cyan-200':'border-zinc-300 bg-white')} onClick={()=>onPick(p.id)}>
     {rank.has(p.id)&&<span className="shrink-0 rounded bg-zinc-900 px-1 text-center text-[10px] font-bold text-white">Carga {rank.get(p.id)}º<br/>Entrega {p.delivery}º</span>}
     <span className="min-w-0 flex-1"><b className="block truncate text-sm uppercase">{p.customer}</b><span className="block truncate">{shortProduct(p.product)}{p.crate?' · '+p.crate:''}{unavailable?.[p.id]?' · SIN DISPONIBILIDAD':''}</span></span>
     <span className="shrink-0 text-right"><b className="text-base">{done}/{goal}</b><span className={'block rounded px-1 font-bold '+(pending?'bg-amber-100':'bg-emerald-100')}>{pending?pending+' pend.':done>goal?'+'+(done-goal):'Completo'}</span></span></button>;})}
   {!own.length&&<p className="p-1 text-xs">{truck?'Este camión no tiene asignaciones confirmadas.':'No hay camiones confirmados.'}</p>}</div>
  <div className="mt-1 flex gap-1"><button type="button" className={action+' flex-1'} onClick={onClients}>CLIENTES</button>
   {onAdditional&&<button type="button" className={action+' flex-1 !border-violet-800 !bg-violet-700 !text-white'} onClick={onAdditional}>PEDIDO ADICIONAL</button>}</div>
 </section>;
}
