export type DayLevel='superior'|'supervisor';
export type DayMember={actor:string;name:string|null;level:'operador'|'supervisor'|'superior';orders:number;routes:number};
export type DayRoute={id:string;code:string|null;plate:string|null};
export type DayAssignmentsView={level:DayLevel;canListDay:boolean;team:DayMember[];orders:string[];routes:DayRoute[]};

export const levelLabels={operador:'Pesador',supervisor:'Supervisor Logístico',superior:'Superior'} as const;
const obj=(x:unknown):x is Record<string,unknown>=>typeof x==='object'&&x!==null&&!Array.isArray(x);
const count=(x:unknown)=>typeof x==='number'&&Number.isInteger(x)&&x>=0;
const text=(x:unknown)=>x===null||typeof x==='string';

export function parseDayAssignments(x:unknown):DayAssignmentsView|null{
 if(!obj(x)||(x.level!=='superior'&&x.level!=='supervisor')||typeof x.canListDay!=='boolean'||!Array.isArray(x.team)||!Array.isArray(x.orders)||!Array.isArray(x.routes))return null;
 if(!x.team.every(m=>obj(m)&&typeof m.actor==='string'&&text(m.name)&&Object.hasOwn(levelLabels,String(m.level))&&count(m.orders)&&count(m.routes)))return null;
 if(!x.orders.every(o=>typeof o==='string'&&/^[1-9][0-9]{0,9}$/.test(o)))return null;
 if(!x.routes.every(r=>obj(r)&&typeof r.id==='string'&&text(r.code)&&text(r.plate)))return null;
 return x as DayAssignmentsView;
}

/** La función del servidor no instalada no es un error de la persona usuaria. */
export const notInstalled=(error:{code?:string;message?:string})=>error.code==='PGRST202'||error.code==='42883';

export function assignmentError(message:string|undefined):string{
 if(message?.includes('ASSIGN_NOT_HELD'))return 'Solo puede entregar pedidos y rutas que usted tiene asignados.';
 if(message?.includes('ASSIGN_DENIED'))return 'Su función en esta jornada no permite esta entrega.';
 if(message?.includes('ASSIGN_INVALID'))return 'Seleccione al menos un pedido o una ruta.';
 return 'No se pudo completar la operación. Vuelva a consultar antes de repetirla.';
}

/** Números de pedido de una fecha según SharePoint; null si la respuesta no es la esperada. */
export function parseDayOrders(x:unknown,day:string):{ids:string[];partial:boolean}|null{
 if(!obj(x)||x.source!=='sharepoint_date_candidates'||x.delivery_date!==day||!Array.isArray(x.candidates))return null;
 const ids=x.candidates.map(c=>obj(c)?c.header_id:null);
 if(!ids.every((id):id is string=>typeof id==='string'&&/^[1-9][0-9]{0,9}$/.test(id)))return null;
 return {ids,partial:x.coverage==='partial'};
}

/** Pedidos entregables: los que la persona tiene y, para quien lee el listado, los de ese día consultados o cargados. */
export function assignableOrders(view:DayAssignmentsView,loaded:{id:string;delivery_date?:string|null}[],day:string,listed:string[]=[]):string[]{
 const extra=view.canListDay?loaded.filter(o=>o.delivery_date===day&&/^[1-9][0-9]{0,9}$/.test(o.id)).map(o=>o.id):[];
 return [...new Set([...view.orders,...extra,...(view.canListDay?listed:[])])];
}
