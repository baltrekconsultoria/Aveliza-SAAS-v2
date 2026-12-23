/**
 * AVZ-PES-03 · lista flotante del camión confirmado para que el pesador dicte la carga sin salir de Pesadas.
 * Lee las asignaciones confirmadas de la jornada (las mismas de la estación); no planifica ni guarda nada.
 */
import {useState} from 'react';
import {warehouseT2QaCrateTypes} from '../features/warehouseT2/warehouseT2QaCrateTypes';
import type {EvaluationCapture} from '../features/warehouseT2/WarehouseT2ConnectedSimulation';
import type {BoardPlan} from './WeighingBoard';

const button='min-h-11 rounded border border-zinc-500 bg-white px-3 text-sm font-bold text-zinc-950 disabled:opacity-40';
const kg=(n:number)=>n.toFixed(1);
export type LineProgress={planned:number;weighed:number;pending:number;excess:number;net:number;count:number};
export function progressOf(plans:readonly BoardPlan[],captures:readonly EvaluationCapture[],annulled:ReadonlySet<string>):LineProgress{
 return plans.reduce((total,plan)=>{
  const own=captures.filter(c=>c.assignmentId===plan.id&&!annulled.has(c.id)),weighed=own.reduce((n,c)=>n+c.crates,0);
  return {planned:total.planned+plan.crates,weighed:total.weighed+weighed,pending:total.pending+Math.max(0,plan.crates-weighed),excess:total.excess+Math.max(0,weighed-plan.crates),net:total.net+own.reduce((n,c)=>n+c.net,0),count:total.count+own.length};
 },{planned:0,weighed:0,pending:0,excess:0,net:0,count:0});
}
const sexText=(p:BoardPlan)=>p.male===null&&p.female===null?'Sexo no informado':[p.male?'Macho '+p.male+' jaba(s)':'',p.female?'Hembra '+p.female+' jaba(s)':'',p.crates-(p.male??0)-(p.female??0)>0&&(p.male||p.female)?'Sin sexo '+(p.crates-(p.male??0)-(p.female??0))+' jaba(s)':''].filter(Boolean).join(' · ')||'Sin sexo declarado';
const unitText=(p:BoardPlan)=>{const u=p.units;if(!u)return '';return [u.m?'M '+u.m:'',u.h?'H '+u.h:'',u.s?'Cant. '+u.s:''].filter(Boolean).join(' · ');};
function Bar({value}:{value:LineProgress}){
 return <span className="block"><span className="block h-2 overflow-hidden rounded bg-zinc-300"><span className={'block h-full '+(value.excess?'bg-amber-500':'bg-emerald-600')} style={{width:(value.planned?Math.min(100,value.weighed/value.planned*100):0)+'%'}}/></span>
  <span className="block text-sm">Programado <b>{value.planned}</b> · Pesado <b>{value.weighed}</b> · Pendiente <b>{value.pending}</b>{value.excess>0&&<span className="font-bold text-amber-800"> · Exceso {value.excess}</span>}</span></span>;
}

