import type {VehicleInfo} from './dispatchDocs';

/**
 * AVZ-DES-02B · identidad T2 del camión y del chofer, solo lectura.
 * Solo se muestra lo acreditado por los maestros T2 (identificador `t2:<uuid>` del vehículo, chofer T2 elegido).
 * La ruta de abastecimiento T1 no acredita ni placa ni chofer de reparto: nunca se usa como respaldo.
 */
export type T2Driver={id:string;name:string};
/** Selección del chofer por camión (estado de pantalla; el contrato del servidor lo guardará cuando exista). */
export type DriverGate={drivers:readonly T2Driver[];selected:Readonly<Record<string,string>>;onSelect:(trailer:string,driverId:string)=>void};
export type T2VehicleMaster={id:string;plate:string};

export const isT2VehicleId=(id?:string|null)=>typeof id==='string'&&id.startsWith('t2:');

/** Vehículo y chofer acreditados de un camión; lo que no esté acreditado queda en null (dato pendiente). */
export function t2Identity(trailer:string,truckVehicles:Readonly<Record<string,string>>,vehicles:readonly T2VehicleMaster[],gate?:Pick<DriverGate,'drivers'|'selected'>):VehicleInfo{
 const id=truckVehicles[trailer],vehicle=isT2VehicleId(id)?vehicles.find(v=>v.id===id):undefined;
 const driver=gate?.drivers.find(d=>d.id===gate.selected[trailer]);
 return {vehicleId:vehicle?.id??null,plate:vehicle?.plate??null,driver:driver?.name??null};
}

/**
 * Adaptador de lectura de choferes T2. El contrato de Codex todavía no expone una lectura de `f2_drivers`:
 * hasta entonces la lista es vacía y la pantalla indica que el dato está pendiente. No se inventan choferes.
 */
export function useT2Drivers():readonly T2Driver[]{return NO_T2_DRIVERS;}
const NO_T2_DRIVERS:readonly T2Driver[]=[];

/** Identificador de ticket entregado por el servidor (sede · módulo · correlativo). El frontend no lo genera. */
export type TicketIdentifier={site:string;module:string;correlative:string};
