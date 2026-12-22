import type {DriverRepartoT2QaOperation} from '../driverRepartoT2QaModel';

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
 /** El protocolo 1 no puede expresarla: se retiene en el dispositivo, con sus fotografías, hasta acordar el esquema. */
 awaitsContract?:true;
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
 close():void;
}
