// Pure form-to-command mapping. SQL remains the authority for permission, identity, versions and balances.
export const operations=['ARRIVAL','RECEIVE','MOVE','RESERVE','UNDO','AUTHORIZE','DEPART','RETURN_REQUEST','RETURN_ACCEPT'] as const;
export type Operation=typeof operations[number];
export const labels:Record<Operation,string>={ARRIVAL:'Llegada',RECEIVE:'Recepción',MOVE:'Movimiento',RESERVE:'Reserva',UNDO:'Anulación',AUTHORIZE:'Autorización',DEPART:'Despacho',RETURN_REQUEST:'Solicitar devolución',RETURN_ACCEPT:'Aceptar devolución'};
type Row=Record<string,unknown>;
export type Snapshot={buckets:Row[];demands:Row[];arrivals:Row[];reservations:Row[];returns:Row[];audit:Row[]};
export type Values=Record<string,string>;
export type Field={key:string;label:string;options?:{value:string;label:string}[];kind?:'text'|'number'};
const str=(r:Row,k:string)=>String(r[k]??'');
const num=(r:Row,k:string)=>{const n=r[k];if(typeof n!=='number'||!Number.isSafeInteger(n)||n<0)throw Error('Cantidad o versión de servidor inválida.');return n;};
const find=(rows:Row[],id:string,key='id')=>{const r=rows.find(x=>str(x,key)===id);if(!r)throw Error('Seleccione un registro vigente.');return r;};
const text=(v:string|undefined,max:number)=>{const s=v?.trim();if(!s||s.length>max)throw Error('Complete los campos obligatorios.');return s;};
const qty=(v:string)=>{if(!/^\d+$/.test(v??''))throw Error('Ingrese una cantidad entera positiva.');const n=Number(v);if(!Number.isSafeInteger(n)||n<1||n>100000)throw Error('Cantidad fuera del rango permitido.');return n;};
const select=(key:string,label:string,rows:Row[],display:(r:Row)=>string,id='id'):Field=>({key,label,options:rows.map(r=>({value:str(r,id),label:display(r)}))});
const bucketLabel=(b:Row)=>[str(b,'location_id'),str(b,'lot_ref'),str(b,'product_ref'),str(b,'unit')].join(' · ');
const demandLabel=(d:Row)=>[str(d,'external_order_id'),str(d,'external_line_id'),str(d,'product_ref'),str(d,'unit')].join(' · ');
const short=(r:Row)=>str(r,'id').slice(0,8)+' · '+str(r,'status');
const same=(a:Row,b:Row,lot=false)=>str(a,'product_ref')===str(b,'product_ref')&&str(a,'unit')===str(b,'unit')&&(!lot||str(a,'lot_ref')===str(b,'lot_ref'));
export function fields(op:Operation,s:Snapshot,v:Values):Field[]{
 const bucket=s.buckets.find(b=>str(b,'id')===v.bucket),arrival=s.arrivals.find(a=>str(a,'arrival_ref')===v.arrival),source=s.buckets.find(b=>str(b,'id')===v.source);
 const q:Field={key:'quantity',label:'Cantidad (unidad del registro)',kind:'number'},reason:Field={key:'reason',label:'Motivo'};
 const buckets=(key:string,label:string,rows=s.buckets)=>select(key,label,rows,bucketLabel);
 const demands=(rows=s.demands)=>select('demand','Pedido / línea',rows,demandLabel);
 const reservations=(status:string)=>select('reservation','Reserva',s.reservations.filter(r=>r.status===status),short);
 switch(op){
 case 'ARRIVAL':return [buckets('bucket','Ubicación / lote',s.buckets.filter(b=>b.zone==='TEMPORAL')),{key:'reference',label:'Referencia de llegada'}];
 case 'RECEIVE':return [select('arrival','Llegada registrada',s.arrivals,a=>str(a,'arrival_ref')+' · '+str(a,'lot_ref'),'arrival_ref'),{key:'reference',label:'Referencia de recepción'},q];
 case 'MOVE':return [buckets('source','Origen'),buckets('destination','Destino',s.buckets.filter(b=>source&&b.id!==source.id&&same(source,b,true))),q];
 case 'RESERVE':return [buckets('bucket','Stock disponible',s.buckets.filter(b=>b.zone==='STOCK')),demands(s.demands.filter(d=>bucket&&same(bucket,d))),q];
 case 'UNDO':return [reservations('RESERVED'),reason];
 case 'AUTHORIZE':return [reservations('RESERVED')];
 case 'DEPART':return [reservations('AUTHORIZED')];
 case 'RETURN_REQUEST':return [reservations('DEPARTED'),buckets('source','Lote despachado',s.buckets.filter(b=>b.zone==='STOCK')),demands(s.demands.filter(d=>source&&same(source,d))),buckets('destination','Destino temporal',s.buckets.filter(b=>source&&b.zone==='TEMPORAL'&&same(source,b,true))),q,reason];
 case 'RETURN_ACCEPT':return [select('return','Devolución solicitada',s.returns.filter(r=>r.status==='REQUESTED'),r=>short(r)+' · '+str(r,'quantity'))];
 }
}
export function buildCommand(op:Operation,s:Snapshot,v:Values,newId:()=>string):Record<string,unknown>{
 const b=(id:string)=>find(s.buckets,id),d=(id:string)=>find(s.demands,id),r=()=>find(s.reservations,v.reservation);
 const version=(x:Row)=>num(x,'version'),id=(x:Row)=>str(x,'id'),quantity=()=>qty(v.quantity);
 // Reject stale or invalid choices before any network call; server enforces full identity and concurrent changes.
 for(const f of fields(op,s,v)){if(f.options&&!f.options.some(o=>o.value===v[f.key]))throw Error('Seleccione '+f.label+'.');}
 switch(op){
 case 'ARRIVAL':{const x=b(v.bucket);return {arrival_ref:text(v.reference,240),bucket_id:id(x),lot_ref:str(x,'lot_ref')};}
 case 'RECEIVE':{const a=find(s.arrivals,v.arrival,'arrival_ref'),x=b(str(a,'bucket_id'));return {arrival_ref:v.arrival,business_key:text(v.reference,240),bucket_id:id(x),quantity:quantity(),expected_version:version(x)};}
 case 'MOVE':{const x=b(v.source),y=b(v.destination),q=quantity();if(q>num(x,'physical_qty')-num(x,'reserved_qty'))throw Error('Cantidad supera saldo libre.');return {from_bucket_id:id(x),to_bucket_id:id(y),quantity:q,expected_from_version:version(x),expected_to_version:version(y)};}
 case 'RESERVE':{const x=b(v.bucket),y=d(v.demand),q=quantity();if(q>num(x,'physical_qty')-num(x,'reserved_qty')||q>num(y,'pending_qty'))throw Error('Cantidad supera disponibilidad o demanda.');return {reservation_id:newId(),lines:[{demand_id:id(y),bucket_id:id(x),quantity:q,expected_demand_version:version(y),expected_bucket_version:version(x)}]};}
 case 'UNDO':return {reservation_id:id(r()),expected_version:version(r()),reason:text(v.reason,500)};
 case 'AUTHORIZE':case 'DEPART':return {reservation_id:id(r()),expected_version:version(r())};
 case 'RETURN_REQUEST':return {return_id:newId(),reservation_id:id(r()),demand_id:id(d(v.demand)),source_bucket_id:id(b(v.source)),destination_bucket_id:id(b(v.destination)),quantity:quantity(),reason:text(v.reason,500)};
 case 'RETURN_ACCEPT':{const x=find(s.returns,v.return);return {return_id:id(x),expected_destination_version:version(b(str(x,'destination_bucket_id')))};}
 }
}
export function parseSnapshot(raw:unknown):Snapshot|null{
 if(!raw||typeof raw!=='object')return null;
 const o=raw as Record<string,unknown>;
 for(const k of ['buckets','demands','arrivals','reservations','returns','audit'])if(!Array.isArray(o[k])||!(o[k] as unknown[]).every(x=>!!x&&typeof x==='object'&&!Array.isArray(x)))return null;
 return o as Snapshot;
}
