/**
 * AVZ-FUN-04D · antes de pesar, qué líneas asignadas no tienen una relación QA activa y por qué.
 * Solo lee `f2_eval_qa_relations`; la activación la hace el servidor al verificar cada pedido.
 * Sin relaciones aprobadas en la jornada, o sin la función instalada, no se muestra nada.
 */
import {useEffect,useState} from 'react';
import {supabase} from '../lib/supabase';
import {relationGaps,type QaPlannedLine,type QaRelation} from './qaRelations';

export function useQaRelations(day:string,revision:number|null,enabled:boolean):QaRelation[]{
 const [read,setRead]=useState<{day:string;relations:QaRelation[]}>({day:'',relations:[]});
 useEffect(()=>{
  if(!enabled)return;
  let live=true;
  void (async()=>{
   try{
    const reply=await supabase.rpc('f2_eval_qa_relations' as never,{p_day:day} as never);
    const data=reply.data as {relations?:unknown}|null;
    if(live)setRead({day,relations:!reply.error&&Array.isArray(data?.relations)?data!.relations as QaRelation[]:[]});
   }catch{if(live)setRead({day,relations:[]});}
  })();
  return()=>{live=false;};
 },[day,revision,enabled]);
 return enabled&&read.day===day?read.relations:[];
}

/** Resumen de una línea; el detalle se despliega y se filtra. La línea seleccionada se advierte además en la estación. */
export function QaRelationsNotice({relations,lines}:{relations:readonly QaRelation[];lines:readonly QaPlannedLine[]}){
 const [filter,setFilter]=useState('');
 if(!relations.length||!lines.length)return null;
 const gaps=relationGaps(relations,lines);
 if(!gaps.length)return <p data-f2-qa-relations="ok" role="status" className="rounded border border-emerald-600 bg-emerald-50 px-2 py-1 text-sm text-emerald-950">Relaciones QA activas para todas las líneas asignadas.</p>;
 const wanted=filter.trim().toLowerCase(),shown=gaps.filter(g=>(g.label+' '+g.reason).toLowerCase().includes(wanted));
 return <details data-f2-qa-relations="gaps" className="rounded border border-amber-600 bg-amber-50 px-2 py-1 text-sm text-amber-950">
  <summary className="cursor-pointer font-semibold">{gaps.length} línea(s) con incidencias de disponibilidad — Ver detalle</summary>
  <p className="mt-1">No pese estas líneas: no se podrán acreditar y bloquearían el ticket del cliente.</p>
  <input aria-label="Filtrar incidencias" placeholder="Filtrar por pedido, cliente, producto o motivo" className="mt-1 w-full rounded border border-amber-600 bg-white px-2" value={filter} onChange={e=>setFilter(e.target.value)}/>
  <ul className="mt-1 max-h-56 overflow-auto">{shown.map(g=><li key={g.label+g.reason}>{g.label}: {g.reason}.</li>)}</ul>
 </details>;
}
