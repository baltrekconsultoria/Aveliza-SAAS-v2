import {emptyRouteState,type MobileStore,type RouteState,type StoredOperation,type StoredPhoto} from './types';

/** Una base por usuario: los datos de un usuario nunca comparten almacén con los de otro. */
export const dbNameFor=(ownerId:string)=>'aveliza-f2-delivery::'+encodeURIComponent(ownerId);

// IndexedDB nativo (sin dependencias de terceros) envuelto en promesas mínimas.
const wrap=<T,>(req:IDBRequest<T>):Promise<T>=>new Promise((resolve,reject)=>{req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});
const finished=(tx:IDBTransaction):Promise<void>=>new Promise((resolve,reject)=>{tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error??new Error('Transacción cancelada.'));});

function openDatabase(name:string):Promise<IDBDatabase>{
 return new Promise((resolve,reject)=>{
  // Versión 2: añade el estado de la ruta sin tocar lo ya guardado.
  const req=indexedDB.open(name,2);
  req.onupgradeneeded=()=>{const d=req.result;
   if(!d.objectStoreNames.contains('operations'))d.createObjectStore('operations',{keyPath:'id'}).createIndex('bySeq','seq');
   if(!d.objectStoreNames.contains('photos'))d.createObjectStore('photos',{keyPath:'id'}).createIndex('byOperation','operationId');
   if(!d.objectStoreNames.contains('route'))d.createObjectStore('route');};
  req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
 });
}

export async function openIdbStore(ownerId:string):Promise<MobileStore>{
 const db=await openDatabase(dbNameFor(ownerId));
 const mine=(o:StoredOperation|undefined)=>o&&o.ownerId===ownerId?o:null;
 const all=async()=>(await wrap(db.transaction('operations').objectStore('operations').index('bySeq').getAll()) as StoredOperation[]).filter(o=>o.ownerId===ownerId);
 return {
  ownerId,
  async add(op,photos,linked=[]){
   if([op,...linked].some(o=>o.ownerId!==ownerId))throw new Error('La operación pertenece a otro usuario.');
   const tx=db.transaction(['operations','photos'],'readwrite'),done=finished(tx),ops=tx.objectStore('operations');
   if(await wrap(ops.get(op.id))){tx.abort();await done.catch(()=>undefined);return false;}
   ops.add(op);linked.forEach(o=>ops.add(o));photos.forEach(p=>tx.objectStore('photos').add(p));await done;return true;
  },
  list:all,
  async get(id){return mine(await wrap(db.transaction('operations').objectStore('operations').get(id)) as StoredOperation|undefined);},
  async update(id,patch){
   const tx=db.transaction('operations','readwrite'),done=finished(tx),store=tx.objectStore('operations'),cur=mine(await wrap(store.get(id)) as StoredOperation|undefined);
   if(!cur){await done;return null;}
   const next={...cur,...patch};store.put(next);await done;return next;
  },
  async photos(operationId){return await wrap(db.transaction('photos').objectStore('photos').index('byOperation').getAll(operationId)) as StoredPhoto[];},
  async deletePhotos(operationId){
   const tx=db.transaction('photos','readwrite'),done=finished(tx),keys=await wrap(tx.objectStore('photos').index('byOperation').getAllKeys(operationId));
   keys.forEach(k=>tx.objectStore('photos').delete(k));await done;
  },
  async nextSeq(){return (await all()).reduce((n,o)=>Math.max(n,o.seq),0)+1;},
  async route(){return await wrap(db.transaction('route').objectStore('route').get('state')) as RouteState|undefined??emptyRouteState();},
  async saveRoute(change){
   const tx=db.transaction('route','readwrite'),done=finished(tx),store=tx.objectStore('route');
   const next=change(await wrap(store.get('state')) as RouteState|undefined??emptyRouteState());store.put(next,'state');await done;return next;
  },
  close(){db.close();},
 };
}

/** Memoria con respaldo compartido: abrir de nuevo el mismo dueño recupera lo guardado (simula cerrar y reabrir). */
export type MemoryBacking=Map<string,{operations:Map<string,StoredOperation>;photos:Map<string,StoredPhoto>;route?:RouteState}>;
export function openMemoryStore(ownerId:string,backing:MemoryBacking):MobileStore{
 const name=dbNameFor(ownerId);if(!backing.has(name))backing.set(name,{operations:new Map(),photos:new Map()});
 const data=backing.get(name)!,clone=<T,>(v:T):T=>structuredClone(v);
 return {
  ownerId,
  async add(op,photos,linked=[]){if([op,...linked].some(o=>o.ownerId!==ownerId))throw new Error('La operación pertenece a otro usuario.');if(data.operations.has(op.id))return false;for(const o of [op,...linked])data.operations.set(o.id,clone(o));photos.forEach(p=>data.photos.set(p.id,clone(p)));return true;},
  async list(){return [...data.operations.values()].sort((a,b)=>a.seq-b.seq).map(clone);},
  async get(id){const o=data.operations.get(id);return o?clone(o):null;},
  async update(id,patch){const o=data.operations.get(id);if(!o)return null;const next={...o,...patch};data.operations.set(id,clone(next));return clone(next);},
  async photos(operationId){return [...data.photos.values()].filter(p=>p.operationId===operationId).map(clone);},
  async deletePhotos(operationId){for(const [k,p] of data.photos)if(p.operationId===operationId)data.photos.delete(k);},
  async nextSeq(){return [...data.operations.values()].reduce((n,o)=>Math.max(n,o.seq),0)+1;},
  async route(){return clone(data.route??emptyRouteState());},
  async saveRoute(change){data.route=clone(change(clone(data.route??emptyRouteState())));return clone(data.route);},
  close(){},
 };
}
