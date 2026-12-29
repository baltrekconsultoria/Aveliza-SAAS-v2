import type {EvaluationCapture} from '../features/warehouseT2/WarehouseT2ConnectedSimulation';
import type {LoadClosure} from './operationRecords';
import type {DispatchList} from './DispatchLists';
import {customerOf,type VehicleInfo} from './dispatchDocs';

/**
 * AVZ-DES-01 · estado de despacho por camión, derivado de lo que ya existe (pesadas, tickets por cliente y cierre de carga).
 * Tres actos distintos: cerrar la lista de un cliente (ticket), cerrar la carga de un camión y autorizar la salida.
 * La autorización no tiene registro todavía: este modelo solo dice si estaría en condiciones de pedirse. No guarda nada.
 */
export type DepartureStage='sin_pesadas'|'pesando'|'pesadas_sin_ticket'|'lista_para_cerrar_carga'|'carga_cerrada';
export type DepartureCustomer={customer:string;tickets:string[];openWeighings:number;openCrates:number;crates:number};
/** Lo asignado a un camión (plan de asignación, solo lectura). */
export type AssignedLoad={id:string;trailer:string;order:string;customer:string;assigned:number;target?:number};
/** `pending`: saldo por cargar (asignado − cargado, nunca negativo). Es saldo, no entrega. `reason`: motivo escrito para justificar la diferencia. */
export type Reconciliation={id:string;order:string;customer:string;assigned:number;target:number;loaded:number;diff:number;pending:number;reason:string|null;justified:boolean;state:'conciliado'|'faltan'|'excede'|'sin_asignacion'};
export type DepartureOptions={driverRequired?:boolean;reasons?:Readonly<Record<string,string>>};
export type TruckDeparture={trailer:string;stage:DepartureStage;customers:DepartureCustomer[];tickets:string[];weighings:number;crates:number;pendingCrates:number;openWeighings:number;load:string|null;blockers:string[];ready:boolean;plate:string|null;driver:string|null;reconciliation:Reconciliation[];unreconciled:number;unjustified:number;canPrepare:boolean};

export const stageLabels:Record<DepartureStage,string>={
 sin_pesadas:'Sin pesadas',pesando:'Pesando',pesadas_sin_ticket:'Pesadas sin ticket',lista_para_cerrar_carga:'Lista para cerrar la carga',carga_cerrada:'Carga cerrada'
};

