/**
 * AVZ-INT-04 · cobertura de disponibilidad por pesada. El estado sale solo de la lectura `f2_eval_synthetic_bindings`:
 * el navegador no guarda qué pidió, así que otro equipo ve lo mismo y recargar nunca repite una vinculación.
 * Vincular (`f2_eval_bind_synthetic_source`) es siempre una acción del operador; después se vuelve a leer.
 * Disponibilidad sintética de QA: no acredita lotes reales.
 */
import {useEffect,useRef,useState} from 'react';
import {supabase} from '../lib/supabase';
import {desRejection,type ExcessSource} from './desContract';

export type CoverageCapture={id:string;assignmentId:string;trailer:string;crates:number;originId?:string|null};
export type CoverageState='cubierta'|'pendiente'|'comprobando'|'sin_guardar'|'sin_lectura';
export type CoverageRow={capture:CoverageCapture;ordinary:number;excess:number;state:CoverageState;detail:string;requested:string|null;held:string[]};
type Binding={captureId:string;ordinaryQuantity:number|null;ordinarySourceId:string|null;excessQuantity:number|null;excessSourceId:string|null;status:'pending'|'covered'|'consumed'};
type Read={scope:string;by:Record<string,Binding>|null;error:string};
const none:Read={scope:'',by:null,error:''};
/** AVZ-FUN-04 · recepciones habilitadas para acreditar una pesada. Sin recepción la función solo consulta; con ella acredita y reserva. */
export type ReceiptOption={receipt:string;product:string;category:string};
export type AccreditReply={options:ReceiptOption[];message:string;missing:boolean};
const notInstalled=(error:{code?:string;message?:string})=>error.code==='PGRST202'||/could not find the function/i.test(error.message??'');
const denial:Record<string,string>={FUN04_CAPTURE_INVALID:'La pesada no admite acreditación: debe estar guardada, vigente y en un camión confirmado sin salida.',FUN04_RECEIPT_DENIED:'La recepción elegida no está habilitada para esta pesada.',FUN04_RECEIPT_UNAVAILABLE:'La recepción no tiene saldo disponible.',FUN04_ORIGIN_UNACCREDITED:'El origen de la pesada no está acreditado.',FUN04_DENIED:'Su usuario no tiene permiso para acreditar en esta jornada.',FUN04B_ASSIGNMENT_INVALID:'La asignación no admite preparar un exceso: debe estar guardada, confirmada y sin carga cerrada ni salida.',FUN04B_ORIGIN_UNACCREDITED:'Guarde la evaluación con el origen antes de preparar la fuente.',FUN04B_RECEIPT_DENIED:'La recepción elegida no está habilitada para esta línea.',FUN04B_NO_AVAILABLE_BALANCE:'La recepción no tiene saldo disponible.',FUN04B_DENIED:'Su usuario no tiene permiso para preparar fuentes en esta jornada.'};
const why=(code:string|undefined)=>denial[code??'']??(known(code)||code?.startsWith('FUN04')?desRejection(code!):'No se pudo completar la acreditación.');
const known=(code:string|undefined)=>!!code&&(code.startsWith('DES_')||code.startsWith('EVAL_'));

