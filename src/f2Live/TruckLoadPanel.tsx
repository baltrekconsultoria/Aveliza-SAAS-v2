/**
 * AVZ-PES-03/04 · lista flotante del camión confirmado para que el pesador dicte la carga sin salir de Pesadas.
 * Lee las asignaciones confirmadas de la jornada (las mismas de la estación); no planifica. El ajuste de carga y la
 * acreditación los registra el servidor, siempre por acción del operador.
 */
import {useState} from 'react';
import {warehouseT2QaCrateTypes} from '../features/warehouseT2/warehouseT2QaCrateTypes';
import type {EvaluationCapture} from '../features/warehouseT2/WarehouseT2ConnectedSimulation';
import {Accredit} from './CoveragePanel';
import type {AccreditReply,CoverageRow} from './coverage';
import type {DesResult} from './desContract';
import type {TargetsState} from './loadTargets';
import type {BoardPlan} from './WeighingBoard';

const button='min-h-11 rounded border border-zinc-500 bg-white px-3 text-sm font-bold text-zinc-950 disabled:opacity-40';
const kg=(n:number)=>n.toFixed(1);
const signed=(n:number)=>(n>0?'+':'')+n;
export const goalOf=(p:BoardPlan)=>p.target??p.crates;
export type LineProgress={planned:number;goal:number;weighed:number;pending:number;over:number;net:number;count:number};
export function progressOf(plans:readonly BoardPlan[],captures:readonly EvaluationCapture[],annulled:ReadonlySet<string>):LineProgress{
 return plans.reduce((total,plan)=>{
  const own=captures.filter(c=>c.assignmentId===plan.id&&!annulled.has(c.id)),weighed=own.reduce((n,c)=>n+c.crates,0),goal=goalOf(plan);
  return {planned:total.planned+plan.crates,goal:total.goal+goal,weighed:total.weighed+weighed,pending:total.pending+Math.max(0,goal-weighed),over:total.over+Math.max(0,weighed-goal),net:total.net+own.reduce((n,c)=>n+c.net,0),count:total.count+own.length};
 },{planned:0,goal:0,weighed:0,pending:0,over:0,net:0,count:0});
}
/** Contrato de ajustes visto desde la lista: estado de la lectura, bloqueo del servidor y envío. */
export type AdjustControl={state:TargetsState;error:string;blocked:(trailer:string)=>string;busy:boolean;result:DesResult|null;onAdjust:(assignmentId:string,crates:number,reason:string)=>void;onRefresh:()=>void};
export type LoadCoverage={rows:readonly CoverageRow[];onAccredit:(captureId:string,receipt:string|null)=>Promise<AccreditReply>};

