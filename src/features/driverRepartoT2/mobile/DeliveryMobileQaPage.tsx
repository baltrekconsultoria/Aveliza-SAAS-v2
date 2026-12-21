import {useMemo,useState} from 'react';
import {DeliveryMobileApp,type Owner} from './DeliveryMobileApp';
import {SimulatedDeliveryReceiver} from './receiver';
import {openIdbStore} from './store';

/** Página QA: dos usuarios ficticios, IndexedDB real del navegador y un receptor simulado en memoria. Sin backend ni credenciales. */
const owners:Owner[]=[{id:'qa-driver-t2-001',name:'Chofer QA T2'},{id:'qa-driver-t2-002',name:'Chofer QA B'}];
export function DeliveryMobileQaPage(){
 const [ownerId,setOwnerId]=useState(owners[0].id),[airplane,setAirplane]=useState(false),receiver=useMemo(()=>new SimulatedDeliveryReceiver(),[]);
 receiver.mode=airplane?'offline':'online';
 const owner=owners.find(o=>o.id===ownerId)!;
 return <div className="space-y-2">
  <p className="rounded border border-amber-400 bg-amber-50 p-2 text-sm">Demostración de reparto móvil · usuarios y ruta ficticios · el receptor es una simulación en memoria; lo registrado se conserva en este navegador (IndexedDB), no en ningún servidor.</p>
  <div className="flex flex-wrap items-center gap-3 text-sm"><label>Usuario QA <select aria-label="Usuario QA" value={ownerId} onChange={e=>setOwnerId(e.target.value)}>{owners.map(o=><option key={o.id} value={o.id}>{o.name}</option>)}</select></label>
   <label><input type="checkbox" checked={airplane} onChange={e=>setAirplane(e.target.checked)}/> Simular sin conexión</label></div>
  <DeliveryMobileApp owner={owner} openStore={openIdbStore} transport={receiver.transportFor(owner.id)} online={airplane?false:undefined}/>
 </div>;
}
