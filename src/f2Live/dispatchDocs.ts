import type {EvaluationCapture} from '../features/warehouseT2/WarehouseT2ConnectedSimulation';
import type {TicketDetail} from './DispatchLists';

/**
 * Pure derivations behind the internal dispatch documents (client ticket and truck sheet).
 * Nothing here is stored: every document is rebuilt from captures, lists, load closures and returns.
 */
export const INTERNAL_NOTICE='Documento interno de evaluación · sin validez fiscal · no autoriza la salida';
/** `unitsSource` solo existe si la pantalla de pesaje lo informa; hoy no se persiste y las aves quedan «sin proc.». */
export type DocCapture=EvaluationCapture&{bird?:string;units?:number;unitsSource?:'registered'|'calculated'};
/** Vehicle and driver as known today. The T2 masters (future) fill the same shape without changing the documents. */
export type VehicleInfo={plate?:string|null;driver?:string|null;vehicleId?:string|null};
export type DeliverySlot={position:number;order:string};
export type DeliveryGroup={position:number|null;customer:string;orders:string[];items:DocCapture[]};

/**
 * Prints one document only. Every printable copy lives in <body> under [data-f2-print=key]; the print CSS shows the one marked here.
 * The mark is removed when printing ends, so a later Ctrl+P prints the page normally.
 */
export function printDocument(key:string){
 const copies=[...document.querySelectorAll('[data-f2-print]')];
 copies.forEach(e=>e.toggleAttribute('data-f2-printing',e.getAttribute('data-f2-print')===key));
 window.addEventListener('afterprint',()=>copies.forEach(e=>e.removeAttribute('data-f2-printing')),{once:true});
 window.print();
}

/** Módulo de despacho de aves vivas (confirmado por el funcional: «M1»). */
export const DISPATCH_MODULE='M1';
/** Correlativo de seis dígitos del ticket. Provisional: sale del número de la lista hasta definir el mecanismo definitivo. */
export function provisionalCorrelative(code:string){const n=/(\d+)$/.exec(code);return n?String(Number(n[1])).padStart(6,'0'):'000000';}
/**
 * Categoría de precio, tal como llega del origen: se muestra el código original. No se interpreta como «VIVO n» mientras
 * no exista una homologación verificada (VIVO, VIVO 1, 2 y 3 son categorías ligadas a proveedor y lote).
 */
export function categoryCode(category:number|null|undefined):{label:string;known:boolean}{
 if(category===undefined||category===null||!Number.isInteger(category)||category<0)return {label:'Categoría pendiente',known:false};
 return {label:'Categoría '+category,known:true};
}

/** Procedencia de las aves de una pesada: registradas, calculadas o desconocidas (sin dato o sin fuente acreditada). */
export type UnitsState='registrada'|'calculada'|'desconocida';
export function unitsState(c:DocCapture):UnitsState{
 if(!c.units)return 'desconocida';
 return c.unitsSource==='registered'?'registrada':c.unitsSource==='calculated'?'calculada':'desconocida';
}
/** Texto de aves de un grupo: lo registrado, lo calculado («calc.») y lo de procedencia desconocida («sin proc.», «?» si no hay dato). */
export function unitsSummary(items:readonly DocCapture[]):string{
 const total=(state:UnitsState,only?:boolean)=>items.filter(c=>unitsState(c)===state&&(only===undefined||!!c.units===only)).reduce((n,c)=>n+(c.units??0),0);
 const parts:string[]=[],reg=total('registrada'),calc=total('calculada'),unk=total('desconocida',true);
 if(reg)parts.push(String(reg));if(calc)parts.push(calc+' calc.');if(unk)parts.push(unk+' sin proc.');
 if(items.some(c=>!c.units))parts.push('?');
 return parts.join(' + ');
}

export const customerOf=(c:EvaluationCapture)=>c.customer?.trim()||c.assignmentLabel;

/** Lo que la aplicación todavía no puede acreditar. Se lista en el documento en lugar de suponerlo. */
export function pendingData(items:readonly DocCapture[],info:(c:EvaluationCapture)=>TicketDetail,vehicle?:VehicleInfo):string[]{
 const out:string[]=[];
 if(!vehicle?.plate)out.push('placa');
 if(!vehicle?.driver)out.push('chofer');
 if(items.length&&items.some(c=>!c.units))out.push('aves');
 else if(items.length&&items.some(c=>unitsState(c)==='desconocida'))out.push('procedencia de aves');
 if(items.length&&!items.every(c=>info(c).category!==undefined&&info(c).category!==null))out.push('categoría de precio');
 if(items.length&&!items.every(c=>c.originLabel))out.push('origen');
 return out;
}

/** Clients in delivery order. A capture without a known slot goes last, in weighing order. */
export function deliveryGroups(items:readonly DocCapture[],slot:(c:EvaluationCapture)=>DeliverySlot|null):DeliveryGroup[]{
 const by=new Map<string,DeliveryGroup>();
 for(const c of items){
  const key=customerOf(c),s=slot(c),group=by.get(key)??{position:null,customer:key,orders:[],items:[]};
  if(s){group.position=group.position===null?s.position:Math.min(group.position,s.position);if(!group.orders.includes(s.order))group.orders.push(s.order);}
  group.items.push(c);by.set(key,group);
 }
 const first=(g:DeliveryGroup)=>g.items.map(c=>c.capturedAt).sort()[0]??'';
 return [...by.values()].sort((a,b)=>(a.position??Infinity)-(b.position??Infinity)||first(a).localeCompare(first(b)));
}

export const sumOf=<T,>(items:readonly T[],f:(x:T)=>number)=>items.reduce((n,x)=>n+f(x),0);
export const tareOf=(c:EvaluationCapture)=>c.tarePerCrate*c.crates;
export const productOf=(c:EvaluationCapture)=>c.assignmentLabel.split(' · ').slice(1).join(' · ')||c.assignmentLabel;
