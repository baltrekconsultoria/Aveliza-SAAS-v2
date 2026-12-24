import {useEffect,useState} from 'react';
import type {EvaluationCapture} from '../features/warehouseT2/WarehouseT2ConnectedSimulation';
import type {ScaleReading} from '../features/warehouseT2/types';
import type {PurchaseRow} from '../features/warehouseT2/intF035PurchaseTypes';
import {warehouseT2QaCrateTypes,selectableCrateTypes,WAREHOUSE_T2_QA_NO_CRATE_CODE} from '../features/warehouseT2/warehouseT2QaCrateTypes';
import type {DispatchList} from './DispatchLists';
import {weightAlert,type WeightRanges} from './weightRanges';
import {describeMix,effectiveAdjustments,shortProduct,type LoadAdjustment} from './LoadAdjustments';
import {TruckLoadPanel,goalOf,type AdjustControl,type LoadCoverage} from './TruckLoadPanel';
import type {PrepareReply} from './coverage';
import type {LoadTargetEvent} from './loadTargets';

/** One-screen weighing position, laid out like the client's current station. It only drives the existing capture, annulment and list logic. */
export type BoardPlan={id:string;customer:string;order:string;product:string;crates:number;male:number|null;female:number|null;crate:string;trailer:string;
 /** AVZ-PES-03: datos ya acreditados del pedido y de la confirmación; ausentes si la fuente no los trae. */
 orderId?:string;supplier?:string|null;zone?:string;departure?:number;delivery?:number;perCrate?:number|null;units?:{m:number;h:number;s:number};
 /** AVZ-PES-04: objetivo operativo vigente (si hubo ajuste) y su historial; `crates` sigue siendo la planificación original. */
 target?:number;history?:readonly LoadTargetEvent[]};
import type {ExcessSource} from './desContract';
export type BoardExtra={crate:string;bird?:string;units?:number;unitsSource?:'registered'|'calculated'|'unknown';excessReason?:string;excessSourceId?:string;excessSourceOriginId?:string|null};
type Capture=EvaluationCapture&{bird?:string;units?:number};
type Props={day:string;plans:readonly BoardPlan[];captures:readonly EvaluationCapture[];annulled:ReadonlySet<string>;listed:ReadonlySet<string>;lists:readonly DispatchList[];
 readings:readonly ScaleReading[];simulatorOn:boolean;onToggleSimulator:()=>void;excessSources?:(assignmentId:string)=>Promise<ExcessSource[]>;onCapture:(planId:string,reading:ScaleReading,crates:number,tare:number,extra:BoardExtra)=>string|null;
 canAnnul:boolean;onAnnul:(captureId:string,reason:string)=>void;onCloseList:(list:DispatchList)=>void;supply:readonly PurchaseRow[];adjustments:readonly LoadAdjustment[];
 origins:readonly {id:string;label:string;rowId:string}[];originId:string;onOrigin:(id:string)=>void;selectedPlan:string|null;onSelectPlan:(id:string)=>void;onExit:()=>void;ranges:WeightRanges;
 adjust?:AdjustControl;coverage?:LoadCoverage;prepare?:(assignmentId:string,originId:string|null,receipt:string|null)=>Promise<PrepareReply>;
 /** AVZ-FUN-06A: abre el pedido adicional; ausente mientras la función no esté habilitada. */
 onAdditionalOrder?:()=>void;
 /** AVZ-CIERRE-02: asignaciones sin disponibilidad acreditable (id → motivo) y aviso de peso capturado aún no agregado. */
 unavailable?:Readonly<Record<string,string>>;onPendingWeight?:(held:boolean)=>void};