const sexText=(p:BoardPlan)=>p.male===null&&p.female===null?'Sexo no informado':[p.male?'Macho '+p.male+' jaba(s)':'',p.female?'Hembra '+p.female+' jaba(s)':'',p.crates-(p.male??0)-(p.female??0)>0&&(p.male||p.female)?'Sin sexo '+(p.crates-(p.male??0)-(p.female??0))+' jaba(s)':''].filter(Boolean).join(' · ')||'Sin sexo declarado';
const unitText=(p:BoardPlan)=>{const u=p.units;if(!u)return '';return [u.m?'M '+u.m:'',u.h?'H '+u.h:'',u.s?'Cant. '+u.s:''].filter(Boolean).join(' · ');};
function Bar({value}:{value:LineProgress}){
 return <span className="block"><span className="block h-2 overflow-hidden rounded bg-zinc-300"><span className={'block h-full '+(value.over?'bg-amber-500':'bg-emerald-600')} style={{width:(value.goal?Math.min(100,value.weighed/value.goal*100):value.weighed?100:0)+'%'}}/></span>
  <span className="block text-sm">{value.goal===value.planned?<>Programado <b>{value.planned}</b></>:<>Objetivo <b>{value.goal}</b> (plan {value.planned})</>} · Pesado <b>{value.weighed}</b> · Pendiente <b>{value.pending}</b>{value.over>0&&<span className="font-bold text-amber-800"> · {value.goal===value.planned?'Exceso':'Sobre el objetivo'} {value.over}</span>}</span></span>;
}
/** Planificado, objetivo vigente, pesado, reservado, pendiente y diferencia; historial y ajuste con motivo. */
function Adjustment({line,value,reserved,control}:{line:BoardPlan;value:LineProgress;reserved:number|null;control?:AdjustControl}){
 const [crates,setCrates]=useState(''),[reason,setReason]=useState(''),[warning,setWarning]=useState('');
 const goal=goalOf(line),history=line.history??[];
 const blocked=!control?'El ajuste de carga no está disponible en esta vista.':control.state==='no_instalado'?'El ajuste de carga todavía no está instalado en el servidor. La planificación confirmada sigue vigente.':control.state==='sin_lectura'?control.error:control.state!=='leidos'?'Consulte la revisión guardada para ajustar.':control.blocked(line.trailer);
 const result=control?.result;
 function send(){
  const next=Number(crates);
  if(!/^\d{1,6}$/.test(crates.trim()))return setWarning('Indique el nuevo objetivo en jabas.');
  if(next<value.weighed)return setWarning('No se puede reducir por debajo de lo pesado ('+value.weighed+' jaba(s)).');
  if(next===goal)return setWarning('El objetivo vigente ya es '+goal+'.');
  if(!reason.trim())return setWarning('El motivo es obligatorio.');
  setWarning('');control!.onAdjust(line.id,next,reason.trim());
 }
 const cell=(label:string,n:string|number)=><div><dt className="text-xs">{label}</dt><dd className="text-lg font-bold">{n}</dd></div>;
 return <details data-f2-adjustment className="mt-1 text-sm"><summary className="min-h-9 cursor-pointer font-semibold">Ajuste de carga y conciliación{goal!==line.crates&&<span className="ml-2 rounded bg-amber-100 px-2 text-amber-950">ajustado {signed(goal-line.crates)}</span>}</summary>
  <dl className="grid grid-cols-3 gap-1">{cell('Planificación original',line.crates)}{cell('Objetivo operativo',goal)}{cell('Pesado',value.weighed)}{cell('Reservado',reserved===null?'—':reserved)}{cell('Pendiente',value.pending)}{cell('Diferencia pesado − objetivo',signed(value.weighed-goal))}</dl>
  {history.length>0&&<ul data-f2-adjustment-history aria-label="Historial de ajustes" className="mt-1 text-xs">{history.map(e=><li key={e.revision} className="border-t border-zinc-200"><b>{e.previousCrates} → {e.newCrates}</b> jabas · {e.reason} · {new Date(e.at).toLocaleString('es-PE',{dateStyle:'short',timeStyle:'short'})} · entonces pesado {e.capturedCrates}, reservado {e.reservedCrates}</li>)}</ul>}
  {blocked?<p data-f2-adjust-blocked className="mt-1 rounded border border-zinc-400 bg-zinc-50 p-1 text-xs">{blocked}{control&&(control.state==='sin_lectura'||control.state==='no_instalado')&&<button type="button" className="ml-2 underline" onClick={control.onRefresh}>Volver a consultar</button>}</p>
   :<div className="mt-1 space-y-1"><label className="block">Nuevo objetivo (jabas)<input aria-label={'Nuevo objetivo de '+line.customer+' '+line.product} inputMode="numeric" className="block min-h-11 w-32 rounded border border-zinc-500 px-2 text-lg font-bold" value={crates} onChange={e=>setCrates(e.target.value.replace(/\D/g,'').slice(0,6))}/></label>
    <label className="block">Motivo (obligatorio)<input aria-label={'Motivo del ajuste de '+line.customer+' '+line.product} maxLength={500} className="block min-h-11 w-full rounded border border-zinc-500 px-2" value={reason} onChange={e=>setReason(e.target.value)}/></label>
    <button type="button" className={button+' bg-sky-100'} disabled={control!.busy} onClick={send}>Guardar ajuste</button></div>}
  {warning&&<p role="alert" className="font-bold text-red-800">{warning}</p>}
  {result&&<p role={result.state==='ok'?'status':'alert'} className={'font-semibold '+(result.state==='ok'?'text-emerald-800':'text-red-800')}>{result.message}</p>}
 </details>;
}

