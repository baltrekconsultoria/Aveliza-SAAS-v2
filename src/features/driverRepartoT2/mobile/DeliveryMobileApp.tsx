import {Fragment,useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {driverRepartoT2QaStopDetails} from '../driverRepartoT2QaModel';
import {FROM_LOAD,lineBalance,projectionFor,registerOperation,rejectedQuantity,returnSources,type LineAttention,type NewPhoto,type OperationInput} from './operations';
import {photoUrl,preparePhoto} from './photo';
import type {SyncTransport} from './receiver';
import {pendingCount,recoverInterrupted,retryRejected,syncPending} from './sync';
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

 const pending=pendingCount(ops),rejected=ops.filter(o=>o.state==='rejected').length;
 const detail=stops.find(s=>s.stop.id===stopId)??null;
 const statusOf=(id:string)=>{
  const own=ops.filter(o=>o.state!=='rejected'&&o.event.stopId===id),delivered=own.filter(o=>o.event.kind==='DELIVERY');
  if(!delivered.length)return {text:'Sin atender',cls:'bg-slate-100 text-slate-800'};
  const extra=own.some(o=>o.event.kind==='RETURN'&&!o.returnOrigin)?' · con devolución':'';
  if(!own.some(o=>o.returnOrigin==='RECHAZO'))return {text:'Atendido'+extra,cls:'bg-emerald-100 text-emerald-950'};
  return delivered.some(o=>o.event.quantity.quantity>0)?{text:'Atendido con rechazo'+extra,cls:'bg-amber-100 text-amber-950'}:{text:'Rechazado'+extra,cls:'bg-red-100 text-red-950'};
 };

 return <div data-f2-delivery-mobile className="mx-auto max-w-[430px] bg-slate-50 pb-6 text-slate-950">
  <header className="sticky top-0 z-10 border-b border-slate-300 bg-white p-3">
   <p className="flex items-center justify-between"><b>Mi reparto · {owner.name}</b><span data-f2-connectivity={online?'online':'offline'} className={'rounded px-2 py-1 text-xs font-bold '+(online?'bg-emerald-100 text-emerald-950':'bg-slate-800 text-white')}>{online?'Con conexión':'Sin conexión'}</span></p>
   <p className="text-xs text-slate-600">{projection.route.reference} · {projection.route.routeDate} · {projection.vehicle.plate} · datos ficticios</p>
   <div className="mt-2 flex items-center gap-2"><button type="button" data-f2-sync className={btn+' flex-1'} disabled={!store||syncing||!online||pending===0} onClick={()=>store&&void runSync(store)}>{syncing?'Sincronizando…':'Sincronizar ('+pending+')'}</button>
    <span data-f2-pending-count className="text-sm">{pending} pendiente(s){rejected>0&&<b className="text-red-800"> · {rejected} rechazada(s)</b>}</span></div>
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
   {[...ops].reverse().map(o=><article key={o.id} data-f2-op={o.id} data-f2-state={o.state} className="rounded border border-slate-400 bg-white p-3 text-sm">
    <p className="flex items-center justify-between"><b>{kindLabel[o.event.kind]}{o.returnOrigin==='RECHAZO'?' · por rechazo':''}{o.attentionId&&' · atención '+o.attentionId.slice(0,8)}</b><span className={'rounded px-2 py-0.5 text-xs font-bold '+stateStyle[o.state]}>{syncStateLabels[o.state]}</span></p>
    <p>{o.event.productCode} · {o.event.quantity.quantity} {o.event.quantity.unit}{o.event.quantity.kg!==null&&' · '+o.event.quantity.kg+' kg'}{o.event.quantity.birds!==null&&' · '+o.event.quantity.birds+' aves'}{o.event.quantity.crates!==null&&' · '+o.event.quantity.crates+' jabas'}</p>
    <p className="text-xs text-slate-600">Hora del dispositivo {clock(o.deviceTime)} · id {o.id.slice(0,8)}{o.receiptId&&' · acuse '+o.receiptId}</p>
    {o.presented&&<p className="text-xs text-slate-600">Presentado {o.presented.quantity} {o.presented.unit}</p>}
    {o.sourceReturnId!==undefined&&<p className="text-xs text-slate-600">Procedencia: {o.sourceReturnId?'devolución '+o.sourceReturnId.slice(0,8):'carga inicial'}</p>}
    {o.event.reason&&<p>Motivo: {o.event.reason}</p>}
    {o.event.kind==='RETURN'&&<p className="text-xs text-slate-600">Vinculada a la entrega {o.event.sourceDeliveryEventId.slice(0,8)}{o.returnOrigin==='RECHAZO'&&' · el producto sigue en el camión'}</p>}
    {o.lastError&&o.state==='pending'&&<p className="text-xs text-amber-900">Último intento: {o.lastError}</p>}
    {o.rejection&&<p data-f2-rejection className="text-red-900">Rechazada: {o.rejection}</p>}
    <Thumbs store={store} op={o}/>
    {o.state==='rejected'&&<button type="button" data-f2-retry className={btn+' mt-2'} onClick={async()=>{await retryRejected(store,o.id);await refresh(store);setNotice('La operación volvió a pendientes.');}}>Reintentar</button>}
   </article>)}</section>}
 </div>;
}