export function TruckLoadPanel({truck,departure,plans,captures,annulled,selectedPlan,onPick,onClose}:{key?:string;truck:string;departure:number|undefined;plans:readonly BoardPlan[];captures:readonly EvaluationCapture[];annulled:ReadonlySet<string>;selectedPlan:string|null;onPick:(planId:string)=>void;onClose:()=>void}){
 const own=plans.filter(p=>p.trailer===truck).sort((a,b)=>(a.delivery??0)-(b.delivery??0));
 const clientKey=(p:BoardPlan)=>p.orderId?p.orderId:p.customer+'|'+p.order;
 const clients=[...new Set(own.map(clientKey))].map(key=>({key,lines:own.filter(p=>clientKey(p)===key)}));
 const [client,setClient]=useState('');
 const open=clients.find(c=>c.key===client);
 return <div role="dialog" aria-label={'Lista de carga de '+truck} data-f2-truck-list={truck} className="f2-light fixed bottom-2 right-2 top-2 z-40 flex w-[min(36rem,calc(100vw-1rem))] flex-col rounded-lg border-4 border-blue-700 bg-white text-zinc-950 shadow-2xl">
  <div className="flex items-center gap-2 border-b border-zinc-300 p-2">
   {open&&<button type="button" className={button} onClick={()=>setClient('')}>◀ Clientes</button>}
   <div className="mr-auto"><b className="block text-lg leading-tight">{truck}{departure?' · salida '+departure:''}</b><span className="text-xs">Camión confirmado · {clients.length} cliente(s) en orden de entrega</span></div>
   <button type="button" className={button} onClick={onClose}>Cerrar lista</button>
  </div>
  <div className="min-h-0 flex-1 space-y-2 overflow-auto p-2">
   <Bar value={progressOf(open?open.lines:own,captures,annulled)}/>
   {!open&&clients.map((c,i)=>{const value=progressOf(c.lines,captures,annulled);return <button key={c.key} type="button" data-f2-client={c.key} className="block w-full rounded border-2 border-zinc-400 bg-white p-2 text-left text-zinc-950" onClick={()=>setClient(c.key)}>
     <span className="flex items-start gap-2"><b className="mr-auto text-lg uppercase leading-tight">{i+1}. {c.lines[0].customer}</b><b className={'rounded px-2 text-lg '+(value.pending?'bg-amber-100':'bg-emerald-100')}>{value.pending?value.pending+' pend.':'Completo'}</b></span>
     <span className="block text-xs">{c.lines[0].order} · {c.lines.length} línea(s){c.lines[0].zone?' · '+c.lines[0].zone:''}</span>
     <Bar value={value}/></button>;})}
   {!clients.length&&<p className="text-sm">Este camión no tiene asignaciones confirmadas.</p>}
   {open&&<><p className="text-lg font-bold uppercase">{open.lines[0].customer} <span className="text-sm font-normal normal-case">· {open.lines[0].order}</span></p>
    {open.lines.map(line=>{const value=progressOf([line],captures,annulled),tare=warehouseT2QaCrateTypes.find(t=>t.code===line.crate)?.tareKg;
     return <article key={line.id} data-f2-load-line={line.id} className={'rounded border-2 p-2 '+(selectedPlan===line.id?'border-cyan-700 bg-cyan-50':'border-zinc-400')}>
      <p className="text-base font-bold uppercase">{line.product} <span className="font-normal normal-case">· {line.supplier??'Proveedor no informado'}</span></p>
      <p className="text-2xl font-bold">{line.crates} jaba(s) <span className="text-base font-semibold">{sexText(line)}</span></p>
      {unitText(line)&&<p className="text-sm">En unidades: {unitText(line)}</p>}
      <dl className="grid grid-cols-2 gap-x-2 text-sm"><div><dt className="inline">Envase: </dt><dd className="inline font-bold">{line.crate||'sin definir, elíjalo al pesar'}{tare!==undefined&&line.crate?' · tara '+tare+' kg':''}</dd></div><div><dt className="inline">Densidad: </dt><dd className="inline font-bold">{line.perCrate?line.perCrate+' aves por jaba':'no informada'}</dd></div></dl>
      <Bar value={value}/>
      {value.count>0&&<p className="text-xs">{value.count} pesada(s) · neto {kg(value.net)} kg</p>}
      <button type="button" className={button+' mt-1 w-full bg-sky-100'} onClick={()=>{onPick(line.id);onClose();}}>Pesar esta línea</button>
      <details data-f2-adjustment className="mt-1 text-sm"><summary className="min-h-9 cursor-pointer font-semibold">Ajuste de carga y conciliación</summary>
       <p>Planificación original: <b>{line.crates}</b> · pesado: <b>{value.weighed}</b> · diferencia: <b>{value.weighed-line.crates}</b></p>
       <p className="text-xs">El camión confirmado no se modifica desde aquí. El ajuste de cantidad con motivo se habilitará cuando esté instalado su contrato en el servidor.</p>
       <button type="button" className={button} disabled>Solicitar ajuste (aún no disponible)</button></details>
     </article>;})}</>}
  </div>
 </div>;
}