export function TruckLoadPanel({truck,departure,plans,captures,annulled,selectedPlan,adjust,coverage,onPick,onClose}:{key?:string;truck:string;departure:number|undefined;plans:readonly BoardPlan[];captures:readonly EvaluationCapture[];annulled:ReadonlySet<string>;selectedPlan:string|null;adjust?:AdjustControl;coverage?:LoadCoverage;onPick:(planId:string)=>void;onClose:()=>void}){
 const own=plans.filter(p=>p.trailer===truck).sort((a,b)=>(a.delivery??0)-(b.delivery??0));
 const clientKey=(p:BoardPlan)=>p.orderId?p.orderId:p.customer+'|'+p.order;
 const clients=[...new Set(own.map(clientKey))].map(key=>({key,lines:own.filter(p=>clientKey(p)===key)}));
 const [client,setClient]=useState('');
 const open=clients.find(c=>c.key===client);
 return <div role="dialog" aria-label={'Lista de carga de '+truck} data-f2-truck-list={truck} className="f2-light fixed bottom-2 right-2 top-2 z-40 flex w-[min(36rem,calc(100vw-1rem))] flex-col rounded-lg border-4 border-blue-700 bg-white text-zinc-950 shadow-2xl">
  <div className="flex items-center gap-2 border-b border-zinc-300 p-2">
   {open&&<button type="button" className={button} onClick={()=>setClient('')}>◀ Clientes</button>}
   <div className="mr-auto"><b className="block text-lg leading-tight">{truck}{departure?' · salida '+departure:''}</b><span className="text-xs">Planificación confirmada · {clients.length} cliente(s) en orden de entrega</span></div>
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
    {open.lines.map(line=>{const value=progressOf([line],captures,annulled),tare=warehouseT2QaCrateTypes.find(t=>t.code===line.crate)?.tareKg,goal=goalOf(line);
     const states=captures.filter(c=>c.assignmentId===line.id&&!annulled.has(c.id)).map(c=>({capture:c,row:coverage?.rows.find(r=>r.capture.id===c.id)}));
     const unknown=!coverage||states.some(s=>!s.row||s.row.state==='comprobando'||s.row.state==='sin_lectura'),uncovered=states.filter(s=>s.row&&s.row.state!=='cubierta');
     const reserved=unknown?null:states.reduce((n,s)=>n+(s.row!.state==='cubierta'?s.capture.crates:0),0);
     return <article key={line.id} data-f2-load-line={line.id} className={'rounded border-2 p-2 '+(selectedPlan===line.id?'border-cyan-700 bg-cyan-50':'border-zinc-400')}>
      <p className="text-base font-bold uppercase">{line.product} <span className="font-normal normal-case">· {line.supplier??'Proveedor no informado'}</span></p>
      <p className="text-2xl font-bold">{goal} jaba(s) <span className="text-base font-semibold">{goal===line.crates?sexText(line):'objetivo ajustado · plan original '+line.crates+': '+sexText(line)}</span></p>
      {unitText(line)&&<p className="text-sm">En unidades: {unitText(line)}</p>}
      <dl className="grid grid-cols-2 gap-x-2 text-sm"><div><dt className="inline">Envase: </dt><dd className="inline font-bold">{line.crate||'sin definir, elíjalo al pesar'}{tare!==undefined&&line.crate?' · tara '+tare+' kg':''}</dd></div><div><dt className="inline">Densidad: </dt><dd className="inline font-bold">{line.perCrate?line.perCrate+' aves por jaba':'no informada'}</dd></div></dl>
      <Bar value={value}/>
      {value.count>0&&<p className="text-xs">{value.count} pesada(s) · neto {kg(value.net)} kg{reserved===null?'':' · '+reserved+' jaba(s) con reserva'}</p>}
      <button type="button" className={button+' mt-1 w-full bg-sky-100'} onClick={()=>{onPick(line.id);onClose();}}>Pesar esta línea</button>
      {uncovered.length>0&&<div data-f2-line-uncovered className="mt-1 rounded border border-amber-500 bg-amber-50 p-1 text-xs"><b>{uncovered.length} pesada(s) sin disponibilidad reservada</b>{uncovered.map(s=><div key={s.capture.id} className="flex flex-wrap items-center gap-2">{s.capture.crates} jaba(s) · {kg(s.capture.net)} kg{s.row!.state==='sin_guardar'?<span>Guarde la evaluación para acreditarla.</span>:<Accredit capture={s.capture.id} onAccredit={coverage!.onAccredit}/>}</div>)}</div>}
      <Adjustment line={line} value={value} reserved={reserved} control={adjust}/>
     </article>;})}</>}
  </div>
 </div>;
}
