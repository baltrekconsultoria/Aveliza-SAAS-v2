/** Tablero de asignación T2: zona de despacho, pedidos, camiones y detalle del camión. */
import {useRef,useState,type PointerEvent} from 'react';
import {dispatchTruckTarget} from '../features/warehouseT2/dispatchTruckTarget';
import {WarehouseT2QaNumericTouchPad} from '../features/warehouseT2/WarehouseT2QaNumericTouchPad';
import {selectableCrateTypes} from '../features/warehouseT2/warehouseT2QaCrateTypes';
import type {SalesLine,SalesOrder} from './SalesRead';
import {hasRequestedAmount,lineDemand,type SourceUnits} from './lineLimits';
import {lineCells,type GridState} from './SalesDemandGrid';
import {zoneLabel,zonePending,type Zones} from './zoneModel';
import {PARTS,assignedLoad,balanceOf,cratesOf,deliveryOrder,demandOf,loadTotal,noLoad,splitExtra,type ConfirmRequest,type Demand,type LoadChange,type SharedTruck,type TruckPlan} from './t2Assignment';
import {isKilos} from './crateEquivalence';
import {isUnconfirmedStatus,statusLabel} from './commercialStatus';

type Props={orders:readonly SalesOrder[];additionalNames?:ReadonlyMap<string,string>;zones:Zones;zoneProblem:string;onRetryZones:()=>void;grid:GridState;plans:readonly TruckPlan[];
 trucks:readonly string[];fictitious:readonly string[];capacity:(truck:string)=>number|undefined;confirmed:ReadonlyMap<string,string>;confirmationEnabled:boolean;readOnly:boolean;
 eligible:(order:SalesOrder)=>boolean;ineligible:(order:SalesOrder)=>string;crate:string;onCrate:(code:string)=>void;
 onLoads:(changes:LoadChange[])=>string;onMove:(orderId:string,from:string,to:string)=>string;onTrucks:(names:string[])=>void;onDeliveries:(truck:string,orderIds:string[])=>void;onConfirm:(truck:string)=>void;
 confirmRequest?:ConfirmRequest|null;confirmError?:{truck:string;reason:string}|null;onCheckConfirm?:()=>void;
 shared?:{get:(truck:string)=>SharedTruck|undefined};sharedProblem?:string;onRefreshShared?:()=>void;
 vehicles?:readonly {id:string;plate:string;capacity:number}[];masterTruck?:(truck:string)=>boolean;canConfirm?:boolean;onAddTruck:(name:string,vehicleId?:string)=>void;onCapacity:(truck:string,value:number|null)=>void;focusTruck?:string;canUndo:boolean;onUndo:()=>void;
 /** AVZ-CIERRE-03: camión sin vehículo registrado que la confirmación exige; se vincula sin rehacer su carga. */
 needsVehicle?:(truck:string)=>boolean;onLinkVehicle?:(truck:string,vehicleId:string)=>void};
type Item={kind:'zone';id:string}|{kind:'order';id:string}|{kind:'line';id:string;lineId:string}|{kind:'truck';id:string}|{kind:'delivery';id:string};
type Target={order:SalesOrder;line:SalesLine;demand:Demand};
type Sheet={truck:string;targets:Target[];values:SourceUnits[];focus:{row:number;part:keyof SourceUnits}|null};
const button='min-h-11 rounded border border-zinc-500 bg-white px-2 text-sm font-semibold text-zinc-950 disabled:opacity-40';
const handle=button+' min-w-11 touch-none cursor-grab select-none';
const text=(v:string|null|undefined,missing:string)=>v?.trim()||missing;
const isHen=(line:SalesLine)=>/gall/i.test([line.product_name,line.bird_type,line.supplier_name].join(' '));
const birdCode=(demand:Demand,line:SalesLine)=>isHen(line)&&demand.divisor===6?'Doble':isHen(line)&&demand.divisor===10?'Roja':demand.divisor===2?'Und':/brasa|pechuga|pata|gall/i.test([line.product_name,line.bird_type].join(' '))?'Otros':'Cant.';
const partName=(part:keyof SourceUnits,demand:Demand,line:SalesLine)=>part==='m'?'M':part==='h'?'H':birdCode(demand,line);
const itemKey=(i:Item)=>i.kind+':'+i.id+(i.kind==='line'?':'+i.lineId:'');

