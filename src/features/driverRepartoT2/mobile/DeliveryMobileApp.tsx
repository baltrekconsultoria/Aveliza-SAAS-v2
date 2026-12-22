import {Fragment,useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {driverRepartoT2QaStopDetails,type DriverRepartoT2QaDeliveryOutcome} from '../driverRepartoT2QaModel';
import {lineBalance,projectionFor,registerOperation,rejectedQuantity,type NewPhoto,type OperationInput} from './operations';
import {photoUrl,preparePhoto} from './photo';
import type {SyncTransport} from './receiver';
import {heldCount,pendingCount,recoverInterrupted,retryRejected,syncPending} from './sync';
import {syncStateLabels,type MobileStore,type StoredOperation,type StoredPhoto} from './types';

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

export function DeliveryMobileApp({owner,openStore,transport,online:forcedOnline,now}:{owner:Owner;openStore:(ownerId:string)=>Promise<MobileStore>;transport:SyncTransport;online?:boolean;now?:()=>Date}){
 const projection=useMemo(()=>projectionFor(owner),[owner]),stops=useMemo(()=>driverRepartoT2QaStopDetails(projection),[projection]);
 const [store,setStore]=useState<MobileStore|null>(null),[ops,setOps]=useState<StoredOperation[]>([]),[screen,setScreen]=useState<'route'|'stop'|'ops'>('route'),[stopId,setStopId]=useState(''),[notice,setNotice]=useState(''),[syncing,setSyncing]=useState(false);
 const [browserOnline,setBrowserOnline]=useState(typeof navigator==='undefined'?true:navigator.onLine),online=forcedOnline??browserOnline;
 const transportRef=useRef(transport);transportRef.current=transport;
 // Una base por usuario: al cambiar de usuario se cierra la anterior y se abre la suya.
 useEffect(()=>{
  let live=true,opened:MobileStore|null=null;setStore(null);setOps([]);setScreen('route');
  void openStore(owner.id).then(async s=>{opened=s;await recoverInterrupted(s);const list=await s.list();if(!live){s.close();return;}setStore(s);setOps(list);});
  return()=>{live=false;opened?.close();};
 },[owner.id,openStore]);
 useEffect(()=>{const on=()=>setBrowserOnline(true),off=()=>setBrowserOnline(false);window.addEventListener('online',on);window.addEventListener('offline',off);return()=>{window.removeEventListener('online',on);window.removeEventListener('offline',off);};},[]);
 const refresh=useCallback(async(s:MobileStore)=>setOps(await s.list()),[]);
 const runSync=useCallback(async(s:MobileStore)=>{
  setSyncing(true);
  try{const r=await syncPending(s,transportRef.current,now);await refresh(s);
   setNotice(r.attempted===0?'No hay operaciones pendientes.':r.stopped?'Sincronización detenida ('+r.stopped+'). Quedan pendientes; se reintentará.':'Sincronizadas '+r.synced+(r.rejected?' · rechazadas '+r.rejected:'')+'.');}
  finally{setSyncing(false);}
 },[now,refresh]);
 // Al recuperar la conexión se sincroniza una vez; también tras guardar si hay conexión.
 const wasOnline=useRef(online);
 useEffect(()=>{if(store&&online&&!wasOnline.current&&pendingCount(ops)>0)void runSync(store);wasOnline.current=online;},[online,store,ops,runSync]);

 const pending=pendingCount(ops),held=heldCount(ops),rejected=ops.filter(o=>o.state==='rejected').length;
 const detail=stops.find(s=>s.stop.id===stopId)??null;
 const statusOf=(id:string)=>{
  const own=ops.filter(o=>o.state!=='rejected'&&o.event.stopId===id),d=own.find(o=>o.event.kind==='DELIVERY');
  if(!d||d.event.kind!=='DELIVERY')return {text:'Sin registrar',cls:'bg-slate-100 text-slate-800'};
  const extra=own.some(o=>o.event.kind==='RETURN')?' · con devolución':'';
  return d.event.outcome==='ENTREGADO'?{text:'Entregado'+extra,cls:'bg-emerald-100 text-emerald-950'}:d.event.outcome==='PARCIAL'?{text:'Parcial'+extra,cls:'bg-amber-100 text-amber-950'}:{text:'Rechazado'+extra,cls:'bg-red-100 text-red-950'};
 };

 return <div data-f2-delivery-mobile className="mx-auto max-w-[430px] bg-slate-50 pb-6 text-slate-950">
  <header className="sticky top-0 z-10 border-b border-slate-300 bg-white p-3">
   <p className="flex items-center justify-between"><b>Mi reparto · {owner.name}</b><span data-f2-connectivity={online?'online':'offline'} className={'rounded px-2 py-1 text-xs font-bold '+(online?'bg-emerald-100 text-emerald-950':'bg-slate-800 text-white')}>{online?'Con conexión':'Sin conexión'}</span></p>
   <p className="text-xs text-slate-600">{projection.route.reference} · {projection.route.routeDate} · {projection.vehicle.plate} · datos ficticios</p>
   <div className="mt-2 flex items-center gap-2"><button type="button" data-f2-sync className={btn+' flex-1'} disabled={!store||syncing||!online||pending===0} onClick={()=>store&&void runSync(store)}>{syncing?'Sincronizando…':'Sincronizar ('+pending+')'}</button>
    <span data-f2-pending-count className="text-sm">{pending} pendiente(s){held>0&&<b data-f2-held-count className="text-amber-900"> · {held} en espera</b>}{rejected>0&&<b className="text-red-800"> · {rejected} rechazada(s)</b>}</span></div>
   <nav aria-label="Secciones" className="mt-2 grid grid-cols-2 gap-2"><button type="button" aria-pressed={screen!=='ops'} className={btn} onClick={()=>setScreen('route')}>Ruta</button><button type="button" aria-pressed={screen==='ops'} className={btn} onClick={()=>setScreen('ops')}>Operaciones ({ops.length})</button></nav>
  </header>
  {notice&&<p role="status" data-f2-notice className="m-3 rounded border border-slate-400 bg-white p-2 text-sm">{notice}</p>}
  {!store&&<p role="status" className="m-3 text-sm">Abriendo el almacén local…</p>}
  {store&&screen==='route'&&<ol className="space-y-2 p-3" aria-label="Paradas de la ruta">{stops.map(d=>{const st=statusOf(d.stop.id);return <li key={d.stop.id}><button type="button" data-f2-stop={d.stop.id} className="w-full rounded border border-slate-400 bg-white p-3 text-left" onClick={()=>{setStopId(d.stop.id);setScreen('stop');setNotice('');}}>
   <span className="flex items-center justify-between"><b>{d.stop.plannedSequence}. {d.customer?.displayName}</b><span className={'rounded px-2 py-0.5 text-xs font-bold '+st.cls}>{st.text}</span></span>
   <span className="block text-sm text-slate-700">{d.customer?.destination} · ventana {d.stop.scheduledWindow} · {d.order?.reference}</span></button></li>;})}</ol>}
  {store&&screen==='stop'&&detail&&<Fragment key={detail.stop.id}><StopPanel store={store} projection={projection} detail={detail} ops={ops} now={now} online={online}
   onBack={()=>setScreen('route')} onSaved={async message=>{setNotice(message);await refresh(store);if(online)void runSync(store);}}/></Fragment>}
  {store&&screen==='ops'&&<section className="space-y-2 p-3" aria-label="Operaciones registradas">{ops.length===0&&<p className="text-sm">Todavía no hay operaciones en este dispositivo.</p>}
   {held>0&&<p data-f2-held-note className="rounded border border-amber-400 bg-amber-50 p-2 text-sm">Las entregas con rechazo y sus devoluciones se guardan aquí, con sus fotografías, hasta que exista el envío acordado. Todavía no las recibe el servidor.</p>}
   {[...ops].reverse().map(o=><article key={o.id} data-f2-op={o.id} data-f2-state={o.state} className="rounded border border-slate-400 bg-white p-3 text-sm">
    <p className="flex items-center justify-between"><b>{kindLabel[o.event.kind]}{o.returnOrigin==='RECHAZO'?' · por rechazo':''}{o.event.kind==='DELIVERY'?' · '+({ENTREGADO:'completa',PARCIAL:'parcial',RECHAZADO:'rechazada'})[o.event.outcome]:''}</b><span className={'rounded px-2 py-0.5 text-xs font-bold '+stateStyle[o.state]}>{o.awaitsContract&&o.state==='pending'?'Pendiente · espera contrato':syncStateLabels[o.state]}</span></p>
    <p>{o.event.productCode} · {o.event.quantity.quantity} {o.event.quantity.unit}{o.event.quantity.kg!==null&&' · '+o.event.quantity.kg+' kg'}{o.event.quantity.birds!==null&&' · '+o.event.quantity.birds+' aves'}{o.event.quantity.crates!==null&&' · '+o.event.quantity.crates+' jabas'}</p>
    <p className="text-xs text-slate-600">Hora del dispositivo {clock(o.deviceTime)} · id {o.id.slice(0,8)}{o.receiptId&&' · acuse '+o.receiptId}</p>
    {o.event.reason&&<p>Motivo: {o.event.reason}</p>}
    {o.event.kind==='RETURN'&&<p className="text-xs text-slate-600">Vinculada a la entrega {o.event.sourceDeliveryEventId.slice(0,8)}{o.returnOrigin==='RECHAZO'&&' · el producto sigue en el camión'}</p>}
    {o.lastError&&o.state==='pending'&&<p className="text-xs text-amber-900">Último intento: {o.lastError}</p>}
    {o.rejection&&<p data-f2-rejection className="text-red-900">Rechazada: {o.rejection}</p>}
    <Thumbs store={store} op={o}/>
    {o.state==='rejected'&&<button type="button" data-f2-retry className={btn+' mt-2'} onClick={async()=>{await retryRejected(store,o.id);await refresh(store);setNotice('La operación volvió a pendientes.');}}>Reintentar</button>}
   </article>)}</section>}
 </div>;
}

function StopPanel({store,projection,detail,ops,now,online,onBack,onSaved}:{store:MobileStore;projection:ReturnType<typeof projectionFor>;detail:ReturnType<typeof driverRepartoT2QaStopDetails>[number];ops:StoredOperation[];now?:()=>Date;online:boolean;onBack:()=>void;onSaved:(message:string)=>Promise<void>}){
 const lines=detail.order?.lines??[];
 const [kind,setKind]=useState<Kind|''>(''),[lineId,setLineId]=useState(lines.length===1?lines[0].id:''),[outcome,setOutcome]=useState<DriverRepartoT2QaDeliveryOutcome>('ENTREGADO');
 const [qty,setQty]=useState(''),[kg,setKg]=useState(''),[birds,setBirds]=useState(''),[crates,setCrates]=useState(''),[reason,setReason]=useState(''),[source,setSource]=useState(''),[receiver,setReceiver]=useState(''),[receiverOrder,setReceiverOrder]=useState('');
 const [rejQty,setRejQty]=useState(''),[rejKg,setRejKg]=useState(''),[rejBirds,setRejBirds]=useState(''),[rejCrates,setRejCrates]=useState('');
 const [photos,setPhotos]=useState<(NewPhoto&{url:string})[]>([]),[error,setError]=useState(''),[saving,setSaving]=useState(false),draft=useRef(crypto.randomUUID());
 const line=lines.find(l=>l.id===lineId)??null,balance=line?lineBalance(projection,ops,line.id):null;
 const delivered=ops.filter(o=>o.state!=='rejected'&&o.event.kind==='DELIVERY'&&o.event.stopId===detail.stop.id&&o.event.originLineId===lineId);
 const complete=kind==='DELIVERY'&&outcome==='ENTREGADO'&&line?String(line.programmedQuantity):qty;
 const rejects=kind==='DELIVERY'&&outcome!=='ENTREGADO',total=kind==='DELIVERY'&&outcome==='RECHAZADO';
 const rejectedValue=total&&line&&balance?String(Math.min(line.programmedQuantity,balance.available)):rejQty;
 const needsPhoto=kind==='RETURN'||rejects,needsReason=kind==='RETURN'||kind==='RELOCATION'||(kind==='DELIVERY'&&outcome!=='ENTREGADO');
 const others=projection.customers.filter(c=>c.id!==detail.customer?.id);
 function reset(){setKind('');setQty('');setKg('');setBirds('');setCrates('');setReason('');setSource('');setReceiver('');setReceiverOrder('');setRejQty('');setRejKg('');setRejBirds('');setRejCrates('');setOutcome('ENTREGADO');photos.forEach(p=>{if(p.url.startsWith('blob:'))URL.revokeObjectURL(p.url);});setPhotos([]);setError('');draft.current=crypto.randomUUID();}
 async function addFiles(files:FileList|null){
  if(!files)return;const taken=(now?.()??new Date()).toISOString(),next:(NewPhoto&{url:string})[]=[];
  for(const f of Array.from(files)){const p=await preparePhoto(f,taken);next.push({...p,url:photoUrl(p.bytes,p.mime)});}
  setPhotos(cur=>[...cur,...next]);
 }
 async function save(){
  if(!kind||!line)return setError('Elija la operación y el producto.');
  const q=complete===''?null:num(complete),opt=(v:string)=>v.trim()===''?null:num(v);
  if(q===null&&!(kind==='DELIVERY'&&outcome==='RECHAZADO'))return setError('Indique una cantidad válida en '+line.unit+'.');
  const k=opt(kg),b=opt(birds),c=opt(crates);
  if((kg.trim()&&k===null)||(birds.trim()&&b===null)||(crates.trim()&&(c===null||!Number.isInteger(c))))return setError('Kg, aves y jabas deben ser números válidos (jabas, enteros).');
  const quantity={quantity:total?0:q??0,unit:line.unit,kg:total?null:k,birds:total?null:b,crates:total?null:c};
  const rq=rejects?num(rejectedValue):null,rk=opt(rejKg),rb=opt(rejBirds),rc=opt(rejCrates);
  if(rejects&&rq===null)return setError('Indique la cantidad rechazada en '+line.unit+'.');
  if(rejects&&((rejKg.trim()&&rk===null)||(rejBirds.trim()&&rb===null)||(rejCrates.trim()&&(rc===null||!Number.isInteger(rc)))))return setError('Kg, aves y jabas rechazados deben ser números válidos (jabas, enteros).');
  const base={stopId:detail.stop.id,lineId:line.id,quantity,reason};
  const input:OperationInput=kind==='DELIVERY'?{kind,...base,outcome,rejected:rejects?{quantity:rq!,unit:line.unit,kg:rk,birds:rb,crates:rc}:undefined}:kind==='RETURN'?{kind,...base,sourceOperationId:source}:{kind,...base,receiverCustomerId:receiver,receiverOrderId:receiverOrder||undefined};
  setSaving(true);setError('');
  try{
   const r=await registerOperation(store,projection,input,photos,{id:draft.current,now});
   if('error' in r){setError(r.error);return;}
   reset();await onSaved(r.operation.awaitsContract?'Guardado en el dispositivo; el rechazo queda en espera del envío acordado.':online?'Guardado en el dispositivo; sincronizando.':'Guardado en el dispositivo sin conexión; quedó pendiente de sincronizar.');
  }finally{setSaving(false);}
 }
 return <section className="space-y-3 p-3" aria-label={'Parada '+detail.stop.plannedSequence}>
  <button type="button" className={btn} onClick={onBack}>← Ruta</button>
  <h2 className="text-lg font-bold">{detail.stop.plannedSequence}. {detail.customer?.displayName}</h2>
  <p className="text-sm text-slate-700">{detail.customer?.destination} · {detail.order?.reference} · ventana {detail.stop.scheduledWindow}</p>
  <ul className="space-y-1" aria-label="Productos del pedido">{lines.map(l=>{const bal=lineBalance(projection,ops,l.id);return <li key={l.id} className="rounded border border-slate-300 bg-white p-2 text-sm"><b>{l.productName}</b> ({l.productCode})<br/>Programado {l.programmedQuantity} {l.unit} · cargado {bal.loaded} · entregado {bal.delivered} · devuelto {bal.returnedByCustomer} · rechazado {rejectedQuantity(ops,l.id)} · recolocado {bal.relocated} · <b>en el camión {bal.available}</b></li>;})}</ul>
  <div role="group" aria-label="Operación" className="grid grid-cols-3 gap-1 text-sm">{(['DELIVERY','RETURN','RELOCATION'] as Kind[]).map(k=><button key={k} type="button" aria-pressed={kind===k} className={btn+' px-1'+(kind===k?' bg-cyan-100':'')} onClick={()=>{setKind(k);setError('');}}>{kindLabel[k]}</button>)}</div>
  {kind&&<form className="space-y-2 rounded border border-cyan-800 bg-white p-3" onSubmit={e=>{e.preventDefault();void save();}}>
   {lines.length>1&&<label className="block text-sm">Producto<select aria-label="Producto" className={field} value={lineId} onChange={e=>setLineId(e.target.value)}><option value="">Seleccione</option>{lines.map(l=><option key={l.id} value={l.id}>{l.productName}</option>)}</select></label>}
   {kind==='DELIVERY'&&<div role="group" aria-label="Resultado de la entrega" className="grid grid-cols-3 gap-2">{(['ENTREGADO','PARCIAL','RECHAZADO'] as const).map(o=><button key={o} type="button" aria-pressed={outcome===o} className={btn+(outcome===o?' bg-cyan-100':'')} onClick={()=>setOutcome(o)}>{o==='ENTREGADO'?'Completa':o==='PARCIAL'?'Parcial':'Rechazo'}</button>)}</div>}
   {kind==='RETURN'&&<label className="block text-sm">Entrega de origen<select aria-label="Entrega de origen" className={field} value={source} onChange={e=>setSource(e.target.value)}><option value="">Seleccione</option>{delivered.map(o=><option key={o.id} value={o.id}>{o.event.quantity.quantity} {o.event.quantity.unit} · {clock(o.deviceTime)}</option>)}</select></label>}
   {kind==='RELOCATION'&&<><label className="block text-sm">Cliente receptor<select aria-label="Cliente receptor" className={field} value={receiver} onChange={e=>{setReceiver(e.target.value);setReceiverOrder('');}}><option value="">Seleccione</option>{others.map(c=><option key={c.id} value={c.id}>{c.displayName}</option>)}</select></label>
    <label className="block text-sm">Pedido receptor<select aria-label="Pedido receptor" className={field} value={receiverOrder} onChange={e=>setReceiverOrder(e.target.value)}><option value="">Pedido rápido nuevo</option>{projection.orders.filter(o=>o.customerId===receiver).map(o=><option key={o.id} value={o.id}>{o.reference}</option>)}</select></label></>}
   {!total&&<label className="block text-sm">{rejects?'Cantidad aceptada':'Cantidad'}{line?' ('+line.unit+')':''}<input aria-label="Cantidad" inputMode="decimal" className={field} value={complete} readOnly={kind==='DELIVERY'&&outcome==='ENTREGADO'} onChange={e=>setQty(e.target.value)}/></label>}
   {!total&&<div className="grid grid-cols-3 gap-2"><label className="text-sm">Kg<input aria-label="Kg" inputMode="decimal" className={field} value={kg} onChange={e=>setKg(e.target.value)}/></label><label className="text-sm">Aves<input aria-label="Aves" inputMode="numeric" className={field} value={birds} onChange={e=>setBirds(e.target.value)}/></label><label className="text-sm">Jabas<input aria-label="Jabas" inputMode="numeric" className={field} value={crates} onChange={e=>setCrates(e.target.value)}/></label></div>}
   {rejects&&<fieldset className="space-y-2 rounded border border-red-300 p-2"><legend className="px-1 text-sm font-semibold">Rechazado · genera una devolución</legend>
    <label className="block text-sm">Cantidad rechazada{line?' ('+line.unit+')':''}<input aria-label="Cantidad rechazada" inputMode="decimal" className={field} value={rejectedValue} readOnly={total} onChange={e=>setRejQty(e.target.value)}/></label>
    <div className="grid grid-cols-3 gap-2"><label className="text-sm">Kg<input aria-label="Kg rechazados" inputMode="decimal" className={field} value={rejKg} onChange={e=>setRejKg(e.target.value)}/></label><label className="text-sm">Aves<input aria-label="Aves rechazadas" inputMode="numeric" className={field} value={rejBirds} onChange={e=>setRejBirds(e.target.value)}/></label><label className="text-sm">Jabas<input aria-label="Jabas rechazadas" inputMode="numeric" className={field} value={rejCrates} onChange={e=>setRejCrates(e.target.value)}/></label></div>
   </fieldset>}
   {needsReason&&<label className="block text-sm">Motivo (obligatorio)<input aria-label="Motivo" className={field} value={reason} onChange={e=>setReason(e.target.value)}/></label>}
   <div className="text-sm"><span>Fotografías{needsPhoto?' (obligatoria)':' (opcional)'}</span>
    <input aria-label="Tomar fotografía" type="file" accept="image/*" capture="environment" multiple className="block min-h-12 w-full" onChange={e=>{void addFiles(e.target.files);e.target.value='';}}/>
    <div className="mt-1 flex flex-wrap gap-1" data-f2-draft-photos>{photos.map((p,i)=><span key={i} className="relative"><img alt={'Fotografía '+(i+1)} src={p.url} className="h-16 w-16 rounded border object-cover"/><button type="button" aria-label={'Quitar fotografía '+(i+1)} className="absolute right-0 top-0 rounded bg-white px-1 text-xs" onClick={()=>setPhotos(cur=>cur.filter((_,j)=>j!==i))}>×</button></span>)}</div></div>
   <p className="text-xs text-slate-600">La hora de la operación es la del dispositivo y queda guardada al confirmar.</p>
   {error&&<p role="alert" data-f2-error className="rounded border border-red-700 bg-red-50 p-2 text-sm text-red-900">{error}</p>}
   {balance&&kind!=='RETURN'&&<p className="text-xs text-slate-600">Disponible en el camión: {balance.available} {line?.unit}</p>}
   <div className="grid grid-cols-2 gap-2"><button type="submit" data-f2-save className={primary} disabled={saving}>Guardar en el dispositivo</button><button type="button" className={btn} onClick={reset}>Cancelar</button></div>
  </form>}
 </section>;
}