type LineDraft={presented:string;accepted:string;kg:string;birds:string;crates:string;rejected:string;rkg:string;rbirds:string;rcrates:string;reason:string};
const blankLine=(accepted=''):LineDraft=>({presented:'',accepted,kg:'',birds:'',crates:'',rejected:'',rkg:'',rbirds:'',rcrates:'',reason:''});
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

function StopPanel({store,projection,detail,ops,now,online,onBack,onSaved}:{store:MobileStore;projection:ReturnType<typeof projectionFor>;detail:ReturnType<typeof driverRepartoT2QaStopDetails>[number];ops:StoredOperation[];now?:()=>Date;online:boolean;onBack:()=>void;onSaved:(message:string)=>Promise<void>}){
 const lines=detail.order?.lines??[];
 const [kind,setKind]=useState<Kind|''>(''),[lineId,setLineId]=useState(lines.length===1?lines[0].id:'');
 const [drafts,setDrafts]=useState<Record<string,LineDraft>>({});
 const [qty,setQty]=useState(''),[kg,setKg]=useState(''),[birds,setBirds]=useState(''),[crates,setCrates]=useState(''),[reason,setReason]=useState(''),[source,setSource]=useState(''),[from,setFrom]=useState(''),[receiver,setReceiver]=useState(''),[receiverOrder,setReceiverOrder]=useState('');
 // «general»: fotografías de la operación; por producto: evidencia de su rechazo.
 const [photos,setPhotos]=useState<Record<string,DraftPhoto[]>>({}),[error,setError]=useState(''),[saving,setSaving]=useState(false),draft=useRef(crypto.randomUUID());
 const line=lines.find(l=>l.id===lineId)??null,balance=line?lineBalance(projection,ops,line.id):null;
 const attended=ops.some(o=>o.state!=='rejected'&&o.event.kind==='DELIVERY'&&o.event.stopId===detail.stop.id);
 const delivered=ops.filter(o=>o.state!=='rejected'&&o.event.kind==='DELIVERY'&&o.event.stopId===detail.stop.id&&o.event.originLineId===lineId&&o.event.quantity.quantity>0);
 const others=projection.customers.filter(c=>c.id!==detail.customer?.id);
 const revoke=(list:readonly DraftPhoto[])=>list.forEach(p=>{if(p.url.startsWith('blob:'))URL.revokeObjectURL(p.url);});
 function reset(){setKind('');setDrafts({});setQty('');setKg('');setBirds('');setCrates('');setReason('');setSource('');setFrom('');setReceiver('');setReceiverOrder('');Object.values(photos).forEach(revoke);setPhotos({});setError('');draft.current=crypto.randomUUID();}
 // La atención propone lo programado que haya en el camión; el chofer lo cambia libremente.
 function choose(k:Kind){
  setKind(k);setError('');
  if(k==='DELIVERY'&&!Object.keys(drafts).length)setDrafts(Object.fromEntries(lines.map(l=>[l.id,blankLine(String(Math.max(0,Math.min(l.programmedQuantity,lineBalance(projection,ops,l.id).available))))])));
 }
 const edit=(id:string,key:keyof LineDraft)=>(e:{target:{value:string}})=>setDrafts(cur=>({...cur,[id]:{...cur[id],[key]:e.target.value}}));
 async function addFiles(key:string,files:FileList|null){
  if(!files)return;const taken=(now?.()??new Date()).toISOString(),next:DraftPhoto[]=[];
  for(const f of Array.from(files)){const p=await preparePhoto(f,taken);next.push({...p,url:photoUrl(p.bytes,p.mime)});}
  setPhotos(cur=>({...cur,[key]:[...cur[key]??[],...next]}));
 }
 const picker=(key:string,label:string,caption:string)=><PhotoPicker label={label} caption={caption} photos={photos[key]??[]} onAdd={f=>void addFiles(key,f)} onRemove={i=>setPhotos(cur=>({...cur,[key]:cur[key].filter((_,j)=>j!==i)}))}/>;
 function input():OperationInput|string{
  if(kind==='DELIVERY'){
   const items:LineAttention[]=[];
   for(const l of lines){
    const d=drafts[l.id],accepted=quantityFrom(l.unit,d.accepted,d.kg,d.birds,d.crates),rejected=quantityFrom(l.unit,d.rejected,d.rkg,d.rbirds,d.rcrates),presented=d.presented.trim()?quantityFrom(l.unit,d.presented,'','',''):null;
    if(!accepted||!rejected||d.presented.trim()&&!presented)return 'Revise las cantidades de '+l.productName+': deben ser números válidos (jabas, enteros).';
    items.push({lineId:l.id,accepted,presented,rejected:rejected.quantity>0?rejected:null,reason:d.reason,photos:photos[l.id]});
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
 const small=(id:string,label:string,key:keyof LineDraft,name:string)=><label className="text-sm">{label}<input aria-label={label+' · '+name} inputMode="decimal" className={field} value={drafts[id][key]} onChange={edit(id,key)}/></label>;
 return <section className="space-y-3 p-3" aria-label={'Parada '+detail.stop.plannedSequence}>
  <button type="button" className={btn} onClick={onBack}>← Ruta</button>
  <h2 className="text-lg font-bold">{detail.stop.plannedSequence}. {detail.customer?.displayName}</h2>
  <p className="text-sm text-slate-700">{detail.customer?.destination} · {detail.order?.reference} · ventana {detail.stop.scheduledWindow}</p>
  <ul className="space-y-1" aria-label="Productos del pedido">{lines.map(l=>{const bal=lineBalance(projection,ops,l.id),shown=ops.filter(o=>o.state!=='rejected'&&o.event.originLineId===l.id&&o.presented).reduce((n,o)=>n+o.presented!.quantity,0);return <li key={l.id} className="rounded border border-slate-300 bg-white p-2 text-sm"><b>{l.productName}</b> ({l.productCode})<br/>Programado {l.programmedQuantity} {l.unit} · cargado {bal.loaded} · presentado {shown} · entregado {bal.delivered} · devuelto {bal.returnedByCustomer} · rechazado {rejectedQuantity(ops,l.id)} · recolocado {bal.relocated} · <b>en el camión {bal.available}</b></li>;})}</ul>
  <div role="group" aria-label="Operación" className="grid grid-cols-3 gap-1 text-sm">{(['DELIVERY','RETURN','RELOCATION'] as Kind[]).map(k=><button key={k} type="button" aria-pressed={kind===k} disabled={k==='DELIVERY'&&attended} className={btn+' px-1'+(kind===k?' bg-cyan-100':'')} onClick={()=>choose(k)}>{kindLabel[k]}</button>)}</div>
  {kind&&<form className="space-y-2 rounded border border-cyan-800 bg-white p-3" onSubmit={e=>{e.preventDefault();void save();}}>
   {kind!=='DELIVERY'&&lines.length>1&&<label className="block text-sm">Producto<select aria-label="Producto" className={field} value={lineId} onChange={e=>{setLineId(e.target.value);setSource('');setFrom('');}}><option value="">Seleccione</option>{lines.map(l=><option key={l.id} value={l.id}>{l.productName}</option>)}</select></label>}
   {kind==='DELIVERY'&&lines.map(l=>drafts[l.id]&&<fieldset key={l.id} data-f2-line={l.id} className="space-y-2 rounded border border-slate-300 p-2"><legend className="px-1 text-sm font-semibold">{l.productName} ({l.unit})</legend>
    <div className="grid grid-cols-3 gap-2">{small(l.id,'Presentado','presented',l.productName)}{small(l.id,'Aceptado','accepted',l.productName)}{small(l.id,'Rechazado','rejected',l.productName)}</div>
    <div className="grid grid-cols-3 gap-2">{small(l.id,'Kg','kg',l.productName)}{small(l.id,'Aves','birds',l.productName)}{small(l.id,'Jabas','crates',l.productName)}</div>
    {drafts[l.id].rejected.trim()!==''&&drafts[l.id].rejected.trim()!=='0'&&<div className="space-y-2 rounded border border-red-300 p-2"><p className="text-sm font-semibold">Lo rechazado genera una devolución y sigue en el camión.</p>
     <div className="grid grid-cols-3 gap-2">{small(l.id,'Kg rechazados','rkg',l.productName)}{small(l.id,'Aves rechazadas','rbirds',l.productName)}{small(l.id,'Jabas rechazadas','rcrates',l.productName)}</div>
     <label className="block text-sm">Motivo (obligatorio)<input aria-label={'Motivo del rechazo · '+l.productName} className={field} value={drafts[l.id].reason} onChange={edit(l.id,'reason')}/></label>
     {picker(l.id,'Fotografía del rechazo · '+l.productName,'Fotografías del rechazo (obligatoria)')}</div>}
   </fieldset>)}
   {kind==='RETURN'&&<label className="block text-sm">Entrega de origen<select aria-label="Entrega de origen" className={field} value={source} onChange={e=>setSource(e.target.value)}><option value="">Seleccione</option>{delivered.map(o=><option key={o.id} value={o.id}>{o.event.quantity.quantity} {o.event.quantity.unit} · {clock(o.deviceTime)}</option>)}</select></label>}
   {kind==='RELOCATION'&&<><label className="block text-sm">Procedencia<select aria-label="Procedencia" className={field} value={from} onChange={e=>setFrom(e.target.value)}><option value="">Seleccione</option><option value={FROM_LOAD}>Carga inicial</option>{line&&returnSources(ops,line.id).map(s=><option key={s.operation.id} value={s.operation.id}>{(s.operation.returnOrigin?'Rechazo ':'Devolución ')+s.operation.id.slice(0,8)+' · quedan '+s.remaining+' '+line.unit}</option>)}</select></label>
    <label className="block text-sm">Cliente receptor<select aria-label="Cliente receptor" className={field} value={receiver} onChange={e=>{setReceiver(e.target.value);setReceiverOrder('');}}><option value="">Seleccione</option>{others.map(c=><option key={c.id} value={c.id}>{c.displayName}</option>)}</select></label>
    <label className="block text-sm">Pedido receptor<select aria-label="Pedido receptor" className={field} value={receiverOrder} onChange={e=>setReceiverOrder(e.target.value)}><option value="">Pedido rápido nuevo</option>{projection.orders.filter(o=>o.customerId===receiver).map(o=><option key={o.id} value={o.id}>{o.reference}</option>)}</select></label></>}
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
