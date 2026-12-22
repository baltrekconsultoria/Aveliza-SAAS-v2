/**
 * AVZ-INT-03 · cobertura de disponibilidad de la cantidad ordinaria de cada pesada (`f2_eval_bind_synthetic_source`).
 * Primero se guarda la pesada; después se vincula su fuente. La acreditación es siempre la respuesta del servidor:
 * el navegador solo recuerda qué fuente se pidió, para repetir la misma solicitud (idempotente) tras un fallo o una recarga.
 * Disponibilidad sintética de QA: no acredita lotes reales.
 */
import {useEffect,useRef,useState} from 'react';
import {supabase} from '../lib/supabase';
import {desRejection} from './desContract';

export type CoverageCapture={id:string;assignmentId:string;trailer:string;crates:number;originId?:string|null};
export type CoverageState='cubierta'|'pendiente'|'comprobando'|'sin_guardar';
export type CoverageRow={capture:CoverageCapture;ordinary:number;excess:number;state:CoverageState;detail:string;requested:string|null};
type Reply={state:'comprobando'|'reservada'|'fallida';message:string};

/** Parte ordinaria y excedente de cada pesada vigente, con el mismo reparto por asignación que aplica el servidor. */
export function splitOrdinary(captures:readonly CoverageCapture[],limit:(assignmentId:string)=>number){
 const running=new Map<string,number>(),out=new Map<string,{ordinary:number;excess:number}>();
 for(const c of captures){
  const before=running.get(c.assignmentId)??0,after=before+c.crates,top=limit(c.assignmentId),excess=Math.max(after-top,0)-Math.max(before-top,0);
  running.set(c.assignmentId,after);out.set(c.id,{ordinary:c.crates-excess,excess});
 }
 return out;
}
export function useCoverage({enabled,actor,site,day,captures,limit,saved,authorized}:{enabled:boolean;actor:string;site:string;day:string;captures:readonly CoverageCapture[];limit:(assignmentId:string)=>number;saved:ReadonlySet<string>;authorized:(trailer:string)=>boolean}){
 const scope=enabled&&actor&&day?`aveliza:des-coverage:${actor}:${site}:${day}:`:'';
 const [replies,setReplies]=useState<{scope:string;by:Record<string,Reply>}>({scope:'',by:{}}),[,setVersion]=useState(0),busy=useRef(new Set<string>()),current=useRef(scope);
 current.current=scope;
 const by=replies.scope===scope?replies.by:{};
 const requested=(captureId:string)=>{try{return scope?window.localStorage.getItem(scope+captureId):null;}catch{return null;}};
 const put=(at:string,captureId:string,reply:Reply)=>{if(current.current===at)setReplies(cur=>({scope:at,by:{...(cur.scope===at?cur.by:{}),[captureId]:reply}}));};
 const bind=async(captureId:string,sourceId:string)=>{
  const at=scope;if(!at||!saved.has(captureId)||busy.current.has(at+captureId))return;
  busy.current.add(at+captureId);
  try{window.localStorage.setItem(at+captureId,sourceId);}catch{/* sin almacenamiento habrá que volver a elegir la fuente */}
  setVersion(n=>n+1);put(at,captureId,{state:'comprobando',message:''});
  try{
   const reply=await supabase.rpc('f2_eval_bind_synthetic_source' as never,{p_day:day,p_capture:captureId,p_source:sourceId} as never).abortSignal(new AbortController().signal);
   const data=reply.data as {captureId?:unknown;status?:unknown}|null;
   if(reply.error)put(at,captureId,{state:'fallida',message:reply.error.message?.startsWith('DES_')||reply.error.message?.startsWith('EVAL_')?desRejection(reply.error.message):'Resultado incierto: reintente; no se duplica la pesada ni la reserva.'});
   else if(data?.captureId!==captureId||data.status!=='reserved')put(at,captureId,{state:'fallida',message:'Respuesta no verificable: reintente; no se duplica.'});
   else put(at,captureId,{state:'reservada',message:''});
  }catch{put(at,captureId,{state:'fallida',message:'Resultado incierto: reintente; no se duplica la pesada ni la reserva.'});}
  finally{busy.current.delete(at+captureId);}
 };
 const split=splitOrdinary(captures,limit);
 const rows:CoverageRow[]=enabled?captures.map(capture=>{
  const {ordinary,excess}=split.get(capture.id)!,source=requested(capture.id),reply=by[capture.id];
  const row=(state:CoverageState,detail:string):CoverageRow=>({capture,ordinary,excess,state,detail,requested:source});
  if(authorized(capture.trailer))return row('cubierta','Consumida por la salida autorizada.');
  if(!saved.has(capture.id))return row('sin_guardar','Guarde la evaluación antes de vincular la fuente.');
  if(ordinary<=0)return row('cubierta','Cubierta por la reserva del exceso.');
  if(reply?.state==='reservada')return row('cubierta','Reserva confirmada por el servidor.');
  if(reply?.state==='comprobando'||source&&!reply)return row('comprobando','Consultando al servidor…');
  return row('pendiente',reply?.message??'Falta vincular una fuente.');
 }):[];
 // Tras recargar, la acreditación se recupera repitiendo la misma solicitud: el servidor responde `replayed` sin reservar otra vez.
 const recover=rows.filter(r=>r.state==='comprobando'&&!by[r.capture.id]).map(r=>r.capture.id).join('\n');
 useEffect(()=>{if(!recover)return;void (async()=>{for(const id of recover.split('\n')){const source=requested(id);if(source)await bind(id,source);}})();},[recover,scope]);
 return {rows,bind};
}
