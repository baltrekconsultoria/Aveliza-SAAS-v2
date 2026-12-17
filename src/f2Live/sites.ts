/** Sedes operativas y sus destinos de rutas T1. Las zonas de entrega comercial no son sedes.
 *  Para incorporar una sede se agrega aquí con el identificador de su destino T1. */
/** `commercialZones`: valores del campo zona del pedido comercial (TBR_CLIENTES) que pertenecen a la sede; no son destinos T1.
 *  Configuración de referencia en la base: public.site_commercial_zones (confirmada por Roberto el 17/12). */
export type Site={id:string;name:string;destinationIds:readonly string[];commercialZones:readonly string[]};
export const sites:readonly Site[]=[
 {id:'bambues',name:'Bambúes',destinationIds:['9f014d6e-6291-42af-881d-5c583944a275'],commercialZones:['ATE','BAMBUES','BRASA','SJL']},
 {id:'ica',name:'Ica',destinationIds:['65099a37-ad55-464e-a7f8-9d18ba1a1187'],commercialZones:[]},
 {id:'trapiche',name:'Trapiche',destinationIds:['4c51e740-09b9-44eb-949b-62c49dac861c'],commercialZones:[]},
];
/** Primera sede en operación. Aún no existe sede por usuario, así que la pantalla no permite cambiarla. */
export const operationalSite=sites[0];
export const belongsToSite=(site:Site,destinationId:string)=>site.destinationIds.includes(destinationId.toLowerCase());

/** Pedidos de la sede por zona comercial. Zona vacía = sin asignar (no se infiere). Si la lectura no informa zona (undefined) no se puede clasificar y se conserva. */
export function ordersOfSite<T extends {zone?:string|null|undefined}>(site:Site,orders:readonly T[]):{orders:T[];unassigned:number;other:number}{
 const zones=new Set(site.commercialZones),mine:T[]=[];let unassigned=0,other=0;
 for(const o of orders){if(o.zone===undefined){mine.push(o);continue;}const z=o.zone?.trim().toUpperCase()??'';if(!z)unassigned++;else if(zones.has(z))mine.push(o);else other++;}
 return {orders:mine,unassigned,other};
}