export function truckDeparture(trailer:string,captures:readonly EvaluationCapture[],lists:readonly DispatchList[],loads:readonly LoadClosure[],pendingCrates:number,assignments:readonly AssignedLoad[]=[],vehicle?:VehicleInfo,options:DepartureOptions={}):TruckDeparture{
 const own=captures.filter(c=>c.trailer===trailer),ticketOf=new Map<string,string>();
 lists.forEach(l=>l.captureIds.forEach(id=>ticketOf.set(id,l.code)));
 const by=new Map<string,DepartureCustomer>();
 for(const c of own){
  const key=customerOf(c),row=by.get(key)??{customer:key,tickets:[],openWeighings:0,openCrates:0,crates:0};
  row.crates+=c.crates;
  const ticket=ticketOf.get(c.id);
  if(ticket){if(!row.tickets.includes(ticket))row.tickets.push(ticket);}else{row.openWeighings++;row.openCrates+=c.crates;}
  by.set(key,row);
 }
 const customers=[...by.values()].sort((a,b)=>a.customer.localeCompare(b.customer,'es'));
 const closure=loads.find(l=>l.trailer===trailer),load=closure?.code??null;
 const openWeighings=customers.reduce((n,c)=>n+c.openWeighings,0),tickets=[...new Set(customers.flatMap(c=>c.tickets))];
 const blockers:string[]=[];
 if(!own.length)blockers.push('El camión no tiene pesadas.');
 if(openWeighings>0)blockers.push(openWeighings+' pesada(s) de '+customers.filter(c=>c.openWeighings>0).length+' cliente(s) sin ticket emitido.');
 if(own.length&&!load)blockers.push('La carga del camión no está cerrada.');
 if(own.length&&options.driverRequired&&!vehicle?.driver)blockers.push('Falta el chofer T2: es obligatorio para el cierre definitivo de la carga.');
 const stage:DepartureStage=!own.length?'sin_pesadas':load?'carga_cerrada':pendingCrates>0?'pesando':openWeighings>0?'pesadas_sin_ticket':'lista_para_cerrar_carga';
 // Asignado frente a cargado, por asignación. Las diferencias se informan; no bloquean mientras la regla no esté definida.
 const reasons=options.reasons??{},line=(r:Pick<Reconciliation,'id'|'order'|'customer'|'assigned'|'target'|'loaded'|'diff'|'state'>):Reconciliation=>{const reason=reasons[r.id]?.trim()||null;return {...r,pending:Math.max(0,r.target-r.loaded),reason,justified:(r.diff===0&&r.loaded===r.target)||!!reason};};
 const mine=assignments.filter(a=>a.trailer===trailer),reconciliation:Reconciliation[]=mine.map(a=>{const loaded=own.filter(c=>c.assignmentId===a.id).reduce((n,c)=>n+c.crates,0),diff=loaded-a.assigned,target=closure?.lines?.find(x=>x.assignmentId===a.id)?.operationalTarget??a.target??a.assigned;return line({id:a.id,order:a.order,customer:a.customer,assigned:a.assigned,target,loaded,diff,state:loaded===target?'conciliado':loaded<target?'faltan':'excede'});});
 const known=new Set(mine.map(a=>a.id));
 // Sin plan de asignación disponible no hay con qué comparar: no se inventan diferencias.
 for(const id of assignments.length?new Set(own.map(c=>c.assignmentId)):[])if(!known.has(id)){const items=own.filter(c=>c.assignmentId===id),n=items.reduce((t,c)=>t+c.crates,0);reconciliation.push(line({id,order:'—',customer:customerOf(items[0]),assigned:0,target:0,loaded:n,diff:n,state:'sin_asignacion'}));}
 return {trailer,plate:vehicle?.plate??null,driver:vehicle?.driver??null,reconciliation,unreconciled:reconciliation.filter(r=>r.state!=='conciliado').length,unjustified:reconciliation.filter(r=>!r.justified).length,canPrepare:blockers.length===0&&reconciliation.every(r=>r.justified),stage,customers,tickets,weighings:own.length,crates:own.reduce((n,c)=>n+c.crates,0),pendingCrates,openWeighings,load,blockers,ready:blockers.length===0};
}

/** Condiciones que Roberto debe confirmar antes de habilitar la operación. Se muestran en la vista de revisión. */
export const departureQuestions:readonly string[]=[
 'Confirmado: toda pesada cargada debe tener ticket emitido antes de autorizar. Sigue abierto: hoy una diferencia entre lo asignado y lo cargado exige un motivo escrito, pero no tiene que ser cero. ¿Alguna diferencia debe bloquear de todos modos, o requerir a un supervisor?',
 '¿La autorización es por camión completo o por ticket de cliente? Hoy se propone por camión.',
 '¿Quién cierra la carga y quién autoriza: el mismo pesador o dos personas distintas? ¿Sigue haciendo falta la confirmación del Supervisor Logístico sobre la hoja de carga?',
 '¿Se puede revocar una autorización, reabrir una carga o agregar una pesada después? ¿Quién y con qué motivo queda registrado?',
 '¿Qué se imprime o se entrega al autorizar: ticket, hoja por camión o ambos? ¿Quién recibe el documento?',
 '¿Qué debe bloquear la autorización (mortalidad sin revisar, hora de llegada vacía, placa o chofer sin informar)?',
 '¿Qué pesador puede autorizar: cualquiera con la función de pesador o solo el asignado a esa carga? ¿Debe poder hacerlo fuera de su jornada?',
 'Después de autorizar, ¿el chofer de reparto T2 empieza sus entregas y devoluciones? ¿Qué estado muestra el camión mientras tanto?'
];
