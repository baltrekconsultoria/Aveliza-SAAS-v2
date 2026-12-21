import {useEffect,useState} from 'react';
import {supabase} from '../lib/supabase';

type Vehicle={id:string;plate:string;capacity_crates:number|null;status:string};
type Driver={id:string;full_name:string;document_number:string|null;license_number:string|null;license_category:string|null;phone:string|null;status:string};
type Site={id:string;name:string;is_active:boolean};
type Availability={site_id:string;available:boolean;vehicle_id?:string;driver_id?:string};
type Assignment={id:string;driver_id:string;vehicle_id:string;site_id:string;started_at:string;ended_at:string|null};
type Data={vehicles:Vehicle[];drivers:Driver[];sites:Site[];vehicleSites:Availability[];driverSites:Availability[];assignments:Assignment[]};
const empty:Data={vehicles:[],drivers:[],sites:[],vehicleSites:[],driverSites:[],assignments:[]};
const button='min-h-10 rounded border border-cyan-800 px-2 text-sm disabled:opacity-50';
const field='min-h-10 rounded border border-zinc-400 px-2';
function CapacityEditor({vehicle,busy,save}:{vehicle:Vehicle;busy:boolean;save:(id:string,plate:string,value:number|null)=>void}){
 const [value,setValue]=useState(vehicle.capacity_crates===null?'':String(vehicle.capacity_crates)),[plate,setPlate]=useState(vehicle.plate);
 return <form className="inline-flex gap-1" onSubmit={e=>{e.preventDefault();const n=value.trim()?Number(value):null;if(!plate.trim()||n!==null&&(!Number.isSafeInteger(n)||n<1))return;save(vehicle.id,plate.trim().toUpperCase(),n)}}>
  <input className={field} aria-label={'Placa '+vehicle.plate} value={plate} required onChange={e=>setPlate(e.target.value)}/>
  <input className={field} aria-label={'Capacidad '+vehicle.plate} inputMode="numeric" value={value} onChange={e=>setValue(e.target.value)}/>
  <button className={button} disabled={busy}>Guardar vehículo</button>
 </form>;
}
function DriverEditor({driver,busy,save}:{driver:Driver;busy:boolean;save:(id:string,value:Partial<Driver>)=>void}){
 const [name,setName]=useState(driver.full_name),[doc,setDoc]=useState(driver.document_number??''),[license,setLicense]=useState(driver.license_number??''),[category,setCategory]=useState(driver.license_category??''),[phone,setPhone]=useState(driver.phone??'');
 return <details><summary>Editar datos</summary><form className="flex flex-wrap gap-1" onSubmit={e=>{e.preventDefault();if(name.trim())save(driver.id,{full_name:name.trim(),document_number:doc.trim()||null,license_number:license.trim()||null,license_category:category.trim()||null,phone:phone.trim()||null})}}>
  <input className={field} aria-label={'Nombre '+driver.full_name} value={name} required onChange={e=>setName(e.target.value)}/>
  <input className={field} aria-label={'Documento '+driver.full_name} value={doc} onChange={e=>setDoc(e.target.value)}/>
  <input className={field} aria-label={'Licencia '+driver.full_name} value={license} onChange={e=>setLicense(e.target.value)}/>
  <input className={field} aria-label={'Categoría '+driver.full_name} value={category} onChange={e=>setCategory(e.target.value)}/>
  <input className={field} aria-label={'Teléfono '+driver.full_name} value={phone} onChange={e=>setPhone(e.target.value)}/>
  <button className={button} disabled={busy}>Guardar datos</button></form></details>;
}
/** Local candidate: backend RLS authorizes every operation independently of this screen. */
export function T2Masters(){
 const [data,setData]=useState<Data>(empty),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
 const [plate,setPlate]=useState(''),[capacity,setCapacity]=useState(''),[name,setName]=useState(''),[document,setDocument]=useState(''),[license,setLicense]=useState(''),[category,setCategory]=useState(''),[phone,setPhone]=useState('');
 const [site,setSite]=useState(''),[driver,setDriver]=useState(''),[vehicle,setVehicle]=useState('');
 const db=supabase as any;
 async function refresh(){
  const all=await Promise.all(['f2_vehicles','f2_drivers','sites','f2_vehicle_sites','f2_driver_sites','f2_driver_vehicle_assignments'].map(t=>db.from(t).select('*')));
  if(all.some(x=>x.error))throw Error('No se pudieron consultar los maestros T2 o sus permisos.');
  setData({vehicles:all[0].data,drivers:all[1].data,sites:all[2].data,vehicleSites:all[3].data,driverSites:all[4].data,assignments:all[5].data});
 }
 useEffect(()=>{let live=true;void refresh().catch(e=>{if(live)setMessage(e.message)});return()=>{live=false}},[]);
 async function action(fn:()=>PromiseLike<{error:any}>){
  if(busy)return;setBusy(true);setMessage('');
  try{const result=await fn();if(result.error){const e=result.error;if(e.code==='40P01'||e.code==='55P03'||String(e.message??'').includes('F2_SITE_RETRY')){setMessage('La operación encontró un cambio concurrente. Actualice los datos y vuelva a intentar.');return;}throw Error(e.message||'Operación rechazada.');}await refresh();setMessage('Cambios guardados.');}
  catch(e){setMessage(e instanceof Error?e.message:'No se pudo guardar.');}finally{setBusy(false)}
 }
 const activeSites=data.sites.filter(s=>s.is_active);
 const eligibleVehicles=data.vehicles.filter(v=>v.status==='active'&&data.vehicleSites.some(a=>a.vehicle_id===v.id&&a.site_id===site&&a.available));
 const eligibleDrivers=data.drivers.filter(d=>d.status==='active'&&data.driverSites.some(a=>a.driver_id===d.id&&a.site_id===site&&a.available));
 const siteName=(id:string)=>data.sites.find(x=>x.id===id)?.name??'Sede no disponible';
 return <section aria-label="Maestros T2" className="space-y-4">
  <header><h2 className="text-lg font-bold">Vehículos y choferes T2</h2><p className="text-sm">Registros independientes. La disponibilidad se define por sede.</p></header>
  {message&&<p role="status">{message}</p>}
  <div className="grid gap-4 lg:grid-cols-2">
   <section className="space-y-2 rounded border p-3"><h3 className="font-bold">Vehículos</h3>
    <form className="flex flex-wrap gap-2" onSubmit={e=>{e.preventDefault();const n=capacity.trim()?Number(capacity):null;if(n!==null&&(!Number.isSafeInteger(n)||n<1)){setMessage('La capacidad debe ser un entero positivo.');return;}void action(()=>db.from('f2_vehicles').insert({plate:plate.trim().toUpperCase(),capacity_crates:n}));}}>
     <input className={field} aria-label="Placa T2" placeholder="Placa" required value={plate} onChange={e=>setPlate(e.target.value)}/>
     <input className={field} aria-label="Capacidad en jabas T2" placeholder="Jabas (opcional)" inputMode="numeric" value={capacity} onChange={e=>setCapacity(e.target.value)}/>
     <button className={button} disabled={busy}>Crear vehículo</button>
    </form>
    <ul>{data.vehicles.map(v=><li className="border-t py-2" key={v.id}><b>{v.plate}</b> · {v.capacity_crates??'capacidad no configurada'} · {v.status}
     <select className={field+' ml-2'} aria-label={'Estado vehículo '+v.plate} value={v.status} disabled={busy} onChange={e=>void action(()=>db.from('f2_vehicles').update({status:e.target.value}).eq('id',v.id))}><option value="active">Activo</option><option value="inactive">Inactivo</option><option value="maintenance">Mantenimiento</option></select>
     <CapacityEditor vehicle={v} busy={busy} save={(id,plate,n)=>void action(()=>db.from('f2_vehicles').update({plate,capacity_crates:n}).eq('id',id))}/><div className="flex flex-wrap gap-1">{activeSites.map(s=>{const available=!!data.vehicleSites.find(a=>a.vehicle_id===v.id&&a.site_id===s.id&&a.available);return <button type="button" className={button} key={s.id} disabled={busy} aria-pressed={available} onClick={()=>void action(()=>data.vehicleSites.some(a=>a.vehicle_id===v.id&&a.site_id===s.id)?db.from('f2_vehicle_sites').update({available:!available}).eq('vehicle_id',v.id).eq('site_id',s.id):db.from('f2_vehicle_sites').insert({vehicle_id:v.id,site_id:s.id,available:true}))}>{s.name}: {available?'disponible':'no disponible'}</button>})}</div>
    </li>)}</ul>
   </section>
   <section className="space-y-2 rounded border p-3"><h3 className="font-bold">Choferes</h3>
    <form className="flex flex-wrap gap-2" onSubmit={e=>{e.preventDefault();void action(()=>db.from('f2_drivers').insert({full_name:name.trim(),document_number:document.trim()||null,license_number:license.trim()||null,license_category:category.trim()||null,phone:phone.trim()||null}));}}>
     <input className={field} aria-label="Nombre del chofer T2" placeholder="Nombre" required value={name} onChange={e=>setName(e.target.value)}/>
     <input className={field} aria-label="Documento del chofer T2" placeholder="Documento" value={document} onChange={e=>setDocument(e.target.value)}/>
     <input className={field} aria-label="Licencia del chofer T2" placeholder="Licencia" value={license} onChange={e=>setLicense(e.target.value)}/>
     <input className={field} aria-label="Categoría de licencia T2" placeholder="Categoría" value={category} onChange={e=>setCategory(e.target.value)}/>
     <input className={field} aria-label="Teléfono del chofer T2" placeholder="Teléfono" value={phone} onChange={e=>setPhone(e.target.value)}/>
     <button className={button} disabled={busy}>Crear chofer</button>
    </form>
    <ul>{data.drivers.map(d=><li className="border-t py-2" key={d.id}><b>{d.full_name}</b> · {d.document_number??'sin documento'} · {d.status}
     <select className={field+' ml-2'} aria-label={'Estado chofer '+d.full_name} value={d.status} disabled={busy} onChange={e=>void action(()=>db.from('f2_drivers').update({status:e.target.value}).eq('id',d.id))}><option value="active">Activo</option><option value="inactive">Inactivo</option><option value="suspended">Suspendido</option></select>
     <DriverEditor driver={d} busy={busy} save={(id,value)=>void action(()=>db.from('f2_drivers').update(value).eq('id',id))}/><div className="flex flex-wrap gap-1">{activeSites.map(s=>{const available=!!data.driverSites.find(a=>a.driver_id===d.id&&a.site_id===s.id&&a.available);return <button type="button" className={button} key={s.id} disabled={busy} aria-pressed={available} onClick={()=>void action(()=>data.driverSites.some(a=>a.driver_id===d.id&&a.site_id===s.id)?db.from('f2_driver_sites').update({available:!available}).eq('driver_id',d.id).eq('site_id',s.id):db.from('f2_driver_sites').insert({driver_id:d.id,site_id:s.id,available:true}))}>{s.name}: {available?'disponible':'no disponible'}</button>})}</div>
    </li>)}</ul>
   </section>
  </div>
  <section className="space-y-2 rounded border p-3"><h3 className="font-bold">Relación chofer y vehículo</h3>
   <form className="flex flex-wrap gap-2" onSubmit={e=>{e.preventDefault();void action(()=>db.from('f2_driver_vehicle_assignments').insert({site_id:site,driver_id:driver,vehicle_id:vehicle}));}}>
    <select className={field} aria-label="Sede de relación T2" value={site} required onChange={e=>{setSite(e.target.value);setDriver('');setVehicle('')}}><option value="">Sede</option>{activeSites.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select>
    <select className={field} aria-label="Chofer de relación T2" value={driver} required onChange={e=>setDriver(e.target.value)}><option value="">Chofer</option>{eligibleDrivers.map(d=><option key={d.id} value={d.id}>{d.full_name}</option>)}</select>
    <select className={field} aria-label="Vehículo de relación T2" value={vehicle} required onChange={e=>setVehicle(e.target.value)}><option value="">Vehículo</option>{eligibleVehicles.map(v=><option key={v.id} value={v.id}>{v.plate}</option>)}</select>
    <button className={button} disabled={busy||!site||!driver||!vehicle}>Registrar relación</button>
   </form>
   <ul>{data.assignments.map(a=><li className="border-t py-2" key={a.id}>{data.drivers.find(d=>d.id===a.driver_id)?.full_name??'Chofer'} · {data.vehicles.find(v=>v.id===a.vehicle_id)?.plate??'Vehículo'} · {siteName(a.site_id)} · {a.started_at} · {a.ended_at?'Finalizada '+a.ended_at:'Vigente'} {!a.ended_at&&<button className={button} disabled={busy} onClick={()=>void action(()=>db.from('f2_driver_vehicle_assignments').update({ended_at:new Date().toISOString()}).eq('id',a.id).is('ended_at',null))}>Finalizar</button>}</li>)}</ul>
  </section>
 </section>;
}
