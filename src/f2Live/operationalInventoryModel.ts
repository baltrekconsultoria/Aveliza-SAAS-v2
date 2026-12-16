/** Contrato de f2_inventory_post / f2_inventory_balance. La autoridad es el servidor. */
export type InventoryOperation='COUNT'|'RECEIVE'|'MOVE';
export const zoneLabels={TEMPORAL:'Temporal',STOCK:'Stock',MOVIL:'Almacén móvil'} as const;
export type InventoryZone=keyof typeof zoneLabels;
export type InventoryForm={location:string;zone:InventoryZone;lot:string;supplier:string;product:string;kg:string;birds:string;crates:string;toLocation:string;toZone:InventoryZone};
export const emptyForm:InventoryForm={location:'',zone:'STOCK',lot:'',supplier:'',product:'',kg:'',birds:'',crates:'',toLocation:'',toZone:'MOVIL'};
export type BalanceLine={location:string;zone:InventoryZone;lot:string;product:string;kg:number;birds:number;crates:number;anchored:boolean};

/** null cuando falta un dato. Un campo vacío no se toma como cero: hay que escribirlo. */
export function inventoryLine(operation:InventoryOperation,form:InventoryForm){
 const text=(value:string)=>value.trim();
 const amount=(value:string)=>/^\d+(\.\d{1,3})?$/.test(text(value))?Number(text(value)):null;
 const kg=amount(form.kg),birds=amount(form.birds),crates=amount(form.crates);
 if(![form.location,form.lot,form.supplier,form.product].every(text)||kg===null||birds===null||crates===null||!Number.isInteger(birds)||!Number.isInteger(crates))return null;
 if(operation!=='COUNT'&&kg+birds+crates===0)return null;
 const line={location:text(form.location),zone:form.zone,lot:text(form.lot),supplier:text(form.supplier),product:text(form.product),kg,birds,crates};
 if(operation!=='MOVE')return line;
 if(!text(form.toLocation)||(text(form.toLocation)===line.location&&form.toZone===line.zone))return null;
 return {...line,toLocation:text(form.toLocation),toZone:form.toZone};
}

/** La misma clave mientras no cambien los datos: reintentar no duplica el movimiento. */
export function requestKey(previous:{key:string;payload:string}|null,payload:string,create:()=>string){
 return previous?.payload===payload?previous:{key:create(),payload};
}

export function inventoryError(message:string|undefined){
 if(message?.includes('INVENTORY_DISABLED'))return 'El inventario operativo está desactivado: no se registró nada.';
 if(message?.includes('INVENTORY_DENIED'))return 'Su perfil no tiene la función operativa necesaria.';
 if(message?.includes('INVENTORY_INSUFFICIENT'))return 'No hay saldo registrado suficiente en el origen: no se registró nada.';
 if(message?.includes('INVENTORY_INVALID'))return 'El servidor rechazó los datos: no se registró nada.';
 if(message?.includes('INVENTORY_REQUEST_REUSED'))return 'Esta operación ya se usó con otros datos. Consulte el saldo antes de repetir.';
 return 'No se confirmó el registro. Reintente sin cambiar los datos o consulte el saldo.';
}

export function balanceLines(value:unknown):BalanceLine[]|null{
 const lines=(value as {lines?:unknown})?.lines;
 if(!Array.isArray(lines))return null;
 return lines.every((x:BalanceLine)=>x&&typeof x.location==='string'&&typeof x.lot==='string'&&typeof x.product==='string'&&x.zone in zoneLabels
  &&[x.kg,x.birds,x.crates].every(n=>typeof n==='number'&&Number.isFinite(n))&&typeof x.anchored==='boolean')?lines as BalanceLine[]:null;
}
