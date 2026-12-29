/**
 * PES-F2 B5: maestro permanente de jabas. Cuando el servidor lo tiene instalado, es la única fuente de taras
 * para pesar; si no, se usa el catálogo confirmado de la aplicación y no se edita.
 * Sin dependencias de servidor: el tablero y la balanza lo usan tal cual.
 */
import {warehouseT2QaCrateTypes,WAREHOUSE_T2_QA_NO_CRATE_CODE} from '../features/warehouseT2/warehouseT2QaCrateTypes';

export type CrateType={code:string;name:string;tareKg:number|null;active:boolean;updatedAt?:string;id?:string};
export type CrateCatalog={source:'server'|'local';canEdit:boolean;types:CrateType[];error?:string};
/** Códigos conocidos sin tara confirmada: se muestran como pendientes; no se inventa su valor. */
export const PENDING_CRATE_CODES=['JR','CI'] as const;
export const localCatalog:CrateCatalog={source:'local',canEdit:false,types:[
 ...warehouseT2QaCrateTypes.map(t=>({code:t.code,name:t.description??'',tareKg:t.tareKg,active:!t.historic})),
 ...PENDING_CRATE_CODES.map(code=>({code,name:'Pendiente de confirmar',tareKg:null,active:false})),
]};
/** Tara para una pesada nueva. Con el maestro del servidor, una jaba desactivada ya no se admite. */
export function tareOf(catalog:CrateCatalog,code:string):number|undefined{
 const type=catalog.types.find(t=>t.code===code);
 if(!type||type.tareKg===null||catalog.source==='server'&&!type.active)return undefined;
 return type.tareKg;
}
export const offeredCrates=(catalog:CrateCatalog)=>catalog.types.filter(t=>t.active&&t.tareKg!==null&&t.code!==WAREHOUSE_T2_QA_NO_CRATE_CODE);
export function parseCatalog(raw:unknown):CrateCatalog|null{
 const x=raw as {canEdit?:unknown;types?:unknown}|null;
 if(!x||typeof x.canEdit!=='boolean'||!Array.isArray(x.types)||x.types.length>500)return null;
 const types:CrateType[]=[];
 for(const item of x.types){
  const t=item as Partial<CrateType>|null;
  if(!t||typeof t.code!=='string'||!/^[A-Z0-9]{1,6}$/.test(t.code)||types.some(o=>o.code===t.code)||typeof t.name!=='string'||typeof t.active!=='boolean'||
     !(t.tareKg===null||typeof t.tareKg==='number'&&Number.isFinite(t.tareKg)&&t.tareKg>=0))return null;
  types.push({code:t.code,name:t.name,tareKg:t.tareKg,active:t.active,...(t.updatedAt?{updatedAt:t.updatedAt}:{}),...(t.id?{id:t.id}:{})});
 }
 return {source:'server',canEdit:x.canEdit,types};
}
