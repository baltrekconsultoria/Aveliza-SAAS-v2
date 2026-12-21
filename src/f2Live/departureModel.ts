import type {EvaluationCapture} from '../features/warehouseT2/WarehouseT2ConnectedSimulation';
import type {LoadClosure} from './operationRecords';
import type {DispatchList} from './DispatchLists';
import {customerOf} from './dispatchDocs';

/**
 * AVZ-DES-01 · estado de despacho por camión, derivado de lo que ya existe (pesadas, tickets por cliente y cierre de carga).
 * Tres actos distintos: cerrar la lista de un cliente (ticket), cerrar la carga de un camión y autorizar la salida.
 * La autorización no tiene registro todavía: este modelo solo dice si estaría en condiciones de pedirse. No guarda nada.
 */
export type DepartureStage='sin_pesadas'|'pesando'|'pesadas_sin_ticket'|'lista_para_cerrar_carga'|'carga_cerrada';
export type DepartureCustomer={customer:string;tickets:string[];openWeighings:number;openCrates:number;crates:number};
export type TruckDeparture={trailer:string;stage:DepartureStage;customers:DepartureCustomer[];tickets:string[];weighings:number;crates:number;pendingCrates:number;openWeighings:number;load:string|null;blockers:string[];ready:boolean};

export const stageLabels:Record<DepartureStage,string>={
 sin_pesadas:'Sin pesadas',pesando:'Pesando',pesadas_sin_ticket:'Pesadas sin ticket',lista_para_cerrar_carga:'Lista para cerrar la carga',carga_cerrada:'Carga cerrada'
};

export function truckDeparture(trailer:string,captures:readonly EvaluationCapture[],lists:readonly DispatchList[],loads:readonly LoadClosure[],pendingCrates:number):TruckDeparture{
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
 const load=loads.find(l=>l.trailer===trailer)?.code??null;
 const openWeighings=customers.reduce((n,c)=>n+c.openWeighings,0),tickets=[...new Set(customers.flatMap(c=>c.tickets))];
 const blockers:string[]=[];
 if(!own.length)blockers.push('El camión no tiene pesadas.');
 if(pendingCrates>0)blockers.push('Quedan '+pendingCrates+' jabas por pesar.');
 if(openWeighings>0)blockers.push(openWeighings+' pesada(s) de '+customers.filter(c=>c.openWeighings>0).length+' cliente(s) sin ticket emitido.');
 if(own.length&&!load)blockers.push('La carga del camión no está cerrada.');
 const stage:DepartureStage=!own.length?'sin_pesadas':load?'carga_cerrada':pendingCrates>0?'pesando':openWeighings>0?'pesadas_sin_ticket':'lista_para_cerrar_carga';
 return {trailer,stage,customers,tickets,weighings:own.length,crates:own.reduce((n,c)=>n+c.crates,0),pendingCrates,openWeighings,load,blockers,ready:blockers.length===0};
}

/** Condiciones que Roberto debe confirmar antes de habilitar la operación. Se muestran en la vista de revisión. */
export const departureQuestions:readonly string[]=[
 'Condiciones mínimas para autorizar: ¿carga cerrada, todos los tickets emitidos y cero jabas pendientes? ¿Se permite salir con jabas pendientes o con un ticket abierto, y con qué motivo?',
 '¿La autorización es por camión completo o por ticket de cliente? Hoy se propone por camión.',
 '¿Quién cierra la carga y quién autoriza: el mismo pesador o dos personas distintas? ¿Sigue haciendo falta la confirmación del Supervisor Logístico sobre la hoja de carga?',
 '¿Se puede revocar una autorización, reabrir una carga o agregar una pesada después? ¿Quién y con qué motivo queda registrado?',
 '¿Qué se imprime o se entrega al autorizar: ticket, hoja por camión o ambos? ¿Quién recibe el documento?',
 '¿Qué debe bloquear la autorización (mortalidad sin revisar, hora de llegada vacía, placa o chofer sin informar)?',
 '¿Qué pesador puede autorizar: cualquiera con la función de pesador o solo el asignado a esa carga? ¿Debe poder hacerlo fuera de su jornada?',
 'Después de autorizar, ¿el chofer de reparto T2 empieza sus entregas y devoluciones? ¿Qué estado muestra el camión mientras tanto?'
];
