import {useEffect,useRef,useState} from 'react';
import {supabase} from '../lib/supabase';
import {isCurrentEvaluationDay} from './authorizedDayScope';
import {desRejection,desSaveRejection,desSuccess,type DesCommand,type DesResult} from './desContract';
import {accessAfterRefusal} from './dayAccess';
import {readDraft,removeDraft,writeDraft,type EvalDraft} from './evalDraft';

type Snapshot={plans:unknown[];captures:unknown[];history:unknown[];trailers:string[];origins?:unknown[];loadAdjustments?:unknown[];gridDistribution?:import("./SalesDemandGrid").GridState;annulments?:unknown[];trailerEvents?:unknown[];lists?:unknown[];trailerCapacity?:Record<string,number>;trailerVehicles?:Record<string,string>}&Partial<import('./operationRecords').OperationRecords>;
type Props={ordersReady?:boolean;actor:string;day:string;pristine:boolean;snapshot:Snapshot;onRestore:(payload:unknown)=>boolean;onDenied:()=>void;auto?:boolean;ordersKey?:number;onSaved?:(saved:boolean)=>void;onTrailers?:(status:TrailerSync)=>void;recoverSignal?:number;onRecovered?:(lost:unknown[])=>void;saveSignal?:number;onGrid?:(status:GridSync)=>void;boardSignal?:number;confirm?:ConfirmRequest|null;onConfirm?:(result:ConfirmResult)=>void;checkSignal?:number;onConfirmedSnapshot?:(payload:unknown)=>void;command?:DesCommand|null;onCommand?:(result:DesResult)=>void;onRevision?:(revision:number|null,savedCaptureIds:readonly string[])=>void;opening?:boolean;onUnsaved?:(unsaved:boolean)=>void;accessEpoch?:number};
/** Estado de la grilla frente a lo confirmado por el servidor. */
export type GridSync={dirty:boolean;busy:boolean;failed:boolean;restoring:boolean;notice:string};
/** Cuántos registros de tráiler confirmó el servidor y si el último guardado de los demás falló. */
export type TrailerSync={stored:number;failed:''|'rejected'|'uncertain'};
const unsavedWork=(snapshot:Snapshot,saved:unknown)=>{
 const rest=(value:unknown)=>{const copy={...(value as Record<string,unknown>)};delete copy.trailerEvents;return stable(copy);};
 if(saved)return rest(snapshot)!==rest(saved);
 return !!(snapshot.plans.length||snapshot.captures.length||snapshot.history.length||snapshot.trailers.length||snapshot.origins?.length||snapshot.loadAdjustments?.length||snapshot.gridDistribution?.cells.length);
};
const button='min-h-10 rounded border border-cyan-800 bg-white px-3 py-1 text-sm font-semibold text-cyan-950 disabled:opacity-50';
const originRejection:Record<string,string>={EVAL_CAPTURE_DENIED:'No se guardó la pesada: la autorización o la sede ya no corresponde a esta jornada. Consulte nuevamente la sesión.',EVAL_CAPTURE_NOT_CONFIRMED:'No se guardó la pesada: la asignación no pertenece a un camión confirmado en la revisión guardada.',EVAL_RECORD_IMMUTABLE:'No se guardó: una lista, carga o registro ya guardado no se puede retirar ni modificar. Consulte y recupere la última revisión.',EVAL_LIST_LOCKED:'No se guardó: una pesada de una lista o carga cerrada no se puede anular sin Supervisor Logístico.',EVAL_TARE:'No se guardó: la tara de una pesada no corresponde al catálogo de envases.',EVAL_NET:'No se guardó: el neto de una pesada no coincide con el bruto menos la tara.',EVAL_LOAD_CLOSED:'No se guardó: la carga de ese camión está cerrada y no admite pesadas.',EVAL_RECEPTION_CLOSED:'No se guardó: la recepción de esa ruta está cerrada.',EVAL_RETURN_LIMIT:'No se guardó: la devolución supera las jabas entregadas.',EVAL_INVALID_RECORD:'No se guardó: un registro de recepción, cierre o devolución está incompleto.',EVAL_RETURN_DEPENDENT:'No se guardó: la pesada tiene devoluciones registradas y no se puede anular.',EVAL_DUPLICATE_RECORD:'No se guardó: hay un registro repetido.',EVAL_CLOSURE_MISMATCH:'No se guardó: el peso recibido del cierre no coincide con las pesadas vigentes de la ruta.',EVAL_ANNULMENT_IMMUTABLE:'No se guardó: una anulación ya guardada no se puede retirar ni modificar. Consulte y recupere la última revisión.',EVAL_INVALID_ANNULMENT:'No se guardó: una anulación no tiene motivo válido o no corresponde a una pesada registrada.',EVAL_ORDER_UNVERIFIED:'No se guardó: el servidor no pudo verificar un pedido asignado. Reintente; si persiste, actualice los pedidos.',EVAL_ORDER_LIMIT:'No se guardó: una asignación o distribución supera lo pedido en el pedido comercial.',EVAL_ORIGIN_DESTINATION:'No se guardó: un origen no corresponde a una ruta con destino Bambúes. Quítelo y vuelva a agregarlo.',EVAL_ORIGIN_ROUTE_CANCELLED:'No se guardó: la ruta de un origen está cancelada o anulada.',EVAL_ORIGIN_ROUTE_VERSION:'No se guardó: la ruta de un origen cambió de versión. Actualice las rutas T1 y vuelva a agregar el origen.'};
import {changedOrders} from './changedOrders';
import {createSelectiveOrderSupabasePort} from './selectiveOrderSupabasePort';
import {referencedOrderIds,renewOrderProofs,staleOrderIds,verifiedOrderIds} from './orderProofs';
const proofsUnavailable='No se pudo actualizar la verificación de los pedidos. No se envió nada; vuelva a intentarlo en unos segundos.',ordersLoading='Espere a que terminen de cargar los pedidos de la jornada.';
import {CONFIRM_ACTION,type ConfirmEntry,type ConfirmRequest,type ConfirmResult} from './t2Assignment';
const confirmRejection:Record<string,string>={EVAL_CONFIRM_BALANCE:'No se confirmó: otro operador ya confirmó parte de estas cantidades y el pedido no tiene saldo suficiente.',EVAL_TRUCK_CONFIRMED:'No se guardó: la planificación de un camión confirmado no se modifica; los ajustes de cantidad los registra el pesador autorizado en Pesadas. Recupere la última revisión.',EVAL_CONFIRM_DENIED:'No se confirmó: su usuario no es operador ni supervisor asignado a esta jornada y sede.',EVAL_VEHICLE_UNKNOWN:'No se guardó: el vehículo ya no está activo en el maestro.',EVAL_VEHICLE_DUPLICATE:'No se guardó: el mismo vehículo figura con dos referencias.',EVAL_TRUCK_TAKEN:'No se guardó ni confirmó: otro operador ya confirmó ese camión. Retire o traslade sus asignaciones a otro.',EVAL_TRUCK_SHARED:'No se confirmó: otro operador tiene asignaciones en este camión; deben retirarse o trasladarse antes.',EVAL_TRUCK_EMPTY:'No se confirmó: el camión no tiene pedidos asignados.',EVAL_ORDER_UNITS:'No se guardó: las jabas no corresponden a las unidades asignadas.'};
const obj=(v:unknown):v is Record<string,unknown>=>typeof v==='object'&&v!==null&&!Array.isArray(v);
// El servidor devuelve las claves en otro orden: se comparan ordenadas.
const stable=(v:unknown):string=>Array.isArray(v)?'['+v.map(stable).join(',')+']':obj(v)?'{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+stable(v[k])).join(',')+'}':JSON.stringify(v)??'null';
const trailersOf=(payload:unknown):unknown[]=>obj(payload)&&Array.isArray(payload.trailerEvents)?payload.trailerEvents:[];
/** Evaluation only. The flag remains off until a separately reviewed server contract is installed. */
export function EvaluationPersistenceControls({ordersReady=true,actor,day,pristine,snapshot,onRestore,onDenied,auto=false,ordersKey=0,onSaved,onTrailers,recoverSignal=0,onRecovered,saveSignal=0,onGrid,boardSignal=0,confirm=null,onConfirm,checkSignal=0,onConfirmedSnapshot,command=null,onCommand,onRevision,opening=false,onUnsaved,accessEpoch=0}:Props){
 // Una sola petición a la vez; la confirmación en curso conserva exactamente lo que se envió.
 const inFlight=useRef<AbortController|null>(null),held=useRef<{payload:Snapshot;entry:ConfirmEntry;trailers:string[]}|null>(null),confirmSent=useRef(0),confirmLoaded=useRef(0),receiptTried=useRef(0),onConfirmRef=useRef(onConfirm);
 onConfirmRef.current=onConfirm;
 const settle=(state:'confirmed'|'rejected'|'uncertain',reason='')=>{const h=held.current;if(!h)return;if(state!=='uncertain')held.current=null;
  onConfirmRef.current?.(state==='confirmed'?{state,entry:h.entry,trailers:h.trailers}:state==='rejected'?{state,reason}:{state});};
 const gridReported=useRef(''),boardSaved=useRef(0),boardAsked=useRef(0);
 const [failed,setFailed]=useState<TrailerSync['failed']>(''),reported=useRef('');
 const enabled=import.meta.env.VITE_ENABLE_F2_EVAL_PERSISTENCE==='true';
 const [revision,setRevision]=useState<number|null>(null),[busy,setBusy]=useState(false),[notice,setNotice]=useState('');
 const [pending,setPending]=useState<string|null>(null),epoch=useRef(0),abort=useRef<AbortController|null>(null),pristineRef=useRef(pristine),restoreRef=useRef(onRestore),contextRef=useRef({actor,day}),snapshotRef=useRef({digest:'',version:0}),baseRef=useRef<number|null>(null),savedRef=useRef<Parameters<typeof changedOrders>[0]>(null);
 pristineRef.current=pristine;
 restoreRef.current=onRestore;
 contextRef.current={actor,day};
 const digest=JSON.stringify([snapshot,pristine]);if(snapshotRef.current.digest!==digest)snapshotRef.current={digest,version:snapshotRef.current.version+1};
 const storageKey=`aveliza:eval-receipt:${actor}:${day}`;
 // Registros por tráiler ya conservados en el servidor y jornada cuya copia ya se pidió al entrar.
 const storedTrailers=useRef(0),autoLoaded=useRef(''),waiting=useRef<{payload:unknown;revision:number}|null>(null),trailers=snapshot.trailerEvents?.length??0;
 // Lo que la pantalla mostraba al coincidir con el servidor; lo demás es trabajo pendiente y se conserva aparte.
 const clean=useRef(''),markClean=useRef(false),drafted=useRef(false),[offer,setOffer]=useState<EvalDraft|null>(null),[,setCleaned]=useState(0);
 // Una copia igual a lo que el servidor devuelve ya no está pendiente.
 const offered=(server:unknown)=>{const draft=readDraft(actor,day);if(!draft)return;if(stable(draft.payload)===stable(server)){removeDraft(actor,day);setOffer(null);}else if(!drafted.current)setOffer(draft);};
 const forget=()=>{savedRef.current=null;clean.current='';drafted.current=false;};
 useEffect(()=>{epoch.current++;abort.current?.abort();inFlight.current=null;held.current=null;storedTrailers.current=0;autoLoaded.current='';waiting.current=null;savedRef.current=null;baseRef.current=null;clean.current='';markClean.current=false;drafted.current=false;setOffer(enabled&&day?readDraft(actor,day):null);setRevision(null);setBusy(false);setNotice('');setFailed('');setPending(enabled?sessionStorage.getItem(storageKey):null);return()=>{epoch.current++;abort.current?.abort();};},[actor,day,enabled,storageKey]);
 useEffect(()=>{if(!enabled)return;const {data:{subscription}}=supabase.auth.onAuthStateChange((event,session)=>{
  if(event==='INITIAL_SESSION')return;
  if(event==='SIGNED_OUT'||!session||session.user.id!==actor||session.user.role!=='authenticated'||session.user.is_anonymous){epoch.current++;abort.current?.abort();sessionStorage.removeItem(storageKey);setPending(null);setRevision(null);held.current=null;inFlight.current=null;forget();onDenied();}
  else if(event==='TOKEN_REFRESHED'||event==='USER_UPDATED'){epoch.current++;abort.current?.abort();inFlight.current=null;settle('uncertain');setRevision(null);setBusy(false);setNotice('La sesión cambió. Vuelva a consultar la revisión.');}
 });return()=>subscription.unsubscribe();},[actor,enabled,onDenied,storageKey]);
 // FUN-03: each order verification expires; what the server will check is read again before it does.
 const proofsOn=enabled&&import.meta.env.VITE_F2_SITE_DAY_READ==='true';
 const renew=(ids:string[],signal:AbortSignal)=>renewOrderProofs(createSelectiveOrderSupabasePort(supabase,actor,true),actor,day,ids,signal);
 const call=async(kind:'load'|'save'|'receipt'|'recover',confirming?:ConfirmRequest)=>{
  if(!enabled||opening||!isCurrentEvaluationDay(day)||busy||inFlight.current)return;
  if(kind==='save'&&(revision===null||pending)){setNotice('Consulte primero la revisión o el recibo pendiente.');return;}
  if(kind==='receipt'&&!pending)return;
  const reads=kind==='load'||kind==='recover';
  if(reads&&!ordersReady){setNotice(ordersLoading);return;}
  let outgoing=snapshot;
  if(confirming){const entry:ConfirmEntry={sequence:snapshot.history.length+1,action:CONFIRM_ACTION,before:null,after:null,reason:confirming.truck,at:new Date().toISOString()};outgoing={...snapshot,trailers:confirming.trailers,history:[...snapshot.history,entry]};held.current={payload:outgoing,entry,trailers:confirming.trailers};}
  const revisionOnly=kind==='load'&&!pristineRef.current,generation=epoch.current,snapshotVersion=snapshotRef.current.version,controller=new AbortController();abort.current=controller;inFlight.current=controller;setBusy(true);setNotice('');let sent=false,requestId=pending,confirmed=false,rejected=false;
  if(kind==='save')setFailed('');
  try{
   const before=await supabase.auth.getSession();const s=before.data.session;
   if(before.error){rejected=true;setNotice('No se pudo comprobar la sesión (conexión). No se envió nada; su trabajo sigue en esta pantalla.');return;}
   if(!s||s.user.id!==actor||s.user.role!=='authenticated'||s.user.is_anonymous||!s.access_token){onDenied();setNotice('Sesión no autorizada.');return;}
   if(proofsOn){
    // A stored session of another person may refer to any order of the day, so a read renews every loaded order.
    const ids=[...referencedOrderIds(savedRef.current,held.current?.payload,kind==='save'?outgoing:null),...(reads?verifiedOrderIds(actor,day):[])];
    if(staleOrderIds(actor,day,ids).length){
     setNotice('Actualizando la verificación de los pedidos…');
     const renewed=await renew(ids,controller.signal);
     if(controller.signal.aborted||epoch.current!==generation)return;
     if(!renewed){rejected=true;setNotice(proofsUnavailable);return;}
     setNotice('');
    }
   }
   if(kind==='save'){requestId=crypto.randomUUID();sessionStorage.setItem(storageKey,requestId);setPending(requestId);}
   // El servidor lee por sí mismo los pedidos asignados antes de validar sus límites; no recibe cantidades.
   let unread=0;
   if(kind==='save'&&import.meta.env.VITE_F2_ORDER_LIMITS==='true'){const own=confirming?(outgoing.plans as {trailer?:string;orderId?:string}[]).filter(p=>p.trailer===confirming.truck).map(p=>String(p.orderId)):[],referenced=[...new Set([...changedOrders(savedRef.current,outgoing),...own.filter(id=>/^\d+$/.test(id))])];for(let i=0;i<referenced.length;i+=40){const batch=referenced.slice(i,i+40),checked=await supabase.functions.invoke('f2-order-limits',{body:{delivery_date:day,header_ids:batch},signal:controller.signal}).catch(()=>null);const failed=(checked?.data as {failed?:unknown}|null)?.failed;unread+=checked&&!checked.error&&Array.isArray(failed)?failed.length:batch.length;}}
   const reading=kind==='load'||kind==='recover',name=reading?'f2_eval_session_load':kind==='save'?'f2_eval_session_save':'f2_eval_session_receipt';
   const params=reading?{p_day:day}:kind==='save'?{p_day:day,p_expected:revision,p_request:requestId,p_payload:outgoing}:{p_day:day,p_request:requestId};
   sent=true;const reply=await supabase.rpc(name as never,params as never).abortSignal(controller.signal);
   const after=await supabase.auth.getSession();if(controller.signal.aborted||epoch.current!==generation||contextRef.current.actor!==actor||contextRef.current.day!==day)return;
   if(after.error||!after.data.session||after.data.session.user.id!==actor||after.data.session.access_token!==s.access_token){setNotice('La sesión cambió; consulte el recibo antes de continuar.');return;}
   if(reply.error){if(reply.error.code==='42501'||reply.status===401||reply.status===403){
     // Un rechazo del guardado no dejó nada escrito; en una consulta, el recibo pendiente se conserva.
     rejected=true;
     const access=await accessAfterRefusal(actor,day);if(epoch.current!==generation)return;
     if(kind==='save'||access==='revoked'){sessionStorage.removeItem(storageKey);setPending(null);}
     if(access!=='held')setRevision(null);
     if(access==='revoked'){held.current=null;forget();onDenied();setNotice('La autorización de esta jornada terminó y se retiraron sus datos de la pantalla. Lo guardado sigue en el servidor; lo que no se guardó queda en esta pestaña, solo para su usuario.');return;}
     const why=access==='held'&&kind!=='save'?'El servidor no permite a su cuenta consultar la planificación guardada de esta jornada'+(reply.error.message?' ['+reply.error.message+']':'')+'. No se cambió nada en la pantalla.':access==='held'?'El servidor rechazó la operación y no guardó nada'+(reply.error.message?' ['+reply.error.message+']':'')+'. Su trabajo sigue en esta pantalla, sin guardar: revise el último cambio y vuelva a guardar.':'No se pudo confirmar su autorización. Nada nuevo se guardó; su trabajo sigue en esta pantalla. Vuelva a consultar la revisión cuando se restablezca el acceso.';
     setNotice(why);settle('rejected',why);return;}if(kind==='save'&&(['40001','22023','23514','23505','40P01','55P03'].includes(reply.error.code)||reply.status===409)){rejected=true;sessionStorage.removeItem(storageKey);setPending(null);setRevision(null);const origin=confirmRejection[reply.error.message??'']??originRejection[reply.error.message??'']??desSaveRejection[reply.error.message??''];const why=reply.error.message==='EVAL_ORDER_UNVERIFIED'&&unread?'No se guardó: SharePoint no respondió para '+unread+' pedido(s). Su trabajo sigue en esta pantalla; consulte la revisión y vuelva a guardar en unos minutos.':origin??'La revisión cambió, hubo un bloqueo o el contenido fue rechazado. Se conserva la sesión en memoria.';setNotice(why);settle('rejected',why);return;}setNotice(kind==='save'?'Resultado incierto: consulte el recibo.':'No se pudo consultar la evaluación.');return;}
   const data:unknown=reply.data;if(!obj(data)||data.mode!=='evaluation'){setNotice('Respuesta no verificable; consulte el recibo.');return;}
   if(kind==='receipt'){
    if(data.found===false){sessionStorage.removeItem(storageKey);setPending(null);setNotice('No hay recibo confirmado; consulte la revisión antes de volver a guardar.');setRevision(null);settle('rejected','El servidor no registró la confirmación. Las asignaciones siguen editables; puede volver a confirmar.');return;}
    if(data.found!==true||!Number.isSafeInteger(data.revision)){setNotice('Recibo no verificable.');return;}
    baseRef.current=data.revision as number;sessionStorage.removeItem(storageKey);setPending(null);
    if(held.current){savedRef.current=held.current.payload;clean.current=stable(held.current.payload);if(!offer)removeDraft(actor,day);onConfirmedSnapshot?.(held.current.payload);setRevision(data.revision as number);setNotice('Guardado confirmado.');settle('confirmed');return;}
    setRevision(null);setNotice('Guardado confirmado. Consulte la revisión para recuperar el estado.');return;
   }
   if(typeof data.revision!=='number'||!Number.isSafeInteger(data.revision)||data.revision<0){setNotice('Revisión no verificable.');return;}
   if(reading&&data.day!==day){setNotice('La respuesta no corresponde a la jornada seleccionada.');return;}
   // Solo se da por conservado lo que esta pantalla también tiene.
   const accept=()=>{savedRef.current=data.payload as Parameters<typeof changedOrders>[0];storedTrailers.current=trailersOf(data.payload).length;};
   if(reading)waiting.current=null;
   if(kind==='recover'){
    if(data.payload===null){setNotice('No hay una versión guardada que recuperar.');return;}
    if(unsavedWork(snapshot,savedRef.current)){setNotice('Hay cambios sin guardar fuera de los tráileres; no se reemplazaron. Anótelos y recargue la página.');return;}
    if(snapshotRef.current.version!==snapshotVersion){setNotice('La sesión cambió durante la consulta; vuelva a recuperar.');return;}
    const server=trailersOf(data.payload).map(stable),lost=(snapshot.trailerEvents??[]).slice(storedTrailers.current).filter(e=>!server.includes(stable(e)));
    if(!restoreRef.current(data.payload)){setNotice('No se recuperó: verifique que los pedidos y líneas sigan disponibles en esta jornada.');return;}
    accept();markClean.current=true;offered(data.payload);sessionStorage.removeItem(storageKey);setPending(null);setFailed('');setRevision(data.revision);baseRef.current=data.revision;onRecovered?.(lost);setNotice('Versión vigente recuperada.');return;
   }
   if(revisionOnly){
    // Nunca reemplazar registros de tráiler conservados que esta pantalla no tiene.
    const kept=trailersOf(data.payload);
    if(kept.length&&stable((snapshot.trailerEvents??[]).slice(0,kept.length))!==stable(kept)){setFailed('rejected');setRevision(null);setNotice('Hay registros de tráileres guardados que esta pantalla no tiene. Para no reemplazarlos, use «Recuperar versión vigente» en la ficha del tráiler o recargue la página.');return;}
    if(data.payload!==null&&data.revision!==baseRef.current){
     // Sin la funcion instalada no hay jornada compartida y la respuesta es un error: se trata como individual.
     const shared=baseRef.current!==null?null:await supabase.rpc('f2_eval_day_shared' as never,{p_day:day} as never).abortSignal(controller.signal);
     if(epoch.current!==generation)return;
     if(shared===null||shared.data===true){setFailed('rejected');setRevision(null);setNotice('Hay cambios guardados que esta pantalla no tiene. Para no reemplazarlos, use «Recuperar versión vigente» en la ficha del tráiler o recargue la página.');return;}
    }
    accept();setFailed('');setRevision(data.revision);setNotice(data.payload!==null?'Revisión consultada. Existe una evaluación guardada: al guardar se reemplazará con la sesión actual; no se recuperó nada.':'Revisión consultada; la sesión actual no se sustituyó. Ya puede guardar.');return;}
   if(kind==='load'&&(!pristineRef.current||snapshotRef.current.version!==snapshotVersion)){setNotice('La sesión cambió durante la consulta; no se sustituyeron sus datos.');return;}
   if(kind==='load'&&data.payload!==null&&!restoreRef.current(data.payload)){waiting.current={payload:data.payload,revision:data.revision};setNotice('No se recuperó: verifique que los pedidos y líneas sigan disponibles en esta jornada. Se reintentará al terminar de cargarlos.');return;}
   if(kind==='load'){accept();markClean.current=true;offered(data.payload);}
   setRevision(data.revision);baseRef.current=data.revision;if(kind==='save'){confirmed=true;storedTrailers.current=trailers;savedRef.current=outgoing;clean.current=stable(outgoing);if(!offer){removeDraft(actor,day);drafted.current=false;}sessionStorage.removeItem(storageKey);setPending(null);if(confirming){onConfirmedSnapshot?.(outgoing);settle('confirmed');}}else setFailed('');
   setNotice(kind==='save'?'Copia de evaluación guardada; los cambios posteriores permanecen en sesión.':'Revisión de evaluación consultada.');
  }catch{if(epoch.current===generation)setNotice(kind==='save'&&sent?'Resultado incierto: consulte el recibo.':'No se pudo consultar la evaluación.');}
  finally{if(inFlight.current===controller)inFlight.current=null;if(epoch.current===generation){if(confirming)settle(sent?'uncertain':'rejected','No se envió la confirmación. Las asignaciones siguen editables.');setBusy(false);if(kind==='save'&&!confirmed)setFailed(rejected?'rejected':'uncertain');}}
 };
 // La recuperación necesita los pedidos asignados; se reintenta sin volver al servidor cuando llegan.
 useEffect(()=>{const held=waiting.current;if(!held||!pristine||!restoreRef.current(held.payload))return;
  waiting.current=null;markClean.current=true;offered(held.payload);savedRef.current=held.payload as Parameters<typeof changedOrders>[0];storedTrailers.current=trailersOf(held.payload).length;setRevision(held.revision);baseRef.current=held.revision;setNotice('Revisión de evaluación consultada.');
 },[ordersKey,pristine]);
 const ready=auto&&enabled&&!opening&&isCurrentEvaluationDay(day)&&!busy&&!pending&&!confirm&&(ordersReady||revision!==null);
 useEffect(()=>{if(!ready)return;
  if(revision===null){if(pristine&&autoLoaded.current!==actor+day){autoLoaded.current=actor+day;void call('load');}return;}
  if(trailers>storedTrailers.current)void call('save');
 },[ready,revision,trailers,pristine,actor,day]);
 // Keeps the orders of the stored session verified while the page is open, for the actions of other panels too.
 useEffect(()=>{if(!proofsOn||!isCurrentEvaluationDay(day))return;
  const abort=new AbortController();let running=false;
  const tick=async()=>{if(running)return;running=true;try{await renew(referencedOrderIds(savedRef.current),abort.signal);}finally{running=false;}};
  const timer=window.setInterval(()=>void tick(),60_000),visible=()=>{if(document.visibilityState==='visible')void tick();};
  document.addEventListener('visibilitychange',visible);
  return()=>{abort.abort();window.clearInterval(timer);document.removeEventListener('visibilitychange',visible);};
 },[actor,day,proofsOn]);
 // Lo visible coincide con lo conservado en el servidor: cambiar de jornada no pierde nada.
 const saved=auto&&enabled&&!busy&&!pending&&!!savedRef.current&&stable(snapshot)===stable(savedRef.current);
 useEffect(()=>{onSaved?.(saved);},[saved,onSaved]);
 useEffect(()=>{const status:TrailerSync={stored:storedTrailers.current,failed:trailers>storedTrailers.current?failed:''},key=status.stored+status.failed;
  if(reported.current!==key){reported.current=key;onTrailers?.(status);}});
 useEffect(()=>{if(recoverSignal)void call('recover');},[recoverSignal]);
 // La asignación en curso se guarda tras cada cambio, sin botón de borrador. Un rechazo no se reintenta hasta el siguiente cambio.
 useEffect(()=>{if(!boardSignal){boardSaved.current=0;boardAsked.current=0;return;}
  if(!ready||boardSignal===boardSaved.current)return;
  if(revision===null){if(boardAsked.current!==boardSignal){boardAsked.current=boardSignal;void call('load');}return;}
  boardSaved.current=boardSignal;void call('save');
 },[boardSignal,ready,revision]);
 // Confirmación de camión: se envía una vez, con la revisión vigente.
 useEffect(()=>{if(!confirm){held.current=null;return;}
  if(confirm.status!=='sending'||confirmSent.current===confirm.id||busy||inFlight.current)return;
  const refuse=(reason:string)=>{confirmSent.current=confirm.id;onConfirmRef.current?.({state:'rejected',reason});};
  if(!enabled||!isCurrentEvaluationDay(day))return refuse('No se confirmó: la persistencia no está disponible para esta jornada.');
  if(pending)return refuse('No se confirmó: hay un guardado sin comprobar. Use «Consultar recibo pendiente».');
  if(revision===null&&!ordersReady)return refuse('No se confirmó: '+ordersLoading.toLowerCase());
  if(revision===null){if(confirmLoaded.current===confirm.id)return refuse('No se confirmó: no se pudo consultar la revisión guardada.');confirmLoaded.current=confirm.id;void call('load');return;}
  confirmSent.current=confirm.id;void call('save',confirm);
 },[confirm,busy,pending,revision,enabled]);
 // Sin respuesta verificable se consulta lo guardado antes de admitir otra confirmación.
 useEffect(()=>{if(confirm?.status!=='uncertain'||receiptTried.current===confirm.id||busy||!pending)return;receiptTried.current=confirm.id;void call('receipt');},[confirm,busy,pending]);
 useEffect(()=>{if(checkSignal&&confirm)void call('receipt');},[checkSignal]);
 // La grilla se guarda con su botón; si aún no hay revisión, primero se consulta.
 useEffect(()=>{if(saveSignal)void call(revision===null?'load':'save');},[saveSignal]);
 const storedGrid=(savedRef.current as {gridDistribution?:unknown}|null)?.gridDistribution??{cells:[],sequence:[]},gridDirty=stable(snapshot.gridDistribution??{cells:[],sequence:[]})!==stable(storedGrid);
 useEffect(()=>{const status:GridSync={dirty:gridDirty,busy,failed:!!failed,restoring:!!waiting.current,notice},key=JSON.stringify(status);
  if(gridReported.current!==key){gridReported.current=key;onGrid?.(status);}});
 // Cerrar o recargar con registros o cambios de grilla sin guardar pide confirmación al navegador.
 useEffect(()=>{if(markClean.current){markClean.current=false;clean.current=stable(snapshot);setCleaned(n=>n+1);}});
 const pendingWork=enabled&&!!day&&stable(snapshot)!==clean.current&&unsavedWork(snapshot,savedRef.current),unsaved=enabled&&(pendingWork||trailers>storedTrailers.current||gridDirty);
 useEffect(()=>{if(!unsaved)return;const hold=(event:BeforeUnloadEvent)=>{event.preventDefault();event.returnValue='';};
  window.addEventListener('beforeunload',hold);return()=>window.removeEventListener('beforeunload',hold);},[unsaved]);
 useEffect(()=>{onUnsaved?.(unsaved);},[unsaved,onUnsaved]);
 // Mientras haya una copia anterior sin decidir, no se sobrescribe.
 // Si el acceso se retiró y la pantalla se vació, la copia existente se conserva: no refleja una decisión de quien trabaja.
 const epochSeen=useRef(accessEpoch);
 useEffect(()=>{if(epochSeen.current!==accessEpoch){epochSeen.current=accessEpoch;drafted.current=false;return;}
  if(!enabled||!day||offer)return;
  const pending=stable(snapshot)!==clean.current&&unsavedWork(snapshot,savedRef.current);
  // Una pantalla vaciada por un acceso retirado no reemplaza la copia del trabajo.
  if(pending){if(unsavedWork(snapshot,null)){drafted.current=true;writeDraft(actor,day,{base:baseRef.current??0,at:Date.now(),payload:snapshot});}}
  else if(drafted.current&&revision!==null){drafted.current=false;removeDraft(actor,day);}
 },[digest,pendingWork,offer,revision,accessEpoch]);
 const applyDraft=()=>{if(!offer)return;if(!restoreRef.current(offer.payload)){setNotice('No se recuperó el pendiente: verifique que los pedidos y líneas sigan disponibles en esta jornada.');return;}drafted.current=true;setOffer(null);setNotice('Pendiente recuperado. Revíselo y guarde la evaluación.');};
 const dropDraft=()=>{removeDraft(actor,day);drafted.current=false;setOffer(null);};
 // AVZ-INT-01 · acciones DES-02A: usan la revisión reconocida, nunca la de pantalla, y recargan el estado del servidor.
 const commandSent=useRef(0),commandLoaded=useRef(0),adopt=useRef(false),[,setAdopted]=useState(0);
 useEffect(()=>{if(!adopt.current)return;adopt.current=false;savedRef.current=snapshot as Parameters<typeof changedOrders>[0];setAdopted(n=>n+1);});
 const runCommand=async(order:DesCommand)=>{
  const report=(state:DesResult['state'],message:string)=>{setNotice(message);onCommand?.({id:order.id,rpc:order.rpc,state,message});};
  if(!savedRef.current||stable(snapshot)!==stable(savedRef.current))return report('rejected','Guarde la evaluación antes de continuar: el servidor actúa sobre la revisión guardada. No se envió nada.');
  const key=`aveliza:des-request:${actor}:${day}`,signature=order.rpc+stable(order.args);
  const read=():Record<string,{request:string;expected:number}>=>{try{return JSON.parse(sessionStorage.getItem(key)??'{}');}catch{return {};}};
  const forget=()=>{const all=read();delete all[signature];sessionStorage.setItem(key,JSON.stringify(all));};
  const generation=epoch.current,controller=new AbortController();abort.current=controller;inFlight.current=controller;setBusy(true);setNotice('');
  try{
   const session=(await supabase.auth.getSession()).data.session;
   if(!session||session.user.id!==actor||session.user.role!=='authenticated'||session.user.is_anonymous)return report('rejected','Sesión no autorizada o vencida. Sus datos siguen en pantalla.');
   if(proofsOn&&!await renew(referencedOrderIds(savedRef.current),controller.signal)){if(epoch.current!==generation)return;return report('rejected',proofsUnavailable);}
   if(epoch.current!==generation)return;
   // Ante respuesta incierta se conservan identificador y revisión: el servidor reconoce la repetición.
   const all=read(),held=all[signature]??{request:crypto.randomUUID(),expected:revision as number};
   sessionStorage.setItem(key,JSON.stringify({...all,[signature]:held}));
   const reply=await supabase.rpc(order.rpc as never,{p_day:day,p_expected:held.expected,p_request:held.request,...order.args} as never).abortSignal(controller.signal);
   if(epoch.current!==generation)return;
   if(reply.error){
    if(['40001','22023','23514','23505','42501','40P01','55P03'].includes(reply.error.code)||[400,401,403,404,409].includes(reply.status)){forget();if(reply.error.code==='40001'||reply.status===409)setRevision(null);return report('rejected',desRejection(reply.error.message??'')+' Sus datos siguen en pantalla.');}
    return report('uncertain','Resultado incierto: repita la misma acción; se reenvía con el mismo identificador y no se duplica.');
   }
   const data=reply.data as unknown;if(!obj(data)||data.mode!=='evaluation'||!Number.isSafeInteger(data.revision))return report('uncertain','Respuesta no verificable: repita la misma acción; no se duplica.');
   forget();const done=desSuccess(order.rpc,data.replayed===true);
   const loaded=await supabase.rpc('f2_eval_session_load' as never,{p_day:day} as never).abortSignal(controller.signal);
   if(epoch.current!==generation)return;
   const state=loaded.data as unknown;
   if(loaded.error||!obj(state)||!Number.isSafeInteger(state.revision)||!restoreRef.current(state.payload)){setRevision(null);return report('ok',done+' No se pudo recargar: consulte la revisión para recuperarlo.');}
   adopt.current=true;markClean.current=true;setRevision(state.revision as number);baseRef.current=state.revision as number;report('ok',done);
  }catch{if(epoch.current===generation)report('uncertain','Resultado incierto: repita la misma acción; se reenvía con el mismo identificador y no se duplica.');}
  finally{if(inFlight.current===controller)inFlight.current=null;if(epoch.current===generation)setBusy(false);}
 };
 useEffect(()=>{if(!command||commandSent.current===command.id||busy||inFlight.current)return;
  const refuse=(message:string)=>{commandSent.current=command.id;setNotice(message);onCommand?.({id:command.id,rpc:command.rpc,state:'rejected',message});};
  if(!enabled||!isCurrentEvaluationDay(day))return refuse('La persistencia no está disponible para esta jornada.');
  if(pending)return refuse('Hay un guardado sin comprobar. Use «Consultar recibo pendiente».');
  if(revision===null&&!ordersReady)return refuse(ordersLoading);
  if(revision===null){if(commandLoaded.current===command.id)return refuse('No se pudo consultar la revisión guardada.');commandLoaded.current=command.id;void call('load');return;}
  commandSent.current=command.id;void runCommand(command);
 },[command,busy,pending,revision,enabled]);
 useEffect(()=>{const captures=revision===null?null:(savedRef.current as {captures?:{id:string}[]}|null)?.captures;onRevision?.(revision,(captures??[]).map(c=>c.id));},[revision]);
 if(!enabled)return null;
 return <section className="rounded border border-amber-400 bg-amber-50 p-2 text-sm" aria-label="Persistencia de evaluación"><b>Evaluación guardada · no es operación física</b><p>Revisión: {revision??'no consultada'}. Referencias de línea y abastecimiento sin acreditar.</p>{opening?<p>Abriendo la jornada…</p>:!isCurrentEvaluationDay(day)&&<p>Seleccione la jornada autorizada para consultar o guardar.</p>}<div className="flex flex-wrap gap-2"><button className={button} disabled={opening||!isCurrentEvaluationDay(day)||busy||!!pending} onClick={()=>void call('load')}>{pristine?'Consultar y recuperar':'Consultar revisión'}</button><button className={button} disabled={!isCurrentEvaluationDay(day)||busy||!!pending||!!confirm||revision===null} onClick={()=>void call('save')}>Guardar evaluación</button><button className={button} disabled={!isCurrentEvaluationDay(day)||busy||!pending} onClick={()=>void call('receipt')}>Consultar recibo pendiente</button></div>{auto&&trailers>storedTrailers.current&&revision===null&&!busy&&<p role="alert">Hay registros de tráileres sin guardar. Consulte la revisión y guarde.</p>}{notice&&<p role="status">{notice}</p>}{offer&&<div data-f2-draft role="alert" className="mt-1 flex flex-wrap items-center gap-2 font-semibold text-amber-900"><span>Hay trabajo sin guardar de esta jornada ({new Date(offer.at).toLocaleTimeString('es-PE',{hour:'2-digit',minute:'2-digit'})}).{revision===null?' Consulte la revisión para recuperarlo.':offer.base!==revision&&' El servidor cambió desde entonces: no se aplica encima de lo guardado.'}</span>{offer.base===revision&&!pendingWork&&<button className={button} type="button" onClick={applyDraft}>Recuperar pendiente</button>}<button className={button} type="button" onClick={dropDraft}>Descartar pendiente</button></div>}</section>;
}
