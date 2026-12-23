import {Fragment,useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {driverRepartoT2QaStopDetails,type DriverRepartoT2QaProjection} from '../driverRepartoT2QaModel';
import {FROM_LOAD,groupOf,unexplainedDifference,lineBalance,lineSummary,projectionFor,registerOperation,requestCorrection,returnHistory,returnSources,type LineAttention,type NewPhoto,type OperationInput} from './operations';
import {photoUrl,preparePhoto} from './photo';
import type {SyncTransport} from './receiver';
import {markUnattended,requestFinish,resumeRoute,stopsWithoutResult,unattendedOf} from './routeOutcome';
import {pendingCount,recoverInterrupted,retryRejected,syncPending} from './sync';
import {emptyRouteState,syncStateLabels,type MobileStore,type RouteState,type StoredOperation,type StoredPhoto,type UnattendedStop} from './types';

/**
 * AVZ-RUT-01 · reparto móvil con registro sin conexión. Ruta y clientes ficticios del modelo QA (DRT2-04).
 * Todo se guarda primero en el dispositivo; la sincronización usa un transporte inyectado (simulado en esta versión).
 */
export type Owner={id:string;name:string};
type Kind='DELIVERY'|'RETURN'|'RELOCATION';
const kindLabel:Record<Kind,string>={DELIVERY:'Entrega',RETURN:'Devolución',RELOCATION:'Recolocación'};
const stateStyle={pending:'bg-amber-100 text-amber-950',syncing:'bg-sky-100 text-sky-950',synced:'bg-emerald-100 text-emerald-950',rejected:'bg-red-100 text-red-950'} as const;
const primary='min-h-12 rounded border border-cyan-900 bg-cyan-800 px-3 text-base font-semibold text-white disabled:bg-slate-400';
const field='min-h-12 w-full rounded border border-slate-400 bg-white px-2 text-base text-slate-950';
const btn='min-h-12 rounded border border-cyan-800 bg-white px-3 text-base font-semibold text-cyan-950 disabled:border-slate-300 disabled:text-slate-400';
const num=(v:string)=>{const t=v.trim().replace(',','.');return /^\d{1,7}(\.\d{1,3})?$/.test(t)?Number(t):null;};
const clock=(iso:string)=>new Intl.DateTimeFormat('es-PE',{dateStyle:'short',timeStyle:'medium'}).format(new Date(iso));

function Thumbs({store,op}:{store:MobileStore;op:StoredOperation}){
 const [photos,setPhotos]=useState<StoredPhoto[]>([]);
 useEffect(()=>{let live=true;void store.photos(op.id).then(p=>{if(live)setPhotos(p);});return()=>{live=false;};},[store,op.id,op.state]);
 if(!op.photoIds.length)return null;
 if(op.state==='synced')return <p className="text-xs text-slate-600">{op.photoIds.length} fotografía(s) enviadas; ya no se guardan en el dispositivo.</p>;
 return <div className="flex gap-1" data-f2-photos={op.id}>{photos.map(p=><img key={p.id} alt={'Fotografía de la operación '+op.id.slice(0,8)} src={photoUrl(p.bytes,p.mime)} className="h-16 w-16 rounded border object-cover"/>)}</div>;
}

/** Ruta conectada: cierre real y aviso tras sincronizar. Sin esto la pantalla es la demostración local. */
export interface RouteServer{closed:boolean;settle:(store:MobileStore)=>Promise<void>;synced:()=>void|Promise<void>}
export function DeliveryMobileApp({owner,openStore,transport,online:forcedOnline,now,projection:given,server,onQueue}:{onQueue?:(pending:number,rejected:number)=>void;owner:Owner;openStore:(ownerId:string)=>Promise<MobileStore>;transport:SyncTransport;online?:boolean;now?:()=>Date;projection?:DriverRepartoT2QaProjection;server?:RouteServer}){
 const projection=useMemo(()=>given??projectionFor(owner),[owner,given]),stops=useMemo(()=>driverRepartoT2QaStopDetails(projection),[projection]);
 const [store,setStore]=useState<MobileStore|null>(null),[ops,setOps]=useState<StoredOperation[]>([]),[screen,setScreen]=useState<'route'|'stop'|'ops'|'close'>('route'),[stopId,setStopId]=useState(''),[notice,setNotice]=useState(''),[syncing,setSyncing]=useState(false);
 const [browserOnline,setBrowserOnline]=useState(typeof navigator==='undefined'?true:navigator.onLine),online=forcedOnline??browserOnline;
 const transportRef=useRef(transport);transportRef.current=transport;
 const serverRef=useRef(server);serverRef.current=server;
 const [route,setRoute]=useState<RouteState>(emptyRouteState);
 // Una base por usuario: al cambiar de usuario se cierra la anterior y se abre la suya.
 useEffect(()=>{
  let live=true,opened:MobileStore|null=null;setStore(null);setOps([]);setRoute(emptyRouteState());setScreen('route');
  void openStore(owner.id).then(async s=>{opened=s;await recoverInterrupted(s);const list=await s.list(),state=await s.route();if(!live){s.close();return;}setStore(s);setOps(list);setRoute(state);});
  return()=>{live=false;opened?.close();};
 },[owner.id,openStore]);
 useEffect(()=>{const on=()=>setBrowserOnline(true),off=()=>setBrowserOnline(false);window.addEventListener('online',on);window.addEventListener('offline',off);return()=>{window.removeEventListener('online',on);window.removeEventListener('offline',off);};},[]);
 const refresh=useCallback(async(s:MobileStore)=>{setOps(await s.list());setRoute(await s.route());},[]);
 const runSync=useCallback(async(s:MobileStore)=>{
  setSyncing(true);
  try{const r=await syncPending(s,transportRef.current,now);await refresh(s);if(r.synced)await serverRef.current?.synced();
   if(!r.stopped&&serverRef.current){await serverRef.current.settle(s);await refresh(s);}
   setNotice(r.attempted===0?'No hay operaciones pendientes.':r.stopped?'Sincronización detenida ('+r.stopped+'). Quedan pendientes; se reintentará.':'Sincronizadas '+r.synced+(r.rejected?' · rechazadas '+r.rejected:'')+(r.held?' · retenidas por el servidor '+r.held:'')+'.');}
  finally{setSyncing(false);}
 },[now,refresh]);
 // Al recuperar la conexión se sincroniza una vez; también tras guardar si hay conexión.
 const wasOnline=useRef(online);
 useEffect(()=>{if(store&&online&&!wasOnline.current&&pendingCount(ops)+route.unattended.filter(u=>u.state==='pending').length+(route.finish?.state==='pending'?1:0)>0)void runSync(store);wasOnline.current=online;},[online,store,ops,route,runSync]);
 // Tras reabrir con conexión, lo que quedó por confirmar se envía sin esperar otra desconexión.
 const resumed=useRef<MobileStore|null>(null);
 useEffect(()=>{if(store&&online&&serverRef.current&&resumed.current!==store){resumed.current=store;void store.route().then(x=>{if(x.finish?.state==='pending'||x.unattended.some(u=>u.state==='pending'))void runSync(store);});}},[store,online,runSync]);

 const pending=pendingCount(ops)+route.unattended.filter(u=>u.state==='pending').length+(route.finish?.state==='pending'?1:0),rejected=ops.filter(o=>o.state==='rejected').length;
 const detail=stops.find(s=>s.stop.id===stopId)??null;
 // Solo con el almacén abierto: antes de leerlo, cero no significa que no haya nada pendiente.
 useEffect(()=>{if(store)onQueue?.(pending,rejected);},[store,pending,rejected,onQueue]);
 const statusOf=(id:string)=>{
  const own=ops.filter(o=>o.state!=='rejected'&&o.event.stopId===id),delivered=own.filter(o=>o.event.kind==='DELIVERY'),mark=unattendedOf(route,id);
  // La atención posterior resuelve la parada; la visita fallida queda como antecedente.
  if(mark&&!delivered.length)return mark.state==='rejected'?{text:'No atendida: rechazada por el servidor',cls:'bg-red-100 text-red-950'}:{text:'No atendida'+(mark.state==='pending'?' · por sincronizar':''),cls:'bg-violet-100 text-violet-950'};
  const visit=mark?' · 2.ª visita':'';
  if(!delivered.length)return {text:'Sin atender',cls:'bg-slate-100 text-slate-800'};
  const extra=(own.some(o=>o.event.kind==='RETURN'&&!o.returnOrigin)?' · con devolución':'')+visit;
  if(!own.some(o=>o.returnOrigin==='RECHAZO'))return {text:'Atendido'+extra,cls:'bg-emerald-100 text-emerald-950'};
  return delivered.some(o=>o.event.quantity.quantity>0)?{text:'Atendido con rechazo'+extra,cls:'bg-amber-100 text-amber-950'}:{text:'Rechazado'+extra,cls:'bg-red-100 text-red-950'};
 };

 return <div data-f2-delivery-mobile className="mx-auto max-w-[430px] bg-slate-50 pb-6 text-slate-950">
  <header className="sticky top-0 z-10 border-b border-slate-300 bg-white p-3">
   <p className="flex items-center justify-between"><b>Mi reparto · {owner.name}</b><span data-f2-connectivity={online?'online':'offline'} className={'rounded px-2 py-1 text-xs font-bold '+(online?'bg-emerald-100 text-emerald-950':'bg-slate-800 text-white')}>{online?'Con conexión':'Sin conexión'}</span></p>
   <p className="text-xs text-slate-600">{projection.route.reference} · {projection.route.routeDate} · {projection.vehicle.plate} · {server?'evaluación sintética':'datos ficticios'}</p>
   <div className="mt-2 flex items-center gap-2"><button type="button" data-f2-sync className={btn+' flex-1'} disabled={!store||syncing||!online||pending===0} onClick={()=>store&&void runSync(store)}>{syncing?'Sincronizando…':'Sincronizar ('+pending+')'}</button>
    <span data-f2-pending-count className="text-sm">{pending} pendiente(s){rejected>0&&<b className="text-red-800"> · {rejected} rechazada(s)</b>}</span></div>
   <nav aria-label="Secciones" className="mt-2 grid grid-cols-3 gap-2"><button type="button" aria-pressed={screen==='route'||screen==='stop'} className={btn} onClick={()=>setScreen('route')}>Ruta</button><button type="button" aria-pressed={screen==='ops'} className={btn+' px-1'} onClick={()=>setScreen('ops')}>Operaciones ({ops.length})</button><button type="button" aria-pressed={screen==='close'} className={btn} onClick={()=>setScreen('close')}>Cierre</button></nav>
   {store&&(pending>0||rejected>0||ops.length>0||route.unattended.length>0||!!route.finish)&&<p role="status" data-f2-queue={pending>0?'pending':rejected>0?'rejected':'sent'} className={'mt-2 rounded border p-2 text-sm font-semibold '+(pending>0?'border-amber-500 bg-amber-50 text-amber-950':rejected>0?'border-red-700 bg-red-50 text-red-900':'border-emerald-700 bg-emerald-50 text-emerald-950')}>{pending>0?pending+' registro(s) solo en este dispositivo, sin enviar. '+(syncing?'Enviando…':online?'Pulse «Sincronizar» para enviarlos.':'Se enviarán al recuperar la conexión.'):rejected>0?rejected+' registro(s) rechazado(s) por el servidor: revise «Operaciones».':'Todo lo registrado en este dispositivo está enviado.'}</p>}
  </header>
  {notice&&<p role="status" data-f2-notice className="m-3 rounded border border-slate-400 bg-white p-2 text-sm">{notice}</p>}
  {!store&&<p role="status" className="m-3 text-sm">Abriendo el almacén local…</p>}
  {store&&screen==='route'&&<ol className="space-y-2 p-3" aria-label="Paradas de la ruta">{stops.map(d=>{const st=statusOf(d.stop.id);return <li key={d.stop.id}><button type="button" data-f2-stop={d.stop.id} className="w-full rounded border border-slate-400 bg-white p-3 text-left" onClick={()=>{setStopId(d.stop.id);setScreen('stop');setNotice('');}}>
   <span className="flex items-center justify-between"><b>{d.stop.plannedSequence}. {d.customer?.displayName}</b><span className={'rounded px-2 py-0.5 text-xs font-bold '+st.cls}>{st.text}</span></span>
   <span className="block text-sm text-slate-700">{d.customer?.destination} · ventana {d.stop.scheduledWindow} · {d.order?.reference}</span></button></li>;})}</ol>}
  {store&&screen==='stop'&&detail&&<Fragment key={detail.stop.id}><StopPanel store={store} projection={projection} detail={detail} ops={ops} route={route} now={now} online={online}
   onMark={async reason=>{const r=await markUnattended(store,projection,detail.stop.id,reason,now);if(r.ok===false)return r.error;await refresh(store);setNotice(online?'Parada registrada como no atendida; sincronizando.':'Parada registrada como no atendida en el dispositivo; pendiente de sincronizar.');if(online)void runSync(store);return '';}}
   onBack={()=>setScreen('route')} onSaved={async message=>{setNotice(message);await refresh(store);if(online)void runSync(store);}}/></Fragment>}
  {store&&screen==='ops'&&<section className="space-y-2 p-3" aria-label="Operaciones registradas">{ops.length===0&&<p className="text-sm">Todavía no hay operaciones en este dispositivo.</p>}
   {[...ops].reverse().map(o=><article key={o.id} data-f2-op={o.id} data-f2-state={o.state} className="rounded border border-slate-400 bg-white p-3 text-sm">
    <p className="flex items-center justify-between"><b>{kindLabel[o.event.kind]}{o.returnOrigin==='RECHAZO'?' · por rechazo':''}{o.attentionId&&' · atención '+o.attentionId.slice(0,8)}</b><span className={'rounded px-2 py-0.5 text-xs font-bold '+stateStyle[o.state]}>{syncStateLabels[o.state]}</span></p>
    <p>{o.event.productCode} · {o.event.quantity.quantity} {o.event.quantity.unit}{o.event.quantity.kg!==null&&' · '+o.event.quantity.kg+' kg'}{o.event.quantity.birds!==null&&' · '+o.event.quantity.birds+' aves'}{o.event.quantity.crates!==null&&' · '+o.event.quantity.crates+' jabas'}</p>
    <p className="text-xs text-slate-600">Hora del dispositivo {clock(o.deviceTime)} · id {o.id.slice(0,8)}{o.receiptId&&' · acuse '+o.receiptId}</p>
    {o.presented&&<p className="text-xs text-slate-600">Presentado {o.presented.quantity} {o.presented.unit}</p>}
    {o.differenceReason&&<p className="text-xs">Diferencia de entrega: {o.differenceReason} <span className="text-slate-600">(se envía con la atención)</span></p>}
    {o.sourceReturnId!==undefined&&<p className="text-xs text-slate-600">Procedencia: {o.sourceReturnId?'devolución '+o.sourceReturnId.slice(0,8):'carga inicial'}</p>}
    {o.event.reason&&<p>Motivo: {o.event.reason}</p>}
    {o.event.kind==='RETURN'&&<p className="text-xs text-slate-600">Vinculada a la entrega {o.event.sourceDeliveryEventId.slice(0,8)}{o.returnOrigin==='RECHAZO'&&' · el producto sigue en el camión'}</p>}
    {o.lastError&&o.state==='pending'&&<p className="text-xs text-amber-900">Último intento: {o.lastError}</p>}
    {o.rejection&&<p data-f2-rejection className="text-red-900">Rechazada: {o.rejection}</p>}
    <Thumbs store={store} op={o}/>
    {o.correction&&<p data-f2-correction className="text-amber-900">Corrección solicitada {clock(o.correction.requestedAt)}: {o.correction.text}. Sin anulación: pendiente de permisos y contrato.</p>}
    {o.state==='synced'&&!o.correction&&o.id===(o.attentionId??o.id)&&<CorrectionRequest onSend={async text=>{const r=await requestCorrection(store,o.id,text,now);if('error' in r)return r.error;await refresh(store);setNotice('Solicitud de corrección anotada en el dispositivo; no cambia cantidades.');return '';}}/>}
    {o.state==='rejected'&&<button type="button" data-f2-retry className={btn+' mt-2'} onClick={async()=>{await retryRejected(store,o.id);await refresh(store);setNotice('La operación volvió a pendientes.');}}>Reintentar</button>}
   </article>)}</section>}
  {store&&screen==='close'&&<RouteClose projection={projection} stops={stops} ops={ops} route={route} closed={!!server?.closed} connected={!!server} syncing={syncing}
   onFinish={async()=>{const r=await requestFinish(store,projection,now);if(r.ok===false)return r.error;await refresh(store);if(online)void runSync(store);return '';}}
   onResume={async()=>{await resumeRoute(store);await refresh(store);}}/>}
 </div>;
}

function CorrectionRequest({onSend}:{onSend:(text:string)=>Promise<string>}){
 const [open,setOpen]=useState(false),[text,setText]=useState(''),[error,setError]=useState('');
 if(!open)return <button type="button" data-f2-correct className={btn+' mt-2'} onClick={()=>setOpen(true)}>Solicitar corrección</button>;
 return <div className="mt-2 space-y-2"><label className="block">Qué hay que corregir<input aria-label="Qué hay que corregir" className={field} value={text} onChange={e=>setText(e.target.value)}/></label>
  {error&&<p role="alert" className="text-red-900">{error}</p>}
  <button type="button" data-f2-correct-send className={btn} onClick={async()=>setError(await onSend(text))}>Anotar solicitud</button></div>;
}

/** Cantidades de un producto, cada una por separado. «No presentado» solo se conoce tras la atención. */
function Quantities({s}:{s:ReturnType<typeof lineSummary>}){
 const item=(label:string,value:number|string,strong=false)=><div className="flex justify-between gap-1 border-b border-slate-200"><dt>{label}</dt><dd className={strong?'font-bold':''}>{value}</dd></div>;
 return <><dl className="grid grid-cols-2 gap-x-3">{item('Programado',s.programmed)}{s.adjusted===null&&item('Objetivo operativo','No disponible')}{typeof s.adjusted==='number'&&s.adjusted!==s.programmed&&item('Objetivo ajustado',s.adjusted)}{item('Cargado',s.loaded)}{item('Presentado',s.presented)}{item('Aceptado',s.accepted)}{item('Rechazado',s.rejected)}{item('No presentado',s.attended?s.notPresented:'—')}</dl>
  <dl className="mt-1 grid grid-cols-2 gap-x-3 rounded bg-slate-100 px-1">{item('En el camión',s.onTruck,true)}{item('Aún asignado',s.assigned)}{item('Devoluciones recolocables',s.returns)}{item('Sin asignar',s.unassigned)}{s.returnedLater>0&&item('Devuelto después',s.returnedLater)}{s.relocated>0&&item('Recolocado',s.relocated)}</dl></>;
}

/** Finalización de la ruta: distingue lo registrado en el dispositivo del cierre confirmado por el servidor. */
function RouteClose({projection,stops,ops,route,closed,connected,syncing,onFinish,onResume}:{projection:DriverRepartoT2QaProjection;stops:ReturnType<typeof driverRepartoT2QaStopDetails>;ops:StoredOperation[];route:RouteState;closed:boolean;connected:boolean;syncing:boolean;onFinish:()=>Promise<string>;onResume:()=>Promise<void>}){
 const [error,setError]=useState('');
 const lines=stops.flatMap(d=>(d.order?.lines??[]).map(l=>({customer:d.customer?.displayName,summary:lineSummary(projection,ops,l.id)})));
 const open=stopsWithoutResult(projection,ops,route),name=(id:string)=>stops.find(d=>d.stop.id===id)?.customer?.displayName??id;
 const rejected=ops.filter(o=>o.state==='rejected').length,corrections=new Set(ops.filter(o=>o.correction).map(o=>o.attentionId??o.id)).size;
 const confirmed=closed||route.finish?.state==='confirmed',waiting=!confirmed&&route.finish?.state==='pending';
 return <section className="space-y-2 p-3" aria-label="Cierre de ruta">
  <ul data-f2-close-pending className="rounded border border-slate-400 bg-white p-3 text-sm">
   <li>Paradas sin resultado: <b>{open.length}</b>{open.length>0&&' · '+open.map(s=>name(s.id)).join(', ')}</li>
   <li>Visitas no atendidas: <b>{route.unattended.length}</b>{route.unattended.map(u=><span key={u.stopId} className="block text-xs">{name(u.stopId)} · {clock(u.deviceTime)}: {u.reason}{ops.some(o=>o.state!=='rejected'&&o.event.kind==='DELIVERY'&&o.event.stopId===u.stopId)?' · atendida en una visita posterior':''}{u.state==='pending'?' · por sincronizar':u.state==='rejected'?' · rechazada: '+u.error:''}</span>)}</li>
   <li>Envíos pendientes: <b>{pendingCount(ops)}</b> · operaciones rechazadas: <b>{rejected}</b></li>
   <li>Solicitudes de corrección abiertas: <b>{corrections}</b></li>
   <li>Productos con saldo en el camión: <b>{lines.filter(l=>l.summary.onTruck>0).length}</b></li>
  </ul>
  {lines.map(({customer,summary:s})=><article key={s.line.id} data-f2-close-line={s.line.id} className="rounded border border-slate-300 bg-white p-2 text-sm"><p><b>{s.line.productName}</b> ({s.line.unit}) · {customer}</p><Quantities s={s}/></article>)}
  {!waiting&&<button type="button" data-f2-close className={primary+' w-full'} disabled={!connected||confirmed} onClick={async()=>{setError('');setError(await onFinish());}}>{confirmed?'Ruta cerrada':connected?'Finalizar ruta':'Cerrar ruta'}</button>}
  {error&&<p role="alert" data-f2-close-error className="rounded border border-red-700 bg-red-50 p-2 text-sm text-red-900">{error}</p>}
  {waiting&&<div role="status" data-f2-finish="pending" className="space-y-2 rounded border border-amber-500 bg-amber-50 p-2 text-sm">
   <p><b>Finalización registrada en este dispositivo · pendiente de sincronizar.</b> El servidor todavía no ha confirmado el cierre.</p>
   {route.finish!.problems.length>0&&<ul data-f2-close-blockers className="text-red-900">{route.finish!.problems.map(x=><li key={x}>{x}</li>)}</ul>}
   <button type="button" className={btn} disabled={syncing} onClick={()=>void onResume()}>Reanudar ruta</button></div>}
  {confirmed&&<p role="status" data-f2-finish="confirmed" className="rounded border border-emerald-700 bg-emerald-50 p-2 text-sm"><b>Cierre confirmado por el servidor.</b> El retorno queda pendiente de recepción en almacén; no se registró ningún ingreso ni se liquidó la carga.</p>}
  <p className="text-xs text-slate-600">{connected?'Un solo dispositivo por ruta: el servidor no conoce lo que otro equipo tenga sin enviar.':'El cierre no está habilitado: falta el contrato del servidor. Esta vista no modifica saldos ni registros.'}</p>
 </section>;
}

type ReasonDraft={text:string;quantity:string};
type LineDraft={accepted:string;kg:string;birds:string;crates:string;rejected:string;rkg:string;rbirds:string;rcrates:string;reasons:ReasonDraft[];difference:string};
const blankLine=(accepted=''):LineDraft=>({accepted,kg:'',birds:'',crates:'',rejected:'',rkg:'',rbirds:'',rcrates:'',reasons:[{text:'',quantity:''}],difference:''});
type DraftPhoto=NewPhoto&{url:string};

/** Cantidad y medidas opcionales escritas por el chofer; null si alguna no es un número válido. */
function quantityFrom(unit:string,quantity:string,kg:string,birds:string,crates:string){
 const opt=(v:string)=>v.trim()===''?null:num(v),q=quantity.trim()===''?0:num(quantity),k=opt(kg),b=opt(birds),c=opt(crates);
 const bad=q===null||(kg.trim()&&k===null)||(birds.trim()&&b===null)||(crates.trim()&&(c===null||!Number.isInteger(c)));
 return bad?null:{quantity:q!,unit,kg:k,birds:b,crates:c};
}

function PhotoPicker({label,caption,photos,onAdd,onRemove}:{label:string;caption:string;photos:readonly DraftPhoto[];onAdd:(files:FileList|null)=>void;onRemove:(index:number)=>void}){
 return <div className="text-sm"><span>{caption}</span>
  <input aria-label={label} type="file" accept="image/*" capture="environment" multiple className="block min-h-12 w-full" onChange={e=>{onAdd(e.target.files);e.target.value='';}}/>
  <div className="mt-1 flex flex-wrap gap-1" data-f2-draft-photos>{photos.map((p,i)=><span key={i} className="relative"><img alt={label+' '+(i+1)} src={p.url} className="h-16 w-16 rounded border object-cover"/><button type="button" aria-label={'Quitar '+label.toLowerCase()+' '+(i+1)} className="absolute right-0 top-0 rounded bg-white px-1 text-xs" onClick={()=>onRemove(i)}>×</button></span>)}</div></div>;
}

function StopPanel({store,projection,detail,ops,route,now,online,onBack,onSaved,onMark}:{route:RouteState;onMark:(reason:string)=>Promise<string>;store:MobileStore;projection:DriverRepartoT2QaProjection;detail:ReturnType<typeof driverRepartoT2QaStopDetails>[number];ops:StoredOperation[];now?:()=>Date;online:boolean;onBack:()=>void;onSaved:(message:string)=>Promise<void>}){
 const lines=detail.order?.lines??[];
 const [kind,setKind]=useState<Kind|''>(''),[lineId,setLineId]=useState(lines.length===1?lines[0].id:'');
 const [drafts,setDrafts]=useState<Record<string,LineDraft>>({});
 const [qty,setQty]=useState(''),[kg,setKg]=useState(''),[birds,setBirds]=useState(''),[crates,setCrates]=useState(''),[reason,setReason]=useState(''),[source,setSource]=useState(''),[from,setFrom]=useState(''),[receiver,setReceiver]=useState(''),[receiverOrder,setReceiverOrder]=useState('');
 // «general»: fotografías de la operación; por producto: evidencia de su rechazo.
 const [photos,setPhotos]=useState<Record<string,DraftPhoto[]>>({}),[error,setError]=useState(''),[saving,setSaving]=useState(false),draft=useRef(crypto.randomUUID());
 const mark:UnattendedStop|undefined=unattendedOf(route,detail.stop.id),finishing=!!route.finish;
 const [skipping,setSkipping]=useState(false),[skipReason,setSkipReason]=useState('');
 const line=lines.find(l=>l.id===lineId)??null,balance=line?lineBalance(projection,ops,line.id):null;
 const attended=ops.some(o=>o.state!=='rejected'&&o.event.kind==='DELIVERY'&&o.event.stopId===detail.stop.id);
 const delivered=ops.filter(o=>o.state!=='rejected'&&o.event.kind==='DELIVERY'&&o.event.stopId===detail.stop.id&&o.event.originLineId===lineId&&o.event.quantity.quantity>0);
 // En la ruta conectada solo recibe otro pedido de la ruta que lleve el mismo producto.
 const receives=(customerId:string)=>projection.orders.filter(o=>o.customerId===customerId&&(!projection.connected||o.lines.some(l=>l.productCode===line?.productCode)));
 const others=projection.customers.filter(c=>c.id!==detail.customer?.id&&(!projection.connected||receives(c.id).length>0));
 // La diferencia se mira por producto (puede tener varias pesadas) y se pide una sola vez.
 const openDifference=(l:(typeof lines)[number])=>{const group=lines.filter(x=>groupOf(x)===groupOf(l));
  return group[0].id!==l.id?0:unexplainedDifference(group,group.reduce((n,x)=>n+(num(drafts[x.id]?.accepted??'')??0),0),group.reduce((n,x)=>n+(num(drafts[x.id]?.rejected??'')??0),0));};
 const revoke=(list:readonly DraftPhoto[])=>list.forEach(p=>{if(p.url.startsWith('blob:'))URL.revokeObjectURL(p.url);});
 function reset(){setKind('');setDrafts({});setQty('');setKg('');setBirds('');setCrates('');setReason('');setSource('');setFrom('');setReceiver('');setReceiverOrder('');Object.values(photos).forEach(revoke);setPhotos({});setError('');draft.current=crypto.randomUUID();}
 // La atención propone lo programado que haya en el camión; el chofer lo cambia libremente.
 function choose(k:Kind){
  setKind(k);setError('');
  if(k==='DELIVERY'&&!Object.keys(drafts).length)setDrafts(Object.fromEntries(lines.map(l=>[l.id,blankLine(String(Math.max(0,Math.min(projection.connected?l.loadedQuantity:l.programmedQuantity,lineBalance(projection,ops,l.id).available))))])));
 }
 const edit=(id:string,key:Exclude<keyof LineDraft,'reasons'>)=>(e:{target:{value:string}})=>setDrafts(cur=>({...cur,[id]:{...cur[id],[key]:e.target.value}}));
 const setReasons=(id:string,change:(list:ReasonDraft[])=>ReasonDraft[])=>setDrafts(cur=>({...cur,[id]:{...cur[id],reasons:change(cur[id].reasons)}}));
 const editReason=(id:string,index:number,key:keyof ReasonDraft)=>(e:{target:{value:string}})=>{const value=e.target.value;setReasons(id,list=>list.map((r,i)=>i===index?{...r,[key]:value}:r));};
 async function addFiles(key:string,files:FileList|null){
  if(!files)return;const taken=(now?.()??new Date()).toISOString(),next:DraftPhoto[]=[];
  try{for(const f of Array.from(files)){const p=await preparePhoto(f,taken);next.push({...p,url:photoUrl(p.bytes,p.mime)});}}
  catch(e){setError(e instanceof Error?e.message:'No se pudo leer la fotografía.');}
  setPhotos(cur=>({...cur,[key]:[...cur[key]??[],...next]}));
 }
 const picker=(key:string,label:string,caption:string)=><PhotoPicker label={label} caption={caption} photos={photos[key]??[]} onAdd={f=>void addFiles(key,f)} onRemove={i=>setPhotos(cur=>({...cur,[key]:cur[key].filter((_,j)=>j!==i)}))}/>;
 function input():OperationInput|string{
  if(kind==='DELIVERY'){
   const items:LineAttention[]=[];
   for(const l of lines){
    const d=drafts[l.id],accepted=quantityFrom(l.unit,d.accepted,d.kg,d.birds,d.crates),rejected=quantityFrom(l.unit,d.rejected,d.rkg,d.rbirds,d.rcrates);
    if(!accepted||!rejected)return 'Revise las cantidades de '+l.productName+': deben ser números válidos (jabas, enteros).';
    // Filas de motivo vacías no cuentan; con un solo motivo, la cantidad vacía es todo lo rechazado.
    const reasons=d.reasons.filter(r=>r.text.trim()||r.quantity.trim()).map(r=>({text:r.text,quantity:r.quantity.trim()?num(r.quantity)??0:null}));
    items.push({lineId:l.id,accepted,rejected:rejected.quantity>0?rejected:null,reasons,differenceReason:d.difference,photos:photos[l.id]});
   }
   return {kind,stopId:detail.stop.id,lines:items};
  }
  if(!kind||!line)return 'Elija la operación y el producto.';
  const quantity=quantityFrom(line.unit,qty,kg,birds,crates);
  if(!quantity||!qty.trim())return 'Indique una cantidad válida en '+line.unit+' (jabas, enteros).';
  return kind==='RETURN'?{kind,stopId:detail.stop.id,lineId:line.id,quantity,reason,sourceOperationId:source}
   :{kind,stopId:detail.stop.id,lineId:line.id,quantity,reason,source:from,receiverCustomerId:receiver,receiverOrderId:receiverOrder||undefined};
 }
 async function save(){
  const value=input();if(typeof value==='string')return setError(value);
  setSaving(true);setError('');
  try{
   const r=await registerOperation(store,projection,value,photos.general??[],{id:draft.current,now});
   if('error' in r){setError(r.error);return;}
   reset();await onSaved(online?'Guardado en el dispositivo; sincronizando.':'Guardado en el dispositivo sin conexión; quedó pendiente de sincronizar.');
  }finally{setSaving(false);}
 }
 const small=(id:string,label:string,key:Exclude<keyof LineDraft,'reasons'>,name:string)=><label className="text-sm">{label}<input aria-label={label+' · '+name} inputMode="decimal" className={field} value={drafts[id][key]} onChange={edit(id,key)}/></label>;
 return <section className="space-y-3 p-3" aria-label={'Parada '+detail.stop.plannedSequence}>
  <button type="button" className={btn} onClick={onBack}>← Ruta</button>
  <h2 className="text-lg font-bold">{detail.stop.plannedSequence}. {detail.customer?.displayName}</h2>
  <p className="text-sm text-slate-700">{detail.customer?.destination} · {detail.order?.reference} · ventana {detail.stop.scheduledWindow}</p>
  <ul className="space-y-1" aria-label="Productos del pedido">{lines.map(l=>{const returns=returnHistory(ops,l.id);return <li key={l.id} data-f2-summary={l.id} className="rounded border border-slate-300 bg-white p-2 text-sm"><p><b>{l.productName}</b> ({l.productCode}) · {l.unit}</p><Quantities s={lineSummary(projection,ops,l.id)}/>
   {returns.length>0&&<ul aria-label={'Devoluciones de '+l.productName} className="mt-1 text-xs text-slate-700">{returns.map(({operation:o,moves,remaining})=><li key={o.id} data-f2-return={o.id}>{o.returnOrigin?'Rechazo':'Devolución'} {o.id.slice(0,8)}: {o.event.quantity.quantity} · {moves.map(m=>'recolocado '+m.event.quantity.quantity+' a '+(projection.customers.find(c=>m.event.kind==='RELOCATION'&&c.id===m.event.receiverCustomerId)?.displayName??'otro cliente')+' · ').join('')}quedan {remaining}</li>)}</ul>}</li>;})}</ul>
  <div role="group" aria-label="Operación" className="grid grid-cols-3 gap-1 text-sm">{(['DELIVERY','RETURN','RELOCATION'] as Kind[]).map(k=><button key={k} type="button" aria-pressed={kind===k} disabled={finishing||k==='DELIVERY'&&attended} className={btn+' px-1'+(kind===k?' bg-cyan-100':'')} onClick={()=>choose(k)}>{kindLabel[k]}</button>)}</div>
  {mark&&<p role="status" data-f2-unattended={mark.state} className="rounded border border-violet-500 bg-violet-50 p-2 text-sm"><b>Visita no atendida</b> ({clock(mark.deviceTime)}): {mark.reason} · {mark.state==='pending'?'pendiente de sincronizar':mark.state==='synced'?'recibida por el servidor':'rechazada: '+mark.error}. {attended?'Atendida en una visita posterior.':finishing?'El pedido conserva su cantidad pendiente.':'El pedido conserva su cantidad pendiente; puede registrar la entrega mientras la ruta siga abierta.'}</p>}
  {projection.connected&&!finishing&&!attended&&(!mark||mark.state==='rejected')&&(skipping
   ?<form className="space-y-2 rounded border border-violet-700 bg-white p-3" onSubmit={async e=>{e.preventDefault();setError('');const problem=await onMark(skipReason);if(problem)setError(problem);else{setSkipping(false);setSkipReason('');reset();}}}>
     <label className="block text-sm">Motivo por el que no se atendió (obligatorio)<input aria-label="Motivo de la no atención" className={field} value={skipReason} onChange={e=>setSkipReason(e.target.value)}/></label>
     <p className="text-xs text-slate-600">No registra entrega, rechazo ni devolución: el producto sigue en el camión y asignado al pedido.</p>
     <div className="flex gap-2"><button type="submit" className={primary+' flex-1'}>Registrar como no atendida</button><button type="button" className={btn} onClick={()=>{setSkipping(false);setError('');}}>Cancelar</button></div>
     {error&&<p role="alert" className="text-sm text-red-800">{error}</p>}</form>
   :<button type="button" data-f2-skip className={btn+' w-full'} onClick={()=>{reset();setSkipping(true);}}>No atendida…</button>)}
  {kind&&!finishing&&<form className="space-y-2 rounded border border-cyan-800 bg-white p-3" onSubmit={e=>{e.preventDefault();void save();}}>
   {kind!=='DELIVERY'&&lines.length>1&&<label className="block text-sm">Producto<select aria-label="Producto" className={field} value={lineId} onChange={e=>{setLineId(e.target.value);setSource('');setFrom('');}}><option value="">Seleccione</option>{lines.map(l=><option key={l.id} value={l.id}>{l.productName}</option>)}</select></label>}
   {kind==='DELIVERY'&&lines.map(l=>drafts[l.id]&&<fieldset key={l.id} data-f2-line={l.id} className="space-y-2 rounded border border-slate-300 p-2"><legend className="px-1 text-sm font-semibold">{l.productName} ({l.unit})</legend>
    <div className="grid grid-cols-2 gap-2">{small(l.id,'Aceptado','accepted',l.productName)}{small(l.id,'Rechazado','rejected',l.productName)}</div>
    <p data-f2-presented className="text-sm">Presentado (aceptado + rechazado): <b>{((num(drafts[l.id].accepted)??0)*1000+(num(drafts[l.id].rejected)??0)*1000)/1000}</b> {l.unit} · programado {l.programmedQuantity}{typeof l.adjustedQuantity==='number'&&l.adjustedQuantity!==l.programmedQuantity?' · objetivo ajustado '+l.adjustedQuantity:''}</p>
    <div className="grid grid-cols-3 gap-2">{small(l.id,'Kg','kg',l.productName)}{small(l.id,'Aves','birds',l.productName)}{small(l.id,'Jabas','crates',l.productName)}</div>
    {drafts[l.id].rejected.trim()!==''&&drafts[l.id].rejected.trim()!=='0'&&<div className="space-y-2 rounded border border-red-300 p-2"><p className="text-sm font-semibold">Lo rechazado genera una devolución y sigue en el camión.</p>
     <div className="grid grid-cols-3 gap-2">{small(l.id,'Kg rechazados','rkg',l.productName)}{small(l.id,'Aves rechazadas','rbirds',l.productName)}{small(l.id,'Jabas rechazadas','rcrates',l.productName)}</div>
     {drafts[l.id].reasons.map((r,i)=>{const suffix=l.productName+(i?' ('+(i+1)+')':'');return <div key={i} className="grid grid-cols-[1fr_5rem] gap-2">
      <label className="text-sm">Motivo (obligatorio)<input aria-label={'Motivo del rechazo · '+suffix} className={field} value={r.text} onChange={editReason(l.id,i,'text')}/></label>
      <label className="text-sm">Cantidad<input aria-label={'Cantidad del motivo · '+suffix} inputMode="decimal" placeholder={i===0&&drafts[l.id].reasons.length===1?'todo':''} className={field} value={r.quantity} onChange={editReason(l.id,i,'quantity')}/></label></div>;})}
     <div className="flex gap-2"><button type="button" aria-label={'Añadir motivo · '+l.productName} className={btn} onClick={()=>setReasons(l.id,list=>[...list,{text:'',quantity:''}])}>Añadir motivo</button>
      {drafts[l.id].reasons.length>1&&<button type="button" aria-label={'Quitar motivo · '+l.productName} className={btn} onClick={()=>setReasons(l.id,list=>list.slice(0,-1))}>Quitar último</button>}</div>
     {drafts[l.id].reasons.length>1&&<p data-f2-reason-total className="text-sm">Motivos: {drafts[l.id].reasons.reduce((n,r)=>n+Math.round((num(r.quantity)??0)*1000),0)/1000} de {num(drafts[l.id].rejected)??0} rechazadas</p>}
     {picker(l.id,'Fotografía del rechazo · '+l.productName,'Fotografías del rechazo (obligatoria)')}</div>}
    {openDifference(l)!==0&&<label className="block text-sm">Motivo de la diferencia con lo programado ({projection.connected?'obligatorio':'opcional'})<input aria-label={'Motivo de la diferencia · '+l.productName} className={field} value={drafts[l.id].difference} onChange={edit(l.id,'difference')}/><span className="text-xs text-slate-600">{openDifference(l)>0?'Faltan ':'Sobran '}{Math.abs(openDifference(l))} {l.unit} que ni el rechazo ni el cierre de carga explican.</span></label>}
   </fieldset>)}
   {kind==='RETURN'&&<label className="block text-sm">Entrega de origen<select aria-label="Entrega de origen" className={field} value={source} onChange={e=>setSource(e.target.value)}><option value="">Seleccione</option>{delivered.map(o=><option key={o.id} value={o.id}>{o.event.quantity.quantity} {o.event.quantity.unit} · {clock(o.deviceTime)}</option>)}</select></label>}
   {kind==='RELOCATION'&&<><label className="block text-sm">Procedencia<select aria-label="Procedencia" className={field} value={from} onChange={e=>setFrom(e.target.value)}><option value="">Seleccione</option>{!projection.connected&&<option value={FROM_LOAD}>Carga inicial</option>}{line&&returnSources(ops,line.id).map(s=><option key={s.operation.id} value={s.operation.id}>{(s.operation.returnOrigin?'Rechazo ':'Devolución ')+s.operation.id.slice(0,8)+' · quedan '+s.remaining+' '+line.unit}</option>)}</select></label>
    <label className="block text-sm">Cliente receptor<select aria-label="Cliente receptor" className={field} value={receiver} onChange={e=>{setReceiver(e.target.value);setReceiverOrder('');}}><option value="">Seleccione</option>{others.map(c=><option key={c.id} value={c.id}>{c.displayName}</option>)}</select></label>
    <label className="block text-sm">Pedido receptor<select aria-label="Pedido receptor" className={field} value={receiverOrder} onChange={e=>setReceiverOrder(e.target.value)}><option value="">{projection.connected?'Seleccione':'Pedido rápido nuevo'}</option>{receives(receiver).map(o=><option key={o.id} value={o.id}>{o.reference}</option>)}</select></label></>}
   {kind!=='DELIVERY'&&<><label className="block text-sm">Cantidad{line?' ('+line.unit+')':''}<input aria-label="Cantidad" inputMode="decimal" className={field} value={qty} onChange={e=>setQty(e.target.value)}/></label>
    <div className="grid grid-cols-3 gap-2"><label className="text-sm">Kg<input aria-label="Kg" inputMode="decimal" className={field} value={kg} onChange={e=>setKg(e.target.value)}/></label><label className="text-sm">Aves<input aria-label="Aves" inputMode="numeric" className={field} value={birds} onChange={e=>setBirds(e.target.value)}/></label><label className="text-sm">Jabas<input aria-label="Jabas" inputMode="numeric" className={field} value={crates} onChange={e=>setCrates(e.target.value)}/></label></div>
    <label className="block text-sm">Motivo (obligatorio)<input aria-label="Motivo" className={field} value={reason} onChange={e=>setReason(e.target.value)}/></label></>}
   {picker('general','Tomar fotografía','Fotografías'+(kind==='RETURN'?' (obligatoria)':' (opcional)'))}
   <p className="text-xs text-slate-600">La hora de la operación es la del dispositivo y queda guardada al confirmar.</p>
   {error&&<p role="alert" data-f2-error className="rounded border border-red-700 bg-red-50 p-2 text-sm text-red-900">{error}</p>}
   {balance&&kind==='RELOCATION'&&<p className="text-xs text-slate-600">Disponible en el camión: {balance.available} {line?.unit}</p>}
   <div className="grid grid-cols-2 gap-2"><button type="submit" data-f2-save className={primary} disabled={saving}>Guardar en el dispositivo</button><button type="button" className={btn} onClick={reset}>Cancelar</button></div>
  </form>}
 </section>;
}