/** AVZ-FUN-04B · prepara la fuente de un exceso antes de pesar. No reserva: la reserva ocurre al guardar la pesada. */
export type PrepareReply={options:ReceiptOption[];source:ExcessSource|null;message:string;missing:boolean};
export async function prepareExcess(day:string,assignmentId:string,originId:string|null,receipt:string|null):Promise<PrepareReply>{
 const empty={options:[],source:null,missing:false};
 try{
  const reply=await supabase.rpc('f2_eval_prepare_qa_excess' as never,{p_day:day,p_assignment:assignmentId,p_origin:originId,p_receipt:receipt} as never).abortSignal(new AbortController().signal);
  if(reply.error){if(notInstalled(reply.error))return {...empty,missing:true,message:'La preparación de fuentes todavía no está instalada en el servidor.'};return {...empty,message:why(reply.error.message)};}
  const data=reply.data as {options?:unknown;source?:ExcessSource}|null;
  if(receipt===null){const options=Array.isArray(data?.options)?data!.options as ReceiptOption[]:[];return {...empty,options,message:options.length?'':'No hay recepciones habilitadas para esta línea.'};}
  const source=data?.source;
  return source&&typeof source.id==='string'&&typeof source.available==='number'?{...empty,source,message:'Fuente preparada: '+source.originRef+' · disponibles '+source.available+'. Todavía no hay reserva.'}:{...empty,message:'No se pudo confirmar la fuente; vuelva a prepararla.'};
 }catch{return {...empty,message:'No se pudo preparar la fuente. Puede repetir la acción: no se duplica.'};}
}

