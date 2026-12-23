/** FUN-06: pedido adicional creado desde Pesadas. El servidor crea el pedido, acredita y reserva cada pesada;
 * aquí solo se arma la solicitud y se presenta lo que el servidor ya guardó. */
export type AdditionalCustomer={id:string;name:string};
export type AdditionalTruck={id:string;label:string};
export type AdditionalOrder={id:string;trailer:string;customerId:string;customerName:string;lines:{lineId:string;product:string;bird:string|null}[]};
export type AdditionalOrders={orders:AdditionalOrder[];availableProducts:string[]};
export type WeighingInput={trailer:string;orderId?:string;customerId?:string;product:string;bird:string;crate:string;crates:number;tarePerCrate:number;gross:number;scaleId:string;capturedAt:string};

const obj=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x);
const text=(x:unknown):x is string=>typeof x==='string'&&!!x.trim();
export function parseAdditionalOrders(value:unknown,day:string):AdditionalOrders|null{
 if(!obj(value)||value.day!==day||!Array.isArray(value.orders)||!Array.isArray(value.availableProducts)||!value.availableProducts.every(text))return null;
 const orders:AdditionalOrder[]=[];
 for(const o of value.orders){
  if(!obj(o)||!text(o.id)||!o.id.startsWith('ADC-')||!text(o.trailer)||!text(o.customerId)||!text(o.customerName)||!Array.isArray(o.lines))return null;
  if(!o.lines.every(l=>obj(l)&&text(l.lineId)&&text(l.product)))return null;
  orders.push({id:o.id,trailer:o.trailer,customerId:o.customerId,customerName:o.customerName,lines:o.lines.map(l=>({lineId:l.lineId as string,product:l.product as string,bird:text(l.bird)?l.bird:null}))});
 }
 return {orders,availableProducts:[...new Set(value.availableProducts as string[])].sort((a,b)=>a.localeCompare(b,'es'))};
}
/** La respuesta de `f2-customer-search`; cualquier otra forma se descarta. */
export function parseCustomers(value:unknown,day:string):{customers:AdditionalCustomer[];hasMore:boolean}|null{
 if(!obj(value)||value.source!=='sharepoint_customer_master'||value.day!==day||!Array.isArray(value.customers)||typeof value.hasMore!=='boolean')return null;
 if(!value.customers.every(c=>obj(c)&&text(c.id)&&/^[1-9]\d{0,9}$/.test(c.id)&&text(c.name)))return null;
 return {customers:value.customers as AdditionalCustomer[],hasMore:value.hasMore};
}
/** Camiones confirmados que siguen abiertos: sin carga cerrada ni salida autorizada. */
/** Cada pesada de un pedido adicional guarda su propia línea: el tablero las muestra juntas, una columna por pedido y producto.
    Es solo de presentación; las capturas guardadas no cambian. */
export function mergeAdditional<P extends {id:string;orderId?:string;trailer:string;product:string;crates:number;male:number|null;female:number|null},C extends {assignmentId:string}>(plans:readonly P[],captures:readonly C[],isAdditional:(orderId:string)=>boolean):{plans:P[];captures:C[]}{
 const heads=new Map<string,P>(),moved=new Map<string,string>(),merged:P[]=[],sum=(a:number|null,b:number|null)=>a===null&&b===null?null:(a??0)+(b??0);
 for(const plan of plans){
  if(!plan.orderId||!isAdditional(plan.orderId)){merged.push(plan);continue;}
  const key=plan.orderId+'|'+plan.trailer+'|'+plan.product,head=heads.get(key);
  if(!head){const first={...plan};heads.set(key,first);merged.push(first);continue;}
  head.crates+=plan.crates;head.male=sum(head.male,plan.male);head.female=sum(head.female,plan.female);moved.set(plan.id,head.id);
 }
 return {plans:merged,captures:captures.map(c=>moved.has(c.assignmentId)?{...c,assignmentId:moved.get(c.assignmentId)!}:c)};
}
export function openTrucks(confirmed:readonly string[],closed:ReadonlySet<string>,departed:ReadonlySet<string>):string[]{
 return [...new Set(confirmed)].filter(t=>!closed.has(t)&&!departed.has(t));
}
export function weighingInput(input:{trailer:string;orderId:string;customerId:string;product:string;bird:string;crate:string;crates:string;tarePerCrate:number|undefined;
 reading:{scaleId:string;weightKg:number;online:boolean;stable:boolean;source:'simulator'|'hardware'}|undefined;at:string}):WeighingInput|string{
 const {trailer,orderId,customerId,product,bird,crate,tarePerCrate:tare,reading}=input,crates=/^\d{1,3}$/.test(input.crates)?Number(input.crates):0;
 if(!trailer)return 'Seleccione un camión confirmado y abierto.';
 if(!orderId&&!customerId)return 'Busque y seleccione el cliente.';
 if(!product)return 'Seleccione el producto.';
 if(!crate||crate==='SE'||tare===undefined)return 'Seleccione el envase con tara de catálogo.';
 if(crates<1)return 'Ingrese jabas positivas.';
 if(!reading||reading.source!=='simulator'||!reading.online||!reading.stable)return 'Seleccione una balanza con lectura simulada estable.';
 if(!Number.isFinite(reading.weightKg)||reading.weightKg<=crates*tare)return 'El peso bruto debe superar la tara.';
 return {trailer,...(orderId?{orderId}:{customerId}),product,bird,crate,crates,tarePerCrate:tare,gross:reading.weightKg,scaleId:reading.scaleId,capturedAt:input.at};
}
export type SavedWeighing={id:string;product:string;crate:string;crates:number;gross:number;net:number;scaleId:string;annulled:boolean};
export type SummaryRow={product:string;weighings:number;crates:number;gross:number;net:number};
/** Cantidades efectivamente pesadas y vigentes, por producto. */
export function summarize(weighings:readonly SavedWeighing[]):SummaryRow[]{
 const out=new Map<string,SummaryRow>();
 for(const w of weighings){
  if(w.annulled)continue;
  const row=out.get(w.product)??{product:w.product,weighings:0,crates:0,gross:0,net:0};
  out.set(w.product,{product:w.product,weighings:row.weighings+1,crates:row.crates+w.crates,gross:row.gross+w.gross,net:row.net+w.net});
 }
 return [...out.values()].sort((a,b)=>a.product.localeCompare(b.product,'es'));
}
