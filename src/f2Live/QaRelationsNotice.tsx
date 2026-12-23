/**
 * AVZ-FUN-04D · antes de pesar, qué líneas asignadas no tienen una relación QA activa y por qué.
 * Solo lee `f2_eval_qa_relations`; la activación la hace el servidor al verificar cada pedido.
 * Sin relaciones aprobadas en la jornada, o sin la función instalada, no se muestra nada.
 */
import {useEffect,useState} from 'react';
import {supabase} from '../lib/supabase';
import {relationGaps,type QaPlannedLine,type QaRelation} from './qaRelations';

export function QaRelationsNotice({day,revision,lines}:{day:string;revision:number|null;lines:readonly QaPlannedLine[]}){
 const [read,setRead]=useState<{day:string;relations:QaRelation[]}>({day:'',relations:[]});
 useEffect(()=>{
  let live=true;
  void (async()=>{
   try{
    const reply=await supabase.rpc('f2_eval_qa_relations' as never,{p_day:day} as never);
    const data=reply.data as {relations?:unknown}|null;
    if(live)setRead({day,relations:!reply.error&&Array.isArray(data?.relations)?data!.relations as QaRelation[]:[]});
   }catch{if(live)setRead({day,relations:[]});}
  })();
  return()=>{live=false;};
 },[day,revision]);
 if(read.day!==day||!read.relations.length||!lines.length)return null;
 const gaps=relationGaps(read.relations,lines);
 if(!gaps.length)return <p data-f2-qa-relations="ok" role="status" className="rounded border border-emerald-600 bg-emerald-50 p-2 text-sm text-emerald-950">Relaciones QA activas para todas las líneas asignadas.</p>;
 return <section data-f2-qa-relations="gaps" role="alert" className="rounded border border-amber-600 bg-amber-50 p-2 text-sm text-amber-950">
  <p className="font-semibold">No pese estas líneas: no se podrán acreditar y bloquearían el ticket del cliente.</p>
  <ul>{gaps.map(g=><li key={g.label+g.reason}>{g.label}: {g.reason}.</li>)}</ul>
 </section>;
}
