/** AVZ-FUN-06A: pedido adicional creado desde Pesadas. Solo arma un borrador en pantalla: no genera identificadores
 * comerciales, no guarda y no reserva. El registro, la disponibilidad y el ticket dependen del contrato de Codex. */
export type AdditionalCustomer={key:string;name:string};
export type AdditionalTruck={id:string;label:string};
export type DraftWeighing={row:number;product:string;bird:string;crate:string;crates:number;tarePerCrate:number;gross:number;net:number;
 /** Aves según la densidad elegida; null si no se indicó ave y densidad. */
 units:number|null;scaleId:string;capturedAt:string;source:'simulator'|'hardware'};
export type AdditionalOrderDraft={day:string;truck:string;customer:AdditionalCustomer;weighings:readonly DraftWeighing[]};
/** Único punto de conexión pendiente. Sin él la pantalla no registra nada. */
export type AdditionalOrderPort={register:(draft:AdditionalOrderDraft)=>Promise<{ok:boolean;message:string}>};

const collate=(a:string,b:string)=>a.localeCompare(b,'es');
/** Clientes de los pedidos verificados de la jornada; el maestro completo aún no se expone a la aplicación. */
export function dayCustomers(names:readonly (string|null|undefined)[]):AdditionalCustomer[]{
 const byKey=new Map<string,string>();
 for(const raw of names){const name=(raw??'').trim().replace(/\s+/g,' ');if(name&&!byKey.has(name.toLocaleLowerCase('es')))byKey.set(name.toLocaleLowerCase('es'),name);}
 return [...byKey].map(([key,name])=>({key,name})).sort((a,b)=>collate(a.name,b.name));
}
/** Camiones confirmados que siguen abiertos: sin carga cerrada ni salida autorizada. */
export function openTrucks(confirmed:readonly string[],closed:ReadonlySet<string>,departed:ReadonlySet<string>):string[]{
 return [...new Set(confirmed)].filter(t=>!closed.has(t)&&!departed.has(t));
}
export function draftWeighing(input:{row:number;product:string;bird:string;crate:string;crates:number;tarePerCrate:number|undefined;
 reading:{scaleId:string;weightKg:number;online:boolean;stable:boolean;source:'simulator'|'hardware'}|undefined;at:string}):DraftWeighing|string{
 const {product,crate,crates,tarePerCrate:tare,reading,bird}=input;
 if(!product)return 'Seleccione el producto.';
 if(!crate||crate==='SE'||tare===undefined)return 'Seleccione el envase con tara de catálogo.';
 if(!Number.isSafeInteger(crates)||crates<1)return 'Ingrese jabas positivas.';
 if(!reading||!reading.online||!reading.stable)return 'Seleccione una balanza con lectura estable.';
 if(!Number.isFinite(reading.weightKg)||reading.weightKg<=crates*tare)return 'El peso bruto debe superar la tara.';
 const density=Number(bird.slice(1));
 return {row:input.row,product,bird,crate,crates,tarePerCrate:tare,gross:reading.weightKg,net:reading.weightKg-crates*tare,units:bird&&Number.isSafeInteger(density)&&density>0?density*crates:null,
  scaleId:reading.scaleId,capturedAt:input.at,source:reading.source};
}
export type SummaryRow={product:string;bird:string;weighings:number;crates:number;units:number|null;gross:number;net:number};
/** Cantidades efectivamente pesadas, por producto y ave. Las aves quedan sin total si alguna pesada no las informa. */
export function summarize(weighings:readonly DraftWeighing[]):SummaryRow[]{
 const out=new Map<string,SummaryRow>();
 for(const w of weighings){
  const key=w.product+'\u0000'+w.bird,row=out.get(key)??{product:w.product,bird:w.bird,weighings:0,crates:0,units:0,gross:0,net:0};
  out.set(key,{...row,weighings:row.weighings+1,crates:row.crates+w.crates,units:row.units===null||w.units===null?null:row.units+w.units,gross:row.gross+w.gross,net:row.net+w.net});
 }
 return [...out.values()].sort((a,b)=>collate(a.product,b.product)||collate(a.bird,b.bird));
}