export function T2AssignmentBoard(p:Props){
 const [zone,setZone]=useState(''),[truck,setTruck]=useState(p.focusTruck??''),[hide,setHide]=useState(true),[showEmpty,setShowEmpty]=useState(false),[armed,setArmed]=useState<Item|null>(null),[over,setOver]=useState('');
 const [sheet,setSheet]=useState<Sheet|null>(null),[confirming,setConfirming]=useState(''),[notice,setNotice]=useState(''),[newTruck,setNewTruck]=useState('');
 const drag=useRef<{item:Item;x:number;y:number;moved:boolean}|null>(null),dragged=useRef(false);
 const selected=p.trucks.includes(truck)?truck:p.trucks[0]??'';
 // Las líneas en KG salen del stock de brasa: no se asignan ni cuentan como saldo de camiones.
 const orders=p.orders.filter(o=>!o.lines.length||o.lines.some(l=>!isKilos(l.unit)));
 const orderById=new Map(p.orders.map(o=>[o.id,o]));
 const loadable=(o:SalesOrder)=>p.eligible(o)?o.lines.flatMap(line=>{const demand=demandOf(line);return demand?[{order:o,line,demand}]:[];}):[];
 const blocked=(o:SalesOrder)=>o.lines.flatMap(line=>{const d=lineDemand(line);return d&&'reason' in d?[{line,reason:d.reason}]:[];});
 const balanceCrates=(t:Target)=>cratesOf(balanceOf(t.demand,p.plans,t.order.id,t.line.id),t.demand.divisor);
 const orderCrates=(o:SalesOrder)=>loadable(o).reduce((n,t)=>n+cratesOf(t.demand.load,t.demand.divisor),0);
 const orderBalance=(o:SalesOrder)=>loadable(o).reduce((n,t)=>n+balanceCrates(t),0);
 const done=(o:SalesOrder)=>loadable(o).length>0&&orderBalance(o)===0&&blocked(o).length===0;
 const zoneOf=(o:SalesOrder)=>zoneLabel(p.zones,o.id);
 const zoneNames=[...new Set(orders.map(zoneOf))].sort((a,b)=>Number(orders.some(o=>zoneOf(o)===a&&zonePending(p.zones,o.id)))-Number(orders.some(o=>zoneOf(o)===b&&zonePending(p.zones,o.id)))||a.localeCompare(b,'es'));
 // El camión es compartido en la jornada: su ocupación incluye lo de otros operadores.
 const others=(t:string)=>p.shared?.get(t)?.crates??0;
 const used=(t:string)=>p.plans.filter(x=>x.trailer===t).reduce((n,x)=>n+x.crates,0)+others(t);
 // Capacidad cero: sin configurar en el maestro; no se calcula exceso.
 const excess=(t:string)=>{const cap=p.capacity(t);return cap?Math.max(0,used(t)-cap):0;};
 const capacityText=(cap:number|undefined)=>cap===undefined?'Capacidad no consultable con su usuario':cap===0?'Capacidad no configurada':'';
 const locked=(t:string)=>p.confirmed.has(t);
 const taken=(t:string)=>!locked(t)&&!!p.shared?.get(t)?.confirmed;
 const closedTo=(t:string)=>locked(t)?t+' está confirmado: la planificación no se modifica aquí; los ajustes de cantidad los registra el pesador autorizado en Pesadas.':taken(t)?'Otro operador confirmó '+t+': no admite más carga.':'';
 const overload=(t:string)=>'Excede la capacidad: nominal '+p.capacity(t)+' jabas, asignadas '+used(t)+', exceso '+excess(t)+'.';
 const extraNote=(n:number)=>n>0&&<span className="block text-xs font-semibold text-amber-900">+{n} jaba(s) adicional(es) por redondeo al repartir entre camiones.</span>;

 /** Jabas de los pedidos sin equivalencia, para saber qué falta sin volver a consultar SharePoint. */
 const pendingSummary=new Map<string,number>();
 for(const o of p.orders)for(const b of blocked(o)){const key=[text(b.line.product_name,'Producto no informado'),text(b.line.supplier_name,'Sin proveedor'),text(b.line.unit,'sin unidad'),b.reason].join(' · ');pendingSummary.set(key,(pendingSummary.get(key)??0)+1);}

 function assign(targets:Target[],to:string){
  if(p.readOnly)return;
  if(closedTo(to)){setNotice(closedTo(to));return;}
  const changes=targets.flatMap(t=>{const rest=balanceOf(t.demand,p.plans,t.order.id,t.line.id);if(!loadTotal(rest))return[];const own=assignedLoad(p.plans,t.order.id,t.line.id,t.demand,to);
   return [{trailer:to,orderId:t.order.id,line:t.line,load:{m:own.m+rest.m,h:own.h+rest.h,s:own.s+rest.s}}];});
  if(!changes.length){setNotice('No queda saldo por asignar.');return;}
  setNotice(p.onLoads(changes)||'');setTruck(to);setArmed(null);
 }
 const targetsOf=(item:Item):Target[]=>item.kind==='zone'?orders.filter(o=>zoneOf(o)===item.id).flatMap(loadable):item.kind==='order'?loadable(orderById.get(item.id)!):item.kind==='line'?loadable(orderById.get(item.id)!).filter(t=>t.line.id===item.lineId):[];
 function reorder(list:string[],from:string,to:string){const a=list.indexOf(from),b=list.indexOf(to);if(a<0||b<0||a===b)return null;const next=[...list];next.splice(b,0,...next.splice(a,1));return next;}
 function drop(item:Item,element:Element|null){
  const onTruck=dispatchTruckTarget(element)??(element?.closest('[data-t2-detail]')?selected:null);
  // Arrastrar una entrega sobre otro camión la traslada completa.
  if(item.kind==='delivery'&&onTruck&&onTruck!==selected){const error=p.onMove(item.id,selected,onTruck);setNotice(error);if(!error)setTruck(onTruck);return;}
  if(item.kind==='truck'){if(onTruck){if(locked(item.id)||locked(onTruck)){setNotice('No se cambia el orden de un camión confirmado.');return;}const next=reorder([...p.trucks],item.id,onTruck);if(next)p.onTrucks(next);}return;}
  if(item.kind==='delivery'){const to=element?.closest<HTMLElement>('[data-delivery]')?.dataset.delivery;if(to&&!locked(selected)){const next=reorder(deliveryOrder(p.plans,selected),item.id,to);if(next)p.onDeliveries(selected,next);}return;}
  if(onTruck)assign(targetsOf(item),onTruck);
 }
 const dragProps=(item:Item)=>({
  onPointerDown:(e:PointerEvent<HTMLButtonElement>)=>{if(e.pointerType==='mouse'&&e.button!==0)return;dragged.current=false;drag.current={item,x:e.clientX,y:e.clientY,moved:false};e.currentTarget.setPointerCapture?.(e.pointerId);},
  onPointerMove:(e:PointerEvent<HTMLButtonElement>)=>{const d=drag.current;if(!d)return;if(!d.moved&&Math.hypot(e.clientX-d.x,e.clientY-d.y)<8)return;d.moved=true;setOver(dispatchTruckTarget(document.elementFromPoint?.(e.clientX,e.clientY)??null)??'');},
  onPointerUp:(e:PointerEvent<HTMLButtonElement>)=>{const d=drag.current;drag.current=null;setOver('');if(!d?.moved)return;dragged.current=true;drop(d.item,document.elementFromPoint?.(e.clientX,e.clientY)??null);},
  onPointerCancel:()=>{drag.current=null;setOver('');},
  // Sin arrastre: tocar el asa selecciona y tocar un camión asigna.
  // El clic que sigue a un arrastre no selecciona; el de teclado (detail 0) siempre cuenta.
  onClick:(e:{detail:number})=>{const after=dragged.current&&e.detail!==0;dragged.current=false;if(after)return;if(item.kind==='truck'||item.kind==='delivery')return;setArmed(armed&&itemKey(armed)===itemKey(item)?null:item);},
  'aria-pressed':!!armed&&itemKey(armed)===itemKey(item),
  disabled:p.readOnly,
 });
 function tapTruck(t:string){if(armed)assign(targetsOf(armed),t);setTruck(t);setConfirming('');}
 function openSheet(targets:Target[],to:string){
  if(!targets.length)return;
  if(closedTo(to)){setNotice(closedTo(to));return;}
  setNotice('');setSheet({truck:to,targets,values:targets.map(t=>assignedLoad(p.plans,t.order.id,t.line.id,t.demand,to)),focus:null});
 }
 const maxOf=(s:Sheet,row:number,part:keyof SourceUnits)=>{const t=s.targets[row];return assignedLoad(p.plans,t.order.id,t.line.id,t.demand,s.truck)[part]+balanceOf(t.demand,p.plans,t.order.id,t.line.id)[part];};
 function saveSheet(){
  if(!sheet)return;
  const error=p.onLoads(sheet.targets.map((t,i)=>({trailer:sheet.truck,orderId:t.order.id,line:t.line,load:sheet.values[i]})));
  setNotice(error);if(!error){setTruck(sheet.truck);setSheet(null);}
 }
 const supplierText=(t:{order:SalesOrder;line:SalesLine})=>{const names=[...new Set(lineCells(p.grid,t.order.id,t.line).filter(c=>c.amount>0).map(c=>c.supplier))];return (names.join(' + ')||text(t.line.supplier_name,'Proveedor no informado'))+' · '+text(t.line.bird_type,text(t.line.product_name,'Ave no informada'));};
 const amounts=(load:SourceUnits,demand:Demand,line:SalesLine,of?:SourceUnits)=>PARTS.filter(k=>(of??load)[k]>0).map(k=><span key={k} className="whitespace-nowrap">{partName(k,demand,line)} <b>{load[k]}</b>{of&&<small>/{of[k]}</small>}{demand.divisor>1&&<small> und</small>}</span>);
 const hensLast=(a:Target,b:Target)=>Number(isHen(a.line))-Number(isHen(b.line));
 const bar=(t:string)=>{const cap=p.capacity(t),n=used(t),over=excess(t);return <span className="block"><span className="block h-2 overflow-hidden rounded bg-zinc-300"><span className={'block h-full '+(over?'bg-red-600':cap&&n>cap*.95?'bg-amber-500':'bg-cyan-700')} style={{width:cap?Math.min(100,n/cap*100)+'%':'0'}}/></span><span className="text-xs">{capacityText(cap)?n+' jabas · '+capacityText(cap):n+' / '+cap+' jabas'+(over?'':' · libre '+(cap!-n))}</span></span>;};
 // AVZ-FUN-01: vacío solo si ninguna línea pide nada y no tiene carga; lo anulado, lo asignado y lo que tiene cantidades no asignables no lo es.
 const empty=(o:SalesOrder)=>p.eligible(o)&&!p.plans.some(x=>x.orderId===o.id)&&!o.lines.some(l=>!isKilos(l.unit)&&hasRequestedAmount(l));
 const presaleOnly=(o:SalesOrder)=>p.eligible(o)&&!empty(o)&&!loadable(o).length&&!blocked(o).length&&o.lines.some(l=>!isKilos(l.unit)&&!!l.presale_quantity);
 const emptyCount=orders.filter(empty).length,assignedCount=orders.filter(done).length;
 // La lista y sus contadores (todas, zonas y nota comercial) usan el mismo filtro.
 const listed=orders.filter(o=>(!hide||!done(o))&&(showEmpty||!empty(o)));
 const visible=listed.filter(o=>!zone||zoneOf(o)===zone).sort((a,b)=>zoneNames.indexOf(zoneOf(a))-zoneNames.indexOf(zoneOf(b)));
 const deliveries=deliveryOrder(p.plans,selected),own=p.plans.filter(x=>x.trailer===selected);
 const male=own.reduce((n,x)=>n+(x.male??0),0),female=own.reduce((n,x)=>n+(x.female??0),0),isLocked=locked(selected);

 return <section aria-label="Asignación de pedidos a camiones" className="f2-t2-board f2-light space-y-1 text-zinc-950">
  <div className="flex flex-wrap items-center gap-2 text-sm">
   <label>Tipo de jaba (opcional, referencial) <select aria-label="Tipo de jaba para nuevas asignaciones" className="min-h-11 rounded border border-zinc-500 bg-white px-1" value={p.crate} onChange={e=>p.onCrate(e.target.value)}><option value="">Sin definir</option>{selectableCrateTypes.filter(x=>x.code!=='SE').map(x=><option key={x.code} value={x.code}>{x.code}</option>)}</select></label>
   <button type="button" className={button} disabled={!p.canUndo||p.readOnly} onClick={p.onUndo}>Deshacer última asignación</button>
   {armed&&<span role="status" className="rounded bg-amber-200 px-2 py-1 font-semibold">Seleccionado para asignar: toque un camión. <button type="button" className={button} onClick={()=>setArmed(null)}>Cancelar</button></span>}
  </div>
  {notice&&<p role="alert" className="rounded border border-amber-500 bg-amber-100 p-2 text-sm font-semibold">{notice}</p>}
  {p.zoneProblem&&<p role="alert" className="text-sm">{p.zoneProblem} <button type="button" className={button} onClick={p.onRetryZones}>Reintentar zonas</button></p>}
  <div className="f2-t2-columns">
   <div className="f2-t2-column" aria-label="Zonas de despacho"><h3>Zona de despacho</h3>
    <button type="button" className={button+' mb-1 w-full text-left'} aria-pressed={!zone} onClick={()=>setZone('')}>Todas · {listed.length}</button>
    {zoneNames.filter(name=>name===zone||orders.some(o=>zoneOf(o)===name&&(showEmpty||!empty(o)))).map(name=>{const list=listed.filter(o=>zoneOf(o)===name),waiting=list.some(o=>zonePending(p.zones,o.id));return <div key={name} className="mb-1 flex gap-1"><button type="button" className={handle} aria-label={'Arrastrar zona '+name} {...dragProps({kind:'zone',id:name})}>⠿</button><button type="button" className={button+' flex-1 py-1 text-left'} aria-pressed={zone===name} onClick={()=>setZone(zone===name?'':name)}><b className="block">{name}</b><span className="block text-xs">{waiting&&'Pendiente de clasificación · '}{list.length} pedido(s) · saldo {list.reduce((n,o)=>n+orderBalance(o),0)} de {list.reduce((n,o)=>n+orderCrates(o),0)} jabas</span></button></div>;})}
   </div>
   <div className="f2-t2-column" aria-label="Pedidos de clientes"><h3 className="flex items-center justify-between gap-2"><span>Pedidos de clientes</span><label className="text-xs font-normal"><input type="checkbox" checked={hide} onChange={e=>setHide(e.target.checked)}/> Ocultar asignados</label></h3>
    <p data-f2-list-count className="text-xs">{listed.length} pedido(s) en la lista{hide&&assignedCount>0?' · '+assignedCount+' asignado(s) oculto(s)':''}{!showEmpty&&emptyCount>0?' · '+emptyCount+' sin cantidades oculto(s)':''}</p>
    {emptyCount>0&&<label className="flex min-h-11 items-center gap-1 text-xs"><input type="checkbox" checked={showEmpty} onChange={e=>setShowEmpty(e.target.checked)}/> Mostrar pedidos sin cantidades ({emptyCount})</label>}
    {(()=>{const open=listed.filter(o=>isUnconfirmedStatus(o.sales_status)).length,voided=listed.filter(o=>!p.eligible(o)).length;return (open>0||voided>0)&&<p data-commercial-note className="rounded border border-amber-400 bg-amber-50 p-1 text-xs">{open>0&&<>{open} de {listed.length} pedidos están en preventa o pendientes de confirmación comercial: se pueden asignar y su estado original se muestra como referencia. </>}{voided>0&&<>{voided} anulado(s) o cancelado(s) no se pueden asignar. </>}El estado comercial no es la verificación técnica del pedido ni la confirmación del camión.</p>;})()}
    {!visible.length&&<p className="p-2 text-sm">{p.orders.length?'No quedan pedidos por asignar en esta selección.':'No hay pedidos verificados de esta jornada.'}</p>}
    {visible.map(o=>{const lines=loadable(o).sort(hensLast),name=text(o.customer_name,'Cliente no disponible');return <article key={o.id} data-order-card={o.id} className="mb-1 rounded border border-zinc-400 bg-white p-1">
     <div className="flex items-center gap-1">{lines.length>0&&<button type="button" className={handle} aria-label={'Arrastrar pedido '+name} {...dragProps({kind:'order',id:o.id})}>⠿</button>}<span className="mr-auto"><b className="block uppercase">{name}</b><span className="block text-xs">{!zone&&zoneOf(o)+' · '}{text(o.display_label,'Sin referencia')}</span></span>{lines.length?<span className="rounded bg-zinc-900 px-2 text-center text-white"><b className="block text-lg leading-tight">{orderBalance(o)}</b><span className="block text-[10px]">de {orderCrates(o)} jabas</span></span>:<span data-f2-order-kind={empty(o)?'empty':'unassignable'} className="rounded border border-zinc-500 px-2 text-center text-xs font-semibold">{empty(o)?'Sin cantidades':'No asignable'}</span>}</div>
     {presaleOnly(o)&&<p className="text-xs font-semibold text-amber-900">Solo tiene cantidad en preventa: no es asignable todavía.</p>}
     {!p.eligible(o)&&<p className="text-xs font-semibold text-amber-900">{p.ineligible(o)}</p>}
     {p.eligible(o)&&isUnconfirmedStatus(o.sales_status)&&<p data-commercial-status className="text-xs text-zinc-600">Estado comercial: {statusLabel(o.sales_status)} (referencia; no impide asignar)</p>}
     {lines.map(t=>{const rest=balanceOf(t.demand,p.plans,o.id,t.line.id);return <div key={t.line.id} className={'flex items-center gap-1 border-t border-zinc-300 text-sm'+(loadTotal(rest)?'':' opacity-60')}><button type="button" className={handle} aria-label={'Arrastrar línea '+supplierText(t)+' de '+name} {...dragProps({kind:'line',id:o.id,lineId:t.line.id})}>⠿</button><span className="mr-auto"><span className="block text-xs uppercase">{supplierText(t)}</span><span className="flex flex-wrap gap-2">{amounts(rest,t.demand,t.line,t.demand.load)}</span></span><button type="button" className={button} aria-label={'Asignar parcial '+supplierText(t)+' de '+name} disabled={p.readOnly||!selected||!loadTotal(rest)} onClick={()=>openSheet([t],selected)}>Parcial</button></div>;})}
     {extraNote(lines.reduce((n,t)=>n+splitExtra(p.plans,o.id,t.line.id,t.demand),0))}
     {o.lines.some(l=>isKilos(l.unit))&&<p className="border-t border-zinc-300 text-xs">Las líneas en KG salen del stock de brasa: no se asignan a camiones.</p>}
     {blocked(o).map(b=><p key={b.line.id} className="border-t border-zinc-300 text-xs"><b>{text(b.line.supplier_name,'Proveedor no informado')} · {text(b.line.product_name,'Producto no informado')}</b>: {[['M',b.line.male_quantity],['H',b.line.female_quantity],['Cant.',b.line.quantity]].filter(([,v])=>Number(v)>0).map(([k,v])=>k+' '+v).join(' · ')} {b.line.unit??''} — <span className="font-semibold text-amber-900">no asignable: {b.reason}</span></p>)}
    </article>;})}
    {pendingSummary.size>0&&<details className="text-xs"><summary className="min-h-11 cursor-pointer font-semibold">Líneas sin equivalencia: {[...pendingSummary.values()].reduce((a,b)=>a+b,0)}</summary><ul>{[...pendingSummary].sort((a,b)=>b[1]-a[1]).map(([key,n])=><li key={key}>{n} · {key}</li>)}</ul></details>}
   </div>
   <div className="f2-t2-column" aria-label="Camiones T2"><h3>Camiones · orden de salida</h3>
    {p.trucks.map((t,i)=><article key={t} data-assignment-truck={t} className={'mb-1 rounded border-2 bg-white p-1 '+(over===t?'border-cyan-700 ring-4 ring-cyan-400':excess(t)?'border-red-600':t===selected?'border-cyan-700':'border-zinc-300')}>
     <div className="flex items-center gap-1"><button type="button" className={handle} aria-label={'Cambiar orden de '+t} {...dragProps({kind:'truck',id:t})} aria-pressed={undefined} disabled={p.readOnly||locked(t)}>≡</button><button type="button" aria-pressed={t===selected} aria-label={'Seleccionar camión '+t} className={button+' flex-1 text-left'} onClick={()=>tapTruck(t)}><b>{i+1}° · {t}</b>{p.fictitious.includes(t)&&<span className="ml-1 text-xs">(ficticio · evaluación)</span>}</button></div>
     {bar(t)}
     <div className="flex items-center gap-1"><button type="button" className={button} aria-label={'Adelantar salida de '+t} disabled={p.readOnly||i===0||locked(t)||locked(p.trucks[i-1])} onClick={()=>p.onTrucks(reorder([...p.trucks],t,p.trucks[i-1])!)}>▲</button><button type="button" className={button} aria-label={'Retrasar salida de '+t} disabled={p.readOnly||i===p.trucks.length-1||locked(t)||locked(p.trucks[i+1])} onClick={()=>p.onTrucks(reorder([...p.trucks],t,p.trucks[i+1])!)}>▼</button>
      <label className="ml-auto text-xs">Capacidad <input aria-label={'Capacidad en jabas de '+t} className="min-h-11 w-16 rounded border border-zinc-400 p-1" inputMode="numeric" disabled={p.readOnly||locked(t)||!!p.masterTruck?.(t)} value={p.capacity(t)||''} onChange={e=>{const v=e.target.value.trim();if(v===''||/^[1-9]\d{0,4}$/.test(v))p.onCapacity(t,v===''?null:Number(v));}}/></label></div>
     {excess(t)>0&&<p role="status" className="rounded bg-red-600 px-1 text-xs font-bold text-white">{overload(t)}</p>}
     {others(t)>0&&<p className="text-xs">Incluye {others(t)} jabas de otros operadores.</p>}
     {locked(t)&&<p className="text-xs font-bold text-emerald-800">CONFIRMADO</p>}
     {taken(t)&&<p className="text-xs font-bold text-emerald-800">CONFIRMADO POR OTRO OPERADOR</p>}
    </article>)}
    <details className="text-sm"><summary className="min-h-11 cursor-pointer font-semibold">Otra referencia de camión</summary><input aria-label="Nueva referencia de tráiler" className="min-h-11 w-full rounded border p-2" maxLength={80} value={newTruck} onChange={e=>setNewTruck(e.target.value)}/><button type="button" className={button} disabled={p.readOnly} onClick={()=>{const v=newTruck.trim();if(!v||p.trucks.includes(v)){setNotice('Indique una referencia nueva.');return;}p.onAddTruck(v);setNewTruck('');setTruck(v);}}>Agregar tráiler</button>
     {!!p.vehicles?.length&&<label className="mt-1 block text-xs">Vehículo del maestro (T1)<select aria-label="Vehículo del maestro" className="min-h-11 w-full rounded border p-2" value="" disabled={p.readOnly} onChange={e=>{const v=p.vehicles!.find(x=>x.id===e.target.value);if(!v)return;if(p.trucks.includes(v.plate)){setNotice('Ese vehículo ya está en la lista.');return;}p.onAddTruck(v.plate,v.id);setTruck(v.plate);}}><option value="">Elija un vehículo</option>{p.vehicles.map(v=><option key={v.id} value={v.id}>{v.plate} · {v.capacity?v.capacity+' jabas':'Capacidad no configurada'}</option>)}</select></label>}</details>
   </div>
   <div className="f2-t2-column" data-t2-detail aria-label="Detalle del camión"><h3>Detalle · {selected}</h3>
    <dl className="grid grid-cols-5 gap-1 text-center text-xs">{[['Total',used(selected)],['Macho',male],['Hembra',female],['Gall./otros',used(selected)-male-female],['Libre',p.capacity(selected)?p.capacity(selected)!-used(selected):'—']].map(([k,v])=><div key={k} className="rounded border border-zinc-300 bg-white"><dt>{k}</dt><dd className="text-lg font-bold">{v}</dd></div>)}</dl>
    {excess(selected)>0&&<p role="alert" className="rounded border-2 border-red-700 bg-red-50 p-2 text-sm font-bold text-red-900">{overload(selected)}</p>}
    {p.sharedProblem&&<p role="alert" className="text-xs font-semibold">{p.sharedProblem}</p>}
    {!isLocked&&!!p.needsVehicle?.(selected)&&<div data-f2-link-vehicle className="rounded border border-amber-600 bg-amber-50 p-1 text-xs"><p className="font-bold">Sin vehículo registrado: no se puede confirmar.</p>{p.vehicles?.some(v=>v.id.startsWith('t2:'))?<select aria-label={'Vincular vehículo a '+selected} className="min-h-11 w-full rounded border border-amber-600 bg-white" value="" disabled={p.readOnly} onChange={e=>{if(e.target.value)p.onLinkVehicle?.(selected,e.target.value);}}><option value="">Vincular vehículo del maestro (conserva la carga)</option>{p.vehicles.filter(v=>v.id.startsWith('t2:')).map(v=><option key={v.id} value={v.id}>{v.plate} · {v.capacity?v.capacity+' jabas':'Capacidad no configurada'}</option>)}</select>:<p>No hay vehículos del maestro disponibles. Regístrelos o libere uno.</p>}</div>}
    {p.onRefreshShared&&<button type="button" className={button} onClick={p.onRefreshShared}>Actualizar camiones</button>}
    {!deliveries.length&&<p className="p-2 text-sm">Suelte aquí una zona, un pedido o una línea para cargar {selected}.</p>}
    {deliveries.map((orderId,i)=>{const o=orderById.get(orderId),mine=own.filter(x=>x.orderId===orderId),targets=o?loadable(o).filter(t=>mine.some(x=>x.lineId===t.line.id)).sort(hensLast):[],name=p.additionalNames?.get(orderId)??text(o?.customer_name,'Pedido no cargado');return <article key={orderId} data-delivery={orderId} className="mt-1 rounded border border-zinc-400 bg-white p-1">
     <div className="flex items-center gap-1"><button type="button" className={handle} aria-label={'Cambiar orden de entrega de '+name} {...dragProps({kind:'delivery',id:orderId})} aria-pressed={undefined} disabled={p.readOnly||isLocked}>≡</button><span className="mr-auto"><b className="block uppercase">{i+1}ª entrega · {name}</b><span className="block text-xs">{o?zoneOf(o):''}</span></span><b>{mine.reduce((n,x)=>n+x.crates,0)} jabas</b>
      <button type="button" className={button} aria-label={'Entregar antes '+name} disabled={p.readOnly||isLocked||i===0} onClick={()=>p.onDeliveries(selected,reorder(deliveries,orderId,deliveries[i-1])!)}>▲</button><button type="button" className={button} aria-label={'Entregar después '+name} disabled={p.readOnly||isLocked||i===deliveries.length-1} onClick={()=>p.onDeliveries(selected,reorder(deliveries,orderId,deliveries[i+1])!)}>▼</button></div>
     {targets.map(t=><div key={t.line.id} className="border-t border-zinc-300 text-sm"><span className="block text-xs uppercase">{supplierText(t)}</span><span className="flex flex-wrap gap-2">{amounts(assignedLoad(p.plans,orderId,t.line.id,t.demand,selected),t.demand,t.line)}</span></div>)}
     {extraNote(targets.reduce((n,t)=>n+splitExtra(p.plans,orderId,t.line.id,t.demand),0))}
     {!isLocked&&o&&<div className="flex gap-1"><button type="button" className={button} disabled={p.readOnly} aria-label={'Ajustar pedido de '+name} onClick={()=>openSheet(targets,selected)}>{taken(selected)?'Ajustar (no disponible)':'Ajustar'}</button><button type="button" className={button} disabled={p.readOnly} aria-label={'Quitar pedido de '+name} onClick={()=>setNotice(p.onLoads(targets.map(t=>({trailer:selected,orderId,line:t.line,load:noLoad()}))))}>Quitar</button></div>}
    </article>;})}
    {p.confirmError?.truck===selected&&!isLocked&&<p role="alert" className="mt-1 rounded border border-red-700 bg-red-50 p-2 text-sm font-semibold text-red-900">{p.confirmError.reason}</p>}
    {isLocked?<p role="status" className="mt-1 rounded bg-emerald-100 p-2 text-sm font-bold">Camión confirmado el {p.confirmed.get(selected)}. La planificación queda fija; los ajustes operativos de cantidad corresponden al pesador autorizado, desde Pesadas.</p>
     :p.confirmRequest?<div role="status" className="mt-1 rounded border-2 border-amber-600 bg-amber-50 p-2 text-sm font-bold">Confirmando {p.confirmRequest.truck}…{p.confirmRequest.status==='uncertain'&&<><p className="font-normal">Sin respuesta del servidor. Se consulta lo guardado antes de permitir otra confirmación.</p><button type="button" className={button} onClick={()=>p.onCheckConfirm?.()}>Consultar estado</button></>}</div>
     :!p.confirmationEnabled?<p className="mt-1 rounded border border-zinc-400 bg-white p-2 text-xs">Confirmación no habilitada: falta comprobar la protección en el servidor.</p>
     :taken(selected)?<p role="status" className="mt-1 rounded bg-amber-100 p-2 text-sm font-bold">Confirmado por otro operador. Retire o traslade sus asignaciones de este camión.</p>
     :p.canConfirm===false?<p role="status" className="mt-1 rounded bg-amber-100 p-2 text-sm font-semibold">Confirman el operador o el supervisor asignados a esta jornada; su usuario no tiene esa asignación.</p>
     :others(selected)>0?<p role="status" className="mt-1 rounded bg-amber-100 p-2 text-sm font-semibold">No se puede confirmar: otro operador tiene {others(selected)} jabas en este camión.</p>
     :confirming===selected?<div role="group" aria-label="Confirmación definitiva" className="mt-1 rounded border-2 border-red-700 bg-red-50 p-2 text-sm"><b>¿Confirmar {selected}? No podrá editarse después.</b>{excess(selected)>0&&<p className="font-semibold text-red-900">{overload(selected)}</p>}<div className="flex gap-1"><button type="button" className={button} onClick={()=>setConfirming('')}>Cancelar</button><button type="button" className={button} disabled={p.readOnly||!own.length} onClick={()=>{p.onConfirm(selected);setConfirming('');}}>Sí, confirmar</button></div></div>
     :<div className="mt-1"><button type="button" className={button+' w-full'} disabled={p.readOnly||!own.length} onClick={()=>setConfirming(selected)}>Confirmar camión</button></div>}
   </div>
  </div>
  {sheet&&<div role="dialog" aria-modal="true" aria-label="Ajustar cantidades" className="fixed inset-0 z-30 flex items-center justify-center bg-black/40 p-2"><div className="max-h-full w-full max-w-2xl overflow-auto rounded-lg border-2 border-cyan-800 bg-white p-2">
   <b>Cantidades en {sheet.truck}</b>
   <div className="flex flex-wrap gap-2"><div className="min-w-0 flex-1">{sheet.targets.map((t,row)=><div key={t.order.id+t.line.id} className="mt-1 border-t border-zinc-300 text-sm"><span className="block text-xs uppercase">{text(t.order.customer_name,'Cliente')} · {supplierText(t)}{t.demand.divisor>1?' · '+cratesOf(sheet.values[row],t.demand.divisor)+' jabas':''}</span><div className="flex flex-wrap gap-1">{PARTS.filter(k=>maxOf(sheet,row,k)>0).map(k=>{const active=sheet.focus?.row===row&&sheet.focus.part===k;return <button key={k} type="button" aria-pressed={active} aria-label={'Cantidad '+partName(k,t.demand,t.line)+' de '+supplierText(t)} className={button+(active?' ring-4 ring-cyan-500':'')} onClick={()=>setSheet({...sheet,focus:{row,part:k}})}>{partName(k,t.demand,t.line)} <b className="text-lg">{sheet.values[row][k]}</b> <small>de {maxOf(sheet,row,k)}{t.demand.divisor>1?' und':''}</small></button>;})}</div></div>)}</div>
    {sheet.focus&&<div className="w-56"><WarehouseT2QaNumericTouchPad resetKey={sheet.focus.row+sheet.focus.part} label="Teclado numérico de asignación" draft={String(sheet.values[sheet.focus.row][sheet.focus.part]||'')} onDraft={draft=>{const {row,part}=sheet.focus!;const value=Math.min(maxOf(sheet,row,part),Number(draft.replace(/\D/g,''))||0);setSheet({...sheet,values:sheet.values.map((v,i)=>i===row?{...v,[part]:value}:v)});}}><button type="button" className={button+' w-full'} onClick={()=>setSheet({...sheet,focus:null})}>Listo</button></WarehouseT2QaNumericTouchPad></div>}</div>
   {notice&&<p role="alert" className="text-sm font-semibold text-red-800">{notice}</p>}
   <div className="mt-2 flex flex-wrap gap-1"><button type="button" className={button} onClick={()=>setSheet({...sheet,focus:null,values:sheet.targets.map((_,row)=>({m:maxOf(sheet,row,'m'),h:maxOf(sheet,row,'h'),s:maxOf(sheet,row,'s')}))})}>Todo el saldo</button><button type="button" className={button} onClick={()=>setSheet({...sheet,focus:null,values:sheet.targets.map(noLoad)})}>Nada</button><button type="button" className={button+' ml-auto'} onClick={()=>{setSheet(null);setNotice('');}}>Cancelar</button><button type="button" className={button} onClick={saveSheet}>Aplicar cantidades</button></div>
  </div></div>}
 </section>;
}