/** Parte ordinaria y excedente de cada pesada vigente, con el mismo reparto por asignación que aplica el servidor. */
export function splitOrdinary(captures:readonly CoverageCapture[],limit:(assignmentId:string)=>number){
 const running=new Map<string,number>(),out=new Map<string,{ordinary:number;excess:number}>();
 for(const c of captures){
  const before=running.get(c.assignmentId)??0,after=before+c.crates,top=limit(c.assignmentId),excess=Math.max(after-top,0)-Math.max(before-top,0);
  running.set(c.assignmentId,after);out.set(c.id,{ordinary:c.crates-excess,excess});
 }
 return out;
}
export function useCoverage({enabled,actor,site,day,revision,captures,limit,saved,authorized}:{enabled:boolean;actor:string;site:string;day:string;revision:number|null;captures:readonly CoverageCapture[];limit:(assignmentId:string)=>number;saved:ReadonlySet<string>;authorized:(trailer:string)=>boolean}){
 const scope=enabled&&actor&&day?[actor,site,day].join(':'):'';
 const [read,setRead]=useState<Read>(none),[tick,setTick]=useState(0),[notes,setNotes]=useState<Record<string,{source:string;message:string}>>({}),[sending,setSending]=useState<readonly string[]>([]);
 const busy=useRef(new Set<string>()),current=useRef(scope),sequence=useRef(0);
 current.current=scope;
 // Se vuelve a leer al cambiar lo guardado y después de cada vinculación, aunque la revisión no cambie.
 const stamp=scope&&captures.some(c=>saved.has(c.id))?[revision,...captures.filter(c=>saved.has(c.id)).map(c=>c.id)].join():'';
 useEffect(()=>{if(!stamp)return;const at=scope,turn=++sequence.current;
  const done=(next:Omit<Read,'scope'>)=>{if(turn===sequence.current&&current.current===at)setRead({scope:at,...next});};
  void (async()=>{try{
   const reply=await supabase.rpc('f2_eval_synthetic_bindings' as never,{p_day:day} as never).abortSignal(new AbortController().signal);
   const rows=(reply.data as {coverage?:unknown}|null)?.coverage;
   if(reply.error||!Array.isArray(rows))return done({by:null,error:known(reply.error?.message)?desRejection(reply.error!.message):'No se pudo consultar la cobertura.'});
   done({by:Object.fromEntries((rows as Binding[]).map(b=>[b.captureId,b])),error:''});
  }catch{done({by:null,error:'No se pudo consultar la cobertura.'});}})();
 },[scope,stamp,tick]);
 const refresh=()=>{setRead(cur=>({...cur,error:''}));setTick(n=>n+1);};
 const bind=async(captureId:string,sourceId:string)=>{
  const at=scope,key=at+':'+captureId;if(!at||!saved.has(captureId)||busy.current.has(key))return;
  busy.current.add(key);setSending(cur=>[...cur,key]);
  const note=(message:string)=>setNotes(cur=>({...cur,[key]:{source:sourceId,message}}));
  const uncertain='Resultado incierto: revise el estado leído del servidor antes de reintentar.';
  try{
   const reply=await supabase.rpc('f2_eval_bind_synthetic_source' as never,{p_day:day,p_capture:captureId,p_source:sourceId} as never).abortSignal(new AbortController().signal);
   const data=reply.data as {captureId?:unknown;status?:unknown}|null;
   if(reply.error)note(known(reply.error.message)?desRejection(reply.error.message):uncertain);
   else note(data?.captureId===captureId&&data.status==='reserved'?'':uncertain);
  }catch{note(uncertain);}
  finally{busy.current.delete(key);setSending(cur=>cur.filter(k=>k!==key));if(current.current===at)refresh();}
 };
 const split=splitOrdinary(captures,limit),mine=read.scope===scope?read:none;
 const rows:CoverageRow[]=enabled?captures.map(capture=>{
  const local=split.get(capture.id)!,found=mine.by?.[capture.id],key=scope+':'+capture.id,note=notes[key];
  const held=[found?.ordinarySourceId,found?.excessSourceId].filter((id):id is string=>!!id);
  const row=(state:CoverageState,detail:string):CoverageRow=>({capture,ordinary:found?.ordinaryQuantity??local.ordinary,excess:found?.excessQuantity??local.excess,state,detail,requested:note?.source??found?.ordinarySourceId??null,held});
  if(found?.status==='consumed'||authorized(capture.trailer))return row('cubierta','Consumida por la salida autorizada.');
  if(!saved.has(capture.id))return row('sin_guardar','Guarde la evaluación antes de vincular la fuente.');
  if(found?.status==='covered')return row('cubierta','Reserva acreditada por el servidor.');
  if(mine.error)return row('sin_lectura',mine.error);
  if(sending.includes(key)||!found)return row('comprobando','Consultando al servidor…');
  return row('pendiente',note?.message||'Falta vincular una fuente.');
 }):[];
 /** Acción del operador, nunca en segundo plano: sin `receipt` devuelve las opciones; con él acredita y se vuelve a leer la cobertura. */
 async function accredit(captureId:string,receipt:string|null):Promise<AccreditReply>{
  const at=scope,key=at+':'+captureId,none={options:[],missing:false};
  if(!at||!saved.has(captureId))return {...none,message:'Guarde la evaluación antes de acreditar.'};
  if(busy.current.has(key))return {...none,message:'Hay una solicitud en curso para esta pesada.'};
  busy.current.add(key);let sent=false;
  try{
   sent=receipt!==null;
   const reply=await supabase.rpc('f2_eval_accredit_qa_capture' as never,{p_day:day,p_capture:captureId,p_receipt:receipt} as never).abortSignal(new AbortController().signal);
   if(reply.error){if(notInstalled(reply.error))return {options:[],missing:true,message:'La acreditación desde la aplicación todavía no está instalada en el servidor. La vinculación de fuentes sigue disponible.'};return {...none,message:why(reply.error.message)};}
   const data=reply.data as {captureId?:unknown;options?:unknown;status?:unknown;quantity?:unknown;product?:unknown;category?:unknown}|null;
   if(receipt===null){const options=Array.isArray(data?.options)?data!.options as ReceiptOption[]:[];return {options,missing:false,message:options.length?'':'No hay recepciones habilitadas para esta pesada.'};}
   return {...none,message:data?.captureId===captureId&&data.status==='reserved'?'Acreditada: '+String(data.quantity??'')+' jaba(s) reservadas de '+receipt+'.':'Resultado incierto: revise la cobertura antes de reintentar.'};
  }catch{return {...none,message:sent?'Resultado incierto: revise la cobertura antes de reintentar.':'No se pudo consultar las recepciones.'};}
  finally{busy.current.delete(key);if(sent&&current.current===at)refresh();}
 }
 return {rows,bind,refresh,accredit};
}
