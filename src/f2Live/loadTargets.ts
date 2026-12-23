/**
 * AVZ-FUN-02 · objetivo operativo de cada asignación confirmada. Sale solo de `f2_eval_load_adjustments`:
 * la planificación original no se toca y el ajuste lo registra el servidor (`f2_eval_adjust_load`).
 */
import {useEffect,useRef,useState} from 'react';
import {supabase} from '../lib/supabase';
import {desRejection} from './desContract';

export type LoadTargetEvent={assignmentId:string;trailer:string;originalCrates:number;previousCrates:number;newCrates:number;capturedCrates:number;reservedCrates:number;pendingCoverage:number;reason:string;at:string;revision:number};
/** `no_instalado`: el servidor no tiene el contrato; los objetivos son la planificación original. */
export type TargetsState='sin_consultar'|'leidos'|'no_instalado'|'sin_lectura';
type Read={scope:string;state:TargetsState;events:readonly LoadTargetEvent[];error:string};
const none:Read={scope:'',state:'sin_consultar',events:[],error:''};
const whole=(v:unknown)=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
const valid=(e:unknown):e is LoadTargetEvent=>{const x=e as Record<string,unknown>|null;return !!x&&typeof x.assignmentId==='string'&&typeof x.reason==='string'&&typeof x.at==='string'&&whole(x.newCrates)&&whole(x.previousCrates)&&whole(x.originalCrates);};

export function useLoadTargets({enabled,actor,site,day,revision}:{enabled:boolean;actor:string;site:string;day:string;revision:number|null}){
 const scope=enabled&&actor&&day?[actor,site,day].join(':'):'';
 const [read,setRead]=useState<Read>(none),[tick,setTick]=useState(0),current=useRef(scope),sequence=useRef(0),missing=useRef('');
 current.current=scope;
 // Se vuelve a leer cuando cambia la revisión guardada (un ajuste la incrementa).
 const stamp=scope&&revision!==null&&revision>0?scope+':'+revision:'';
 useEffect(()=>{if(!stamp||missing.current===scope)return;const at=scope,turn=++sequence.current;
  const done=(next:(previous:Read)=>Read)=>{if(turn===sequence.current&&current.current===at)setRead(next);};
  const failed=(error:string)=>done(cur=>({scope:at,state:'sin_lectura',events:cur.scope===at?cur.events:[],error}));
  void (async()=>{try{
   const reply=await supabase.rpc('f2_eval_load_adjustments' as never,{p_day:day} as never).abortSignal(new AbortController().signal);
   if(reply.error){
    if(reply.error.code==='PGRST202'||/could not find the function/i.test(reply.error.message??'')){missing.current=at;return done(()=>({scope:at,state:'no_instalado',events:[],error:''}));}
    return failed(/^(FUN02_|EVAL_)/.test(reply.error.message??'')?desRejection(reply.error.message!):'No se pudieron consultar los ajustes de carga.');
   }
   const rows=(reply.data as {adjustments?:unknown}|null)?.adjustments;
   if(!Array.isArray(rows)||!rows.every(valid))return failed('No se pudieron consultar los ajustes de carga.');
   done(()=>({scope:at,state:'leidos',events:rows,error:''}));
  }catch{failed('No se pudieron consultar los ajustes de carga.');}})();
 },[stamp,tick]);
 const mine=read.scope===scope?read:none;
 const history=(assignmentId:string)=>mine.events.filter(e=>e.assignmentId===assignmentId);
 return {state:mine.state,error:mine.error,history,
  target:(assignmentId:string,planned:number)=>history(assignmentId).at(-1)?.newCrates??planned,
  refresh:()=>{missing.current='';setTick(n=>n+1);}};
}
