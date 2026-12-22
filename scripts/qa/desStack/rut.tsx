import {createClient} from '@supabase/supabase-js';
import {useEffect,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {ConnectedDeliveryApp} from '../../../src/features/driverRepartoT2/mobile/ConnectedDeliveryApp';
import {openIdbStore} from '../../../src/features/driverRepartoT2/mobile/store';
import '../../../src/features/driverRepartoT2/mobile/style.css';

/** Entrada local de AVZ-INT-05: reparto del chofer contra Auth y PostgREST de la pila sintética. No se publica. */
const client=createClient(import.meta.env.VITE_SUPABASE_URL,import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,{auth:{storageKey:'aveliza-rut-qa'}});
const rpc=async(name:string,args:Record<string,unknown>)=>client.rpc(name,args);
const day=new URLSearchParams(location.search).get('day')??'2026-12-01';

function App(){
 const [userId,setUserId]=useState<string|null>(null),[email,setEmail]=useState(''),[password,setPassword]=useState(''),[error,setError]=useState(''),[airplane,setAirplane]=useState(false);
 useEffect(()=>{void client.auth.getSession().then(({data})=>setUserId(data.session?.user.id??null));},[]);
 if(!userId)return <form className="mx-auto max-w-[430px] space-y-2 p-3" onSubmit={async e=>{e.preventDefault();const r=await client.auth.signInWithPassword({email,password});if(r.error)setError(r.error.message);else setUserId(r.data.user.id);}}>
  <h1 className="text-lg font-bold">Reparto · acceso del chofer (QA local)</h1>
  <input aria-label="Correo" className="min-h-12 w-full rounded border px-2" value={email} onChange={e=>setEmail(e.target.value)}/>
  <input aria-label="Contraseña" type="password" className="min-h-12 w-full rounded border px-2" value={password} onChange={e=>setPassword(e.target.value)}/>
  <button className="min-h-12 w-full rounded bg-cyan-800 text-white">Entrar</button>{error&&<p role="alert">{error}</p>}</form>;
 return <div className="space-y-2"><p className="text-sm"><label><input type="checkbox" checked={airplane} onChange={e=>setAirplane(e.target.checked)}/> Simular sin conexión</label></p>
  <ConnectedDeliveryApp userId={userId} day={day} rpc={rpc} openStore={openIdbStore} online={airplane?false:undefined}/></div>;
}
createRoot(document.getElementById('root')!).render(<App/>);
