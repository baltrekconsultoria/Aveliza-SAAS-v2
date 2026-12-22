import type {DriverRepartoT2QaOperation,DriverRepartoT2QaQuantity} from '../driverRepartoT2QaModel';

/**
 * AVZ-RUT-01 · registro móvil de reparto con persistencia offline (datos ficticios, solo local).
 * Una operación = un evento del reparto (entrega, devolución o recolocación) + sus fotografías + su estado de sincronización.
 * Nada de lo que se guarda aquí contiene credenciales: la identidad la pone el transporte autenticado, no la cola.
 */
export type SyncState='pending'|'syncing'|'synced'|'rejected';
export const syncStateLabels:Record<SyncState,string>={pending:'Pendiente',syncing:'Sincronizando',synced:'Sincronizado',rejected:'Rechazado'};

export interface StoredPhoto{id:string;operationId:string;mime:string;size:number;takenAt:string;bytes:ArrayBuffer}
export interface StoredOperation{
 /** UUID generado en el dispositivo; es la clave de idempotencia ante el servidor. */
 id:string;
 /** Dueño local (usuario de la sesión que registró). Cada usuario tiene su propia base. */
 ownerId:string;
 /** Orden de registro en el dispositivo (creciente por dueño). */
 seq:number;
 /** Hora de la operación tomada del reloj del dispositivo, ISO 8601. No la corrige el servidor. */
 deviceTime:string;
 event:DriverRepartoT2QaOperation;
 /** Devolución generada por un rechazo: el producto nunca bajó del camión, así que no mueve el saldo. */
 returnOrigin?:'RECHAZO';
 /** Registros de una misma atención al cliente: viajan juntos en un solo sobre y cambian de estado juntos. Es el id del primero. */
 attentionId?:string;
 /** Cantidad presentada al cliente: siempre aceptada + rechazada. */
 presented?:DriverRepartoT2QaQuantity|null;
 /** Devolución por rechazo: motivos con su cantidad; suman exactamente lo rechazado. */
 reasons?:readonly RejectionReason[];
 /** Criterio propuesto: explica lo presentado distinto de lo programado. Aún no viaja en el sobre. */
 differenceReason?:string;
 /** Solicitud de corrección de una atención ya sincronizada. No cambia cantidades ni viaja (sin contrato). */
 correction?:{text:string;requestedAt:string};
 /** Procedencia de una recolocación: carga inicial (null) o la devolución indicada. */
 sourceReturnId?:string|null;
 photoIds:readonly string[];
 state:SyncState;
 attempts:number;
 lastAttemptAt:string|null;
 /** Último fallo de red o transitorio; la operación sigue pendiente. */
 lastError:string|null;
 /** Motivo de rechazo del receptor (definitivo hasta que se reintente a propósito). */
 rejection:string|null;
 receiptId:string|null;
 syncedAt:string|null;
}

export interface RejectionReason{text:string;quantity:number}

/** Parada no atendida: resultado propio de la parada. No es una entrega, un rechazo ni una devolución y no mueve cantidades. */
export interface UnattendedStop{stopId:string;reason:string;requestId:string;deviceTime:string;state:'pending'|'synced'|'rejected';receiptId:string|null;error:string|null}
/** Finalización pedida por el chofer. «pending»: solo en el dispositivo; «confirmed»: cierre confirmado por el servidor. */
export interface FinishIntent{requestId:string;requestedAt:string;state:'pending'|'confirmed';problems:readonly string[];confirmedAt:string|null}
export interface RouteState{unattended:UnattendedStop[];finish:FinishIntent|null}
export const emptyRouteState=():RouteState=>({unattended:[],finish:null});

/** Almacén local por usuario. Implementaciones: IndexedDB (dispositivo) y memoria (pruebas). */
export interface MobileStore{
 readonly ownerId:string;
 /** Alta atómica de la operación, sus registros vinculados y las fotografías. Devuelve false si el id ya existía (reenvío del formulario). */
 add(op:StoredOperation,photos:readonly StoredPhoto[],linked?:readonly StoredOperation[]):Promise<boolean>;
 list():Promise<StoredOperation[]>;
 get(id:string):Promise<StoredOperation|null>;
 update(id:string,patch:Partial<Omit<StoredOperation,'id'|'ownerId'|'seq'|'event'|'photoIds'|'deviceTime'>>):Promise<StoredOperation|null>;
 photos(operationId:string):Promise<StoredPhoto[]>;
 deletePhotos(operationId:string):Promise<void>;
 nextSeq():Promise<number>;
 /** Resultado de paradas sin entrega y finalización de la ruta. `saveRoute` es atómico. */
 route():Promise<RouteState>;
 saveRoute(change:(state:RouteState)=>RouteState):Promise<RouteState>;
 close():void;
}