const SLOTS=7;
const keys=[1,2,3,4,5,6,7,0,10,11,12] as const;
export const crateButtons=['M','JC','JR','C','JA','CI','JM'] as const;
export const birds=['M7','M8','M6','H9','H8','H6','R10','D6','H10'] as const;
/** Ave y densidad que se precargan: solo con densidad conocida y la línea entera de un solo sexo o de un solo tipo de gallina. */
export function presetBird(plan:BoardPlan|undefined):string{
 if(!plan?.perCrate)return '';
 const name=plan.product.toLowerCase(),prefix=plan.male===plan.crates?'M':plan.female===plan.crates?'H':!plan.male&&!plan.female&&/roja/.test(name)?'R':!plan.male&&!plan.female&&/doble/.test(name)?'D':'';
 const code=prefix+plan.perCrate;
 return (birds as readonly string[]).includes(code)?code:'';
}
const key='min-h-11 rounded border border-zinc-400 bg-white text-lg font-semibold text-zinc-950 disabled:opacity-40';
const small='min-h-9 rounded border border-zinc-400 bg-white px-2 text-xs font-semibold text-zinc-950 disabled:opacity-40';
const th='border border-zinc-300 px-0.5 font-semibold';
const td='border border-zinc-200 px-0.5';
const kg=(n:number)=>n.toFixed(1);
/** Disponibilidad del exceso, antes de pesar: elegir una recepción habilitada no reserva existencias. */
function PrepareExcess({assignmentId,originId,prepare,onPrepared}:{key?:string;assignmentId:string;originId:string|null;prepare:NonNullable<Props['prepare']>;onPrepared:(source:ExcessSource)=>void}){
 const [reply,setReply]=useState<PrepareReply|null>(null),[receipt,setReceipt]=useState(''),[busy,setBusy]=useState(false);
 const run=(chosen:string|null)=>{setBusy(true);void prepare(assignmentId,originId,chosen).then(next=>{setReply(cur=>chosen===null?next:{...next,options:cur?.options??[]});setBusy(false);if(next.source)onPrepared(next.source);});};
 return <div data-f2-prepare-excess className="space-y-1">
  <button type="button" className={small+' min-h-11'} disabled={busy||reply?.missing} onClick={()=>run(null)}>Consultar recepciones para el exceso</button>
  {!!reply?.options.length&&<div className="flex flex-wrap items-center gap-1"><select aria-label="Recepción para el exceso" className="min-h-11 min-w-0 flex-1 rounded border border-zinc-400" value={receipt} onChange={e=>setReceipt(e.target.value)}><option value="">Seleccione recepción</option>{reply.options.map(o=><option key={o.receipt} value={o.receipt}>{o.receipt} · {o.product} · {o.category}</option>)}</select><button type="button" className={small+' min-h-11'} disabled={busy||!receipt} onClick={()=>run(receipt)}>Preparar fuente (no reserva)</button></div>}
  {busy?<p>Consultando al servidor…</p>:reply?.message&&<p role="status" className="font-semibold">{reply.message}</p>}
 </div>;
}
export function WeighingBoard(p:Props){
 const [excessReason,setExcessReason]=useState(''),[excessSource,setExcessSource]=useState(''),[sources,setSources]=useState<{key:string;rows:ExcessSource[];error:string}>({key:'',rows:[],error:''});
 const [quantity,setQuantity]=useState(0),[adding,setAdding]=useState(false),[crate,setCrate]=useState('');
 const [bird,setBird]=useState(''),[units,setUnits]=useState<string|null>(null),[unitsRegistered,setUnitsRegistered]=useState(false),[pending,setPending]=useState<ScaleReading|null>(null),[moreCrates,setMoreCrates]=useState(false);
 const [slot,setSlot]=useState(0),[chosen,setChosen]=useState<Record<number,string>>({}),[panel,setPanel]=useState<''|'clients'|'records'|'ranges'>(''),[tab,setTab]=useState<'providers'|'modules'>('providers');
 const [truckChoice,setTruckChoice]=useState(''),[listOpen,setListOpen]=useState(false),[manualBird,setManualBird]=useState(false);
 const [row,setRow]=useState(''),[annulling,setAnnulling]=useState(false),[reason,setReason]=useState(''),[notice,setNotice]=useState('');
 const all=p.captures as readonly Capture[];
 const slotPlan=(i:number)=>{const picked=p.plans.find(x=>x.id===chosen[i]);if(picked)return picked;const taken=new Set(Object.values(chosen));return p.plans.filter(x=>!taken.has(x.id))[i-Object.keys(chosen).filter(k=>Number(k)<i).length];};
 const plan=slotPlan(slot);
 const code=crate||plan?.crate||'';
 const preset=presetBird(plan);
 useEffect(()=>{p.onPendingWeight?.(!!pending);},[pending]);
 useEffect(()=>()=>p.onPendingWeight?.(false),[]);
 useEffect(()=>{setBird(preset);setManualBird(false);setUnits(null);setUnitsRegistered(false);},[plan?.id,preset]);
 const confirmed=[...new Set([...p.plans].sort((a,b)=>(a.departure??0)-(b.departure??0)).map(x=>x.trailer))];
 const truck=confirmed.includes(truckChoice)?truckChoice:plan&&confirmed.includes(plan.trailer)?plan.trailer:confirmed[0]??'';
 /** Lleva a la lista una línea elegida en el panel del camión: si ya tiene lista, la selecciona. */
 function pick(id:string){
  const at=Array.from({length:SLOTS},(_,i)=>i).find(i=>slotPlan(i)?.id===id);
  if(at!==undefined){select(at);p.onSelectPlan(id);return;}
  setChosen(c=>({...Object.fromEntries(Object.entries(c).filter(([,v])=>v!==id)),[slot]:id}));setRow('');setCrate('');p.onSelectPlan(id);
 }
 // La tara unitaria sale del catálogo: el pesador solo elige el envase y la cantidad.
 const tare=warehouseT2QaCrateTypes.find(c=>c.code===code)?.tareKg;
 const products=[...new Set(p.plans.map(x=>shortProduct(x.product)))];
 const perCrate=bird?Number(bird.slice(1)):0;
 const unitCount=units!==null?Number(units):perCrate*quantity;
 const alert=plan&&pending&&quantity&&tare!==undefined?weightAlert(p.ranges,shortProduct(plan.product),pending.weightKg-quantity*tare,unitCount):null;
 // Exceso sobre la asignación: exige motivo y una fuente acreditada por el servidor (`f2_eval_excess_sources`).
 const weighed=plan?all.filter(c=>c.assignmentId===plan.id&&!p.annulled.has(c.id)).reduce((n,c)=>n+c.crates,0):0,over=plan?Math.max(0,weighed+quantity-plan.crates):0,excessKey=over>0&&plan&&p.excessSources?plan.id+'|'+p.captures.length:'';
 useEffect(()=>{if(!excessKey||!plan||!p.excessSources)return;let live=true;
  p.excessSources(plan.id).then(rows=>{if(live)setSources({key:excessKey,rows,error:''});},(error:unknown)=>{if(live)setSources({key:excessKey,rows:[],error:error instanceof Error?error.message:'No se pudieron consultar las fuentes.'});});
  return()=>{live=false;};},[excessKey]);
 const excessRows=sources.key===excessKey?sources.rows:[],source=excessRows.find(s=>s.id===excessSource);
 function select(i:number){setSlot(i);setRow('');setAnnulling(false);const next=slotPlan(i);setCrate('');if(next&&next.id!==p.selectedPlan)p.onSelectPlan(next.id);}
 function press(n:number){setQuantity(q=>adding?q+n:n);setAdding(false);setUnits(null);setUnitsRegistered(false);}
 function add(i:number){
  const target=slotPlan(i);
  if(!target){setSlot(i);setPanel('clients');setNotice('Elija el cliente de la lista '+(i+1)+'.');return;}
  if(!pending){setNotice('Capture primero el peso de una balanza.');return;}
  if(!quantity){setNotice('Indique la cantidad de jabas.');return;}
  const type=i===slot?code:target.crate,t=i===slot?tare:warehouseT2QaCrateTypes.find(c=>c.code===type)?.tareKg;
  if(t===undefined||!Number.isFinite(t)){setNotice('El tipo de jaba no tiene tara registrada.');return;}
  // Al agregar directamente a otra lista, lo precargado es lo de esa asignación, no lo de la seleccionada.
  const own=i!==slot&&!manualBird,birdCode=own?presetBird(target):bird,birdUnits=own?Number(birdCode.slice(1)||0)*quantity:unitCount;
  if(!type){setNotice('Elija el tipo de jaba: la asignación no lo trae.');return;}
  if(birdCode.startsWith('M')&&target.male===0||birdCode.startsWith('H')&&target.female===0){setNotice('El ave '+birdCode+' no corresponde al sexo de esta asignación.');return;}
  setSlot(i);
  const exceeds=i===slot&&over>0;
  if(exceeds&&p.excessSources){
   if(!excessReason.trim()){setNotice('Indique el motivo del exceso de '+over+' jaba(s).');return;}
   if(!source){setNotice('Seleccione una fuente adicional acreditada.');return;}
   if(source.available<over){setNotice('La fuente '+source.originRef+' tiene '+source.available+' jaba(s) disponibles; el exceso es de '+over+'.');return;}
  }
  const error=p.onCapture(target.id,pending,quantity,t,{crate:type,...(birdCode?{bird:birdCode}:{}),...(birdUnits>0?{units:birdUnits,unitsSource:unitsRegistered?'registered':'calculated'}:{}),...(exceeds&&source?{excessReason:excessReason.trim(),excessSourceId:source.id,excessSourceOriginId:source.originId}:{})});
  if(error){setNotice(error);if(target.id!==p.selectedPlan)p.onSelectPlan(target.id);return;}
  const total=all.filter(c=>c.assignmentId===target.id&&!p.annulled.has(c.id)).reduce((n,c)=>n+c.crates,0)+quantity;
  const warning=[weightAlert(p.ranges,shortProduct(target.product),pending.weightKg-quantity*t,birdUnits),goalOf(target)!==target.crates&&total>goalOf(target)?'Supera el objetivo operativo de '+goalOf(target)+' jaba(s)':''].filter(Boolean).join('. ');
  setPending(null);setQuantity(0);setUnits(null);setUnitsRegistered(false);setExcessReason('');setExcessSource('');setNotice('Pesada agregada a la lista '+(i+1)+'. Use «Guardar evaluación» para conservarla.'+(warning?' '+warning+'.':''));
 }
 function close(){
  if(!plan){setNotice('La lista seleccionada no tiene cliente.');return;}
  const open=all.filter(c=>(c.customer?.trim()||c.assignmentLabel)===plan.customer&&!p.listed.has(c.id)&&!p.annulled.has(c.id));
  if(!open.length){setNotice('No hay pesadas abiertas de '+plan.customer+'.');return;}
  const ticket='TKT-'+p.day.replaceAll('-','')+'-'+String(p.lists.length+1).padStart(2,'0');
  p.onCloseList({code:ticket,customer:plan.customer,captureIds:open.map(c=>c.id),closedAt:new Date().toISOString()});setNotice('Registro '+ticket+' grabado. Use «Guardar evaluación» para conservarlo.');
 }
 const supplyCode=(rowId?:string)=>{const i=p.supply.findIndex(r=>r.id===rowId);return i<0?'—':String(i+1);};
 const current=effectiveAdjustments(p.adjustments);
 return <section aria-label="Estación de pesaje" className="f2-light space-y-1 bg-zinc-200 p-1 text-zinc-950">
  <div className="flex flex-wrap items-center gap-2 text-xs"><strong className="text-sm">Pesadas · {p.day}</strong><label className="flex min-h-9 items-center gap-1"><input type="checkbox" checked={p.simulatorOn} onChange={p.onToggleSimulator}/>Balanzas simuladas</label><span>Balanzas físicas desactivadas · evaluación</span><span role="status" className="font-bold text-blue-900">{notice}</span></div>
  {plan&&p.unavailable?.[plan.id]&&<p data-f2-line-unavailable role="alert" className="rounded border border-red-600 bg-red-50 px-2 text-sm font-semibold text-red-900">Sin disponibilidad acreditable: {plan.customer} · {shortProduct(plan.product)} ({p.unavailable[plan.id]}). No la pese: bloquearía el ticket.</p>}
  <div className="grid gap-1 lg:grid-cols-[8.5rem_minmax(20rem,1.3fr)_13rem_minmax(18rem,1fr)]">
   <div aria-label="Teclado de cantidades" className="grid grid-cols-2 content-start gap-1 bg-white p-1">{keys.map(n=><button key={n} type="button" className={key+(quantity===n?' bg-sky-100':'')} onClick={()=>press(n)}>{n}</button>)}<button type="button" aria-label="Sumar a la cantidad" aria-pressed={adding} className={key+(adding?' bg-sky-200':'')} onClick={()=>setAdding(x=>!x)}>+</button></div>
   <div className="space-y-1 bg-white p-1">
    <div className="grid grid-cols-3 gap-1">{[1,2,3].map(n=>{const id='BAL-0'+n,r=p.readings.find(x=>x.scaleId===id),ready=!!r&&r.online&&r.stable,held=pending?.scaleId===id;return <fieldset key={id} className={'rounded border p-1 '+(held?'border-blue-700 bg-blue-50':'border-zinc-300')}><legend className="text-xs">Balanza {n}</legend><output aria-label={'Peso balanza '+n} className="block rounded border border-zinc-300 bg-zinc-50 px-1 text-right text-2xl font-bold">{held?kg(pending!.weightKg):r&&r.online?kg(r.weightKg):'—'}</output><p className="h-4 text-[10px]">{!p.simulatorOn?'desactivada':held?'peso capturado':!r?.online?'sin conexión':r.stable?'estable':'inestable'}</p><button type="button" aria-label={'Captura balanza '+n} className={small+' w-full'} disabled={!ready} onClick={()=>{setPending(r!);setNotice('Peso '+kg(r!.weightKg)+' kg capturado; agréguelo a una lista.');}}>Captura</button></fieldset>;})}</div>
    <div className="flex flex-wrap items-center gap-2 rounded border border-zinc-300 px-1 text-xs"><span>CANTIDAD <b aria-label="Cantidad" className="text-xl">{quantity}</b></span><span>TIPO <b className="text-xl">{code||'—'}</b></span><span>PESO <b className="text-xl">{tare===undefined||!Number.isFinite(tare)?'—':tare}</b></span><label>UNID <input aria-label="Unidades" inputMode="numeric" className="w-14 rounded border border-zinc-400 text-center text-base" value={units??(unitCount||'')} onChange={e=>{setUnits(e.target.value.replace(/\D/g,'').slice(0,5));setUnitsRegistered(true);}}/></label><button type="button" className={small} aria-expanded={panel==='ranges'} onClick={()=>setPanel(panel==='ranges'?'':'ranges')}>Rangos kg/ave</button>{alert&&<span role="alert" className="font-bold text-amber-800">{alert}</span>}</div>
    {over>0&&plan&&<div data-f2-excess className="space-y-1 rounded border border-amber-500 bg-amber-50 p-1 text-xs"><b>Exceso de {over} jaba(s) sobre la planificación original ({plan.crates})</b>{goalOf(plan)!==plan.crates&&<p>Objetivo operativo: {goalOf(plan)}. El ajuste no reemplaza la fuente: lo que supera la planificación original la necesita.</p>}{p.prepare&&<PrepareExcess key={excessKey} assignmentId={plan.id} originId={p.originId||(p.origins.length===1?p.origins[0].id:'')||null} prepare={p.prepare} onPrepared={found=>{setSources(cur=>({key:excessKey,rows:[...(cur.key===excessKey?cur.rows.filter(s=>s.id!==found.id):[]),found],error:''}));setExcessSource(found.id);}}/>}{p.excessSources?<><label className="block">Motivo del exceso<input aria-label="Motivo del exceso" maxLength={500} className="block min-h-9 w-full rounded border border-zinc-400 px-1" value={excessReason} onChange={e=>setExcessReason(e.target.value)}/></label><label className="block">Fuente adicional (se reserva al guardar la pesada)<select aria-label="Fuente del exceso" className="block min-h-9 w-full rounded border border-zinc-400" value={excessSource} onChange={e=>setExcessSource(e.target.value)}><option value="">{sources.key!==excessKey?'Consultando…':excessRows.length?'Seleccione':'Sin fuentes acreditadas'}</option>{excessRows.map(s=><option key={s.id} value={s.id}>{s.originRef} · disponibles {s.available}</option>)}</select></label>{sources.key===excessKey&&sources.error&&<p role="alert" className="font-bold text-red-800">{sources.error}</p>}</>:<p>La captura en exceso requiere una fuente acreditada por el servidor, todavía no habilitada.</p>}</div>}
    <div className="grid grid-cols-2 gap-1 text-xs"><label>PRODUCTO <output className="block truncate rounded border border-zinc-300 px-1">{plan?shortProduct(plan.product):'—'}</output></label><label>ORIGEN <select aria-label="Origen de la pesada" className="block min-h-9 w-full rounded border border-zinc-400" value={p.originId||(p.origins.length===1?p.origins[0].id:'')} onChange={e=>p.onOrigin(e.target.value)}><option value="">{p.origins.length?'Seleccione':'Sin origen vinculado'}</option>{p.origins.map(o=><option key={o.id} value={o.id}>{o.label}</option>)}</select></label></div>
    <div className="grid grid-cols-4 gap-1">{crateButtons.map(c=>{const known=warehouseT2QaCrateTypes.some(x=>x.code===c);return <button key={c} type="button" aria-label={'Jaba '+c} title={known?undefined:'Sin tara registrada'} disabled={!known} aria-pressed={code===c} className={key+(code===c?' bg-sky-200':'')} onClick={()=>setCrate(c)}>{c}</button>;})}<button type="button" aria-label="Más tipos de jaba" aria-expanded={moreCrates} className={key} onClick={()=>setMoreCrates(x=>!x)}>+</button>{moreCrates&&selectableCrateTypes.filter(x=>x.code!==WAREHOUSE_T2_QA_NO_CRATE_CODE&&!(crateButtons as readonly string[]).includes(x.code)).map(x=><button key={x.code} type="button" aria-label={'Jaba '+x.code} className={key+(code===x.code?' bg-sky-200':'')} onClick={()=>{setCrate(x.code);setMoreCrates(false);}}>{x.code}</button>)}</div>
   </div>
   <div className="space-y-1 bg-white p-1"><div aria-label="Ave y densidad" className="grid grid-cols-3 gap-1">{birds.map(b=><button key={b} type="button" aria-pressed={bird===b} className={key+(bird===b?' bg-amber-200':'')} onClick={()=>{setBird(x=>x===b?'':b);setManualBird(true);setUnits(null);setUnitsRegistered(false);}}>{b[0]+' '+b.slice(1)}</button>)}</div><button type="button" className={small+' w-full'} onClick={()=>setUnits(String(unitCount||''))}>Ingresar Unidades</button><div className="grid grid-cols-2 gap-1"><button type="button" className={small} disabled title="Sin regla de precios acreditada">Variación de Precio</button><button type="button" className={small} onClick={()=>setTab('providers')}>Seleccionar Proveedor Dia</button></div></div>
   <div className="min-w-0 bg-white p-1">
    <div data-f2-truck-picker className="mb-1 flex gap-1"><select aria-label="Camión confirmado" className="min-h-12 min-w-0 flex-1 rounded border-2 border-blue-700 bg-white px-1 text-base font-bold" value={truck} disabled={!confirmed.length} onChange={e=>setTruckChoice(e.target.value)}>{!confirmed.length&&<option value="">Sin camiones confirmados</option>}{confirmed.map(t=><option key={t} value={t}>{t} · {p.plans.filter(x=>x.trailer===t).reduce((n,x)=>n+goalOf(x),0)} jabas</option>)}</select>
     <button type="button" className="min-h-12 rounded bg-blue-700 px-5 text-lg font-bold text-white disabled:opacity-40" disabled={!truck} aria-expanded={listOpen} onClick={()=>setListOpen(v=>!v)}>LISTA</button></div>
    <div role="tablist" className="flex gap-1">{(['providers','modules'] as const).map(t=><button key={t} type="button" role="tab" aria-selected={tab===t} className={small+(tab===t?' bg-sky-200':'')} onClick={()=>setTab(t)}>{t==='providers'?'PROVEEDORES':'MODULOS'}</button>)}</div>
    {tab==='modules'?<p className="p-2 text-xs">Sin fuente de módulos registrada para esta evaluación.</p>:<div className="max-h-60 overflow-auto"><table className="w-full border-collapse text-xs"><thead className="bg-zinc-100"><tr>{['Cód','T.Pedido','Jaba','Ave','Placa','Prov.'].map(h=><th key={h} className={th}>{h}</th>)}</tr></thead><tbody>{p.supply.map((r,i)=>{const origin=p.origins.find(o=>o.rowId===r.id),mix=current.find(a=>a.rowId===r.id)?.lines.find(l=>l.product===r.product)?.mix??[];return <tr key={r.id+'|'+r.product} className={'cursor-pointer '+(origin&&origin.id===p.originId?'bg-blue-600 text-white':'')} onClick={()=>{if(origin){p.onOrigin(origin.id);setNotice('Origen: '+origin.label);}else setNotice('Vincule esa ruta en «Orígenes y detalle» antes de usarla como origen.');}}><td className={td}>{i+1}</td><td className={td}>VIVO</td><td className={td}>{describeMix(mix)}</td><td className={td}>{(/hembra/i.test(r.product)?'H':/macho/i.test(r.product)?'M':'')+(r.density?'-'+r.density:'')||shortProduct(r.product)}</td><td className={td}>{r.plate??r.trailer??'—'}</td><td className={td}>{r.supplier}</td></tr>;})}{!p.supply.length&&<tr><td className={td} colSpan={6}>Sin rutas consultadas.</td></tr>}</tbody></table></div>}
   </div>
  </div>
  <div className="flex gap-1 overflow-x-auto">
   {Array.from({length:SLOTS},(_,i)=>{const own=slotPlan(i),items=own?all.filter(c=>c.assignmentId===own.id):[],valid=items.filter(c=>!p.annulled.has(c.id)),sum=(f:(c:Capture)=>number)=>valid.reduce((n,c)=>n+f(c),0),active=slot===i;
    return <div key={i} aria-label={'Lista '+(i+1)} className={'flex min-w-[9.5rem] flex-1 flex-col gap-1 border p-1 text-xs '+(active?'border-cyan-600 bg-cyan-300':'border-zinc-300 bg-white')}>
     <button type="button" aria-pressed={active} aria-label={'Seleccionar lista '+(i+1)} className="min-h-11 rounded border border-zinc-300 bg-white px-1 text-left" onClick={()=>select(i)}><b className="block truncate">{own?.customer??'Sin cliente'}</b><span className="flex justify-between"><span>{own?shortProduct(own.product):''}</span><span>{kg(sum(c=>c.net))}</span></span>{own&&p.unavailable?.[own.id]&&<span className="block text-[10px] font-bold text-red-800">SIN DISPONIBILIDAD</span>}</button>
     <p className="truncate">Ch: {p.supply.find(r=>r.id===p.origins.find(o=>o.id===items.at(-1)?.originId)?.rowId)?.driver??'—'}</p>
     <button type="button" className="min-h-11 rounded border border-zinc-500 bg-white text-sm font-bold" onClick={()=>add(i)}>AGREGAR A LISTA {i+1}</button>
     <div className="h-28 overflow-auto bg-white"><table className="w-full border-collapse"><thead className="bg-zinc-100"><tr>{['Tipo','Peso','JA','TJ','Cod','Prom.'].map(h=><th key={h} className={th}>{h}</th>)}</tr></thead><tbody>{items.map(c=><tr key={c.id} aria-selected={row===c.id} onClick={()=>{setSlot(i);setRow(c.id);setAnnulling(false);}} className={'cursor-pointer '+(p.annulled.has(c.id)?'line-through opacity-60 ':'')+(row===c.id?'bg-blue-600 text-white':'')}><td className={td}>{c.bird??'—'}</td><td className={td}>{kg(c.gross)}</td><td className={td}>{c.crates}</td><td className={td}>{c.crate}</td><td className={td}>{supplyCode(p.origins.find(o=>o.id===c.originId)?.rowId)}</td><td className={td+(own&&weightAlert(p.ranges,shortProduct(own.product),c.net,c.units)?' bg-amber-200 font-bold text-zinc-950':'')} title={(own&&weightAlert(p.ranges,shortProduct(own.product),c.net,c.units))||undefined}>{c.units?(c.net/c.units).toFixed(2):'—'}</td></tr>)}</tbody></table></div>
     <dl className="rounded border border-zinc-300 bg-white px-1"><div className="flex justify-between"><dt>Despachados:</dt><dd>{kg(sum(c=>c.net))} Kls</dd></div><div className="flex justify-between"><dt>Pedido</dt><dd>{valid.length} Pesajes</dd></div><div className="flex justify-end"><dd>{sum(c=>c.crates)} / {own?goalOf(own):0} Jabas{own&&goalOf(own)!==own.crates?' (plan '+own.crates+')':''}</dd></div></dl>
     <div className="h-16 overflow-auto bg-white"><table className="w-full border-collapse"><thead className="bg-zinc-100"><tr>{['T','Ped','Env','Unid','P.B.','P'].map(h=><th key={h} className={th}>{h}</th>)}</tr></thead><tbody>{own&&<tr><td className={td}>{/hembra/i.test(own.product)?'H':/macho/i.test(own.product)?'M':'P'}</td><td className={td}>{goalOf(own)}</td><td className={td}>{sum(c=>c.crates)}</td><td className={td}>{sum(c=>c.units??0)||'—'}</td><td className={td}>{kg(sum(c=>c.gross))}</td><td className={td}>{valid.length}</td></tr>}</tbody></table></div>
     <table aria-label={'Totales lista '+(i+1)} className="w-full border-collapse bg-white text-center"><thead><tr><th className={th}>P.Bruto</th><th className={th}>Neto</th><th className={th}>Jabas</th></tr></thead><tbody><tr><td className={td}>{kg(sum(c=>c.gross))}</td><td className={td}>{kg(sum(c=>c.net))}</td><td className={td}>{sum(c=>c.crates)}</td></tr></tbody></table>
    </div>;})}
   <div className="flex w-28 shrink-0 flex-col gap-2 bg-white p-1">
    <button type="button" className={small+' min-h-12'} onClick={()=>setPanel(panel==='clients'?'':'clients')}>CLIENTES</button>
    {p.onAdditionalOrder&&<button type="button" className="min-h-12 rounded bg-violet-700 px-1 text-xs font-bold text-white" onClick={p.onAdditionalOrder}>PEDIDO ADICIONAL</button>}
    <button type="button" className="min-h-12 rounded bg-sky-800 text-xs font-bold text-white" onClick={close}>GRABAR REGISTRO</button>
    <button type="button" className={small+' min-h-12'} onClick={()=>setPanel(panel==='records'?'':'records')}>Consulta Registros</button>
    <button type="button" className="min-h-12 rounded bg-red-600 text-xs font-bold text-white disabled:opacity-40" disabled={!p.canAnnul||!row||p.annulled.has(row)||p.listed.has(row)} onClick={()=>{setAnnulling(true);setReason('');}}>QUITAR PESADA</button>
    {annulling&&<div className="space-y-1"><input aria-label="Motivo para quitar la pesada" placeholder="Motivo" maxLength={200} className="w-full rounded border border-red-500 p-1 text-xs" value={reason} onChange={e=>setReason(e.target.value)}/><button type="button" className={small+' w-full'} disabled={!reason.trim()} onClick={()=>{p.onAnnul(row,reason.trim());setAnnulling(false);setRow('');setNotice('Pesada quitada; queda en el historial y el saldo se recalculó.');}}>Confirmar</button></div>}
    <button type="button" className={small+' min-h-12'} disabled title="Sin catálogo de estándares acreditado">Seleccionar Estándar Ave</button>
    <button type="button" className={small+' mt-auto min-h-12'} onClick={p.onExit}>CERRAR</button>
   </div>
  </div>
  {listOpen&&truck&&<TruckLoadPanel key={p.day+truck} truck={truck} departure={p.plans.find(x=>x.trailer===truck)?.departure} plans={p.plans} captures={p.captures} annulled={p.annulled} selectedPlan={p.selectedPlan} adjust={p.adjust} coverage={p.coverage} onPick={pick} onClose={()=>setListOpen(false)}/>}
  {panel==='clients'&&<div role="group" aria-label="Clientes de la jornada" className="rounded border-2 border-blue-700 bg-white p-2 text-sm"><b>Cliente para la lista {slot+1}</b>{!p.plans.length&&<p>No hay asignaciones; créelas en Asignación de pedidos.</p>}<div className="flex flex-wrap gap-1">{p.plans.map(x=><button key={x.id} type="button" className={small+' min-h-11 text-left'} onClick={()=>{setChosen(c=>({...Object.fromEntries(Object.entries(c).filter(([,v])=>v!==x.id)),[slot]:x.id}));setPanel('');setRow('');setCrate('');p.onSelectPlan(x.id);}}>{x.customer} · {shortProduct(x.product)} · {goalOf(x)} jabas · {x.trailer}</button>)}</div></div>}
  {panel==='ranges'&&<div role="group" aria-label="Rangos kg por ave" className="rounded border-2 border-blue-700 bg-white p-2 text-sm"><b>Rangos kg/ave por producto</b><p className="text-xs">Del catálogo de productos de Compras T1. Fuera de rango solo se muestra una alerta; no bloquea la pesada.</p>{!products.length&&<p>No hay productos asignados.</p>}{products.map(name=><p key={name}>{name}: {p.ranges[name]?p.ranges[name].min+' – '+p.ranges[name].max+' kg':'sin rango en el catálogo'}</p>)}</div>}
  {panel==='records'&&<div role="group" aria-label="Registros grabados" className="rounded border-2 border-blue-700 bg-white p-2 text-sm"><b>Registros grabados</b>{!p.lists.length&&<p>Aún no hay registros.</p>}<ul>{p.lists.map(l=>{const items=all.filter(c=>l.captureIds.includes(c.id)&&!p.annulled.has(c.id));return <li key={l.code}>{l.code} · {l.customer} · {items.reduce((n,c)=>n+c.crates,0)} jabas · neto {kg(items.reduce((n,c)=>n+c.net,0))} kg</li>;})}</ul></div>}
 </section>;
}
