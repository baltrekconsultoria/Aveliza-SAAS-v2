import {createRoot} from "react-dom/client";
import {useState,useMemo,useRef,type FormEvent} from "react";
import {createClient,type SupabaseClient} from "@supabase/supabase-js";
import {R7ConnectedSurface} from "./R7ConnectedSurface";
import {createDispatchController} from "./dispatchController";
import {createOperationsController} from "./operationsController";
import {isId} from "./dispatchContract";
import {createCloudReadTransport,isPublishableKey,P06_ORIGIN,P06_PROJECT} from "./cloudReadTransport";
import "./r7Connected.css";
import {EvidenceReviewLab} from "./EvidenceLocalReview";
type Module="DISPATCH"|"RECEPTION"|"REPARTO";
type Auth={client:SupabaseClient;actor:string;key:string};
const root=createRoot(document.getElementById("root")!);
function App(){
 const [auth,setAuth]=useState<Auth|null>(null),[busy,setBusy]=useState(false),[status,setStatus]=useState(""),[module,setModule]=useState<Module>("DISPATCH"),[context,setContext]=useState(""),[selected,setSelected]=useState<{module:Module;context:string}|null>(null);
 const active=useRef<Auth|null>(null);
 const key=import.meta.env.VITE_P06_PUBLISHABLE_KEY;
 async function login(e:FormEvent<HTMLFormElement>){
  e.preventDefault();if(busy||key==="sb_publishable_fixture"||!isPublishableKey(key)||location.origin!==P06_ORIGIN)return;
  const form=e.currentTarget,data=new FormData(form);setBusy(true);setStatus("");
  try{
   const client=createClient(P06_PROJECT,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
   const {data:session,error}=await client.auth.signInWithPassword({email:String(data.get("email")??""),password:String(data.get("password")??"")});
   if(error||!session.session||!isId(session.user?.id)||session.user?.is_anonymous!==false)throw Error("SESSION");
   const next={client,actor:session.user.id,key};active.current=next;setAuth(next);setStatus("Sesión QA iniciada. Introduzca un contexto sintético autorizado por TI.");
  }catch{setStatus("No se pudo iniciar la sesión QA.");}finally{form.reset();setBusy(false);}
 }
 function logout(){const previous=active.current;active.current=null;setAuth(null);setSelected(null);setContext("");setStatus("Sesión local cerrada.");if(previous)void previous.client.auth.signOut({scope:"local"}).catch(()=>{});}
 const binding=useMemo(()=>{
  if(!auth||!selected)return null;
  const send=createCloudReadTransport({origin:location.origin,key:auth.key,actor:auth.actor,module:selected.module,context:selected.context,
   session:async()=>{if(active.current!==auth)return null;const {data,error}=await auth.client.auth.getSession();const s=data.session;return !error&&s&&active.current===auth&&s.user.id===auth.actor?{actor:s.user.id,token:s.access_token}:null;},onStatus:code=>{if(active.current===auth)setStatus("Respuesta Cloud: "+code);}});
  // RO candidate has no mutation journal; deny any attempted write even before network.
  const storage={getItem:(_key:string)=>null,setItem:()=>{throw Error("READ_ONLY");},removeItem:()=>{throw Error("READ_ONLY");}};
  return selected.module==="DISPATCH"?{module:"DISPATCH" as const,controller:createDispatchController({load:selected.context,identity:auth.actor,storage,send})}:{module:selected.module,controller:createOperationsController({module:selected.module,context:selected.context,identity:auth.actor,storage,send})};
 },[auth,selected]);
 if(key==="sb_publishable_fixture")return <div className="r7-connected"><header><strong>Aveliza · Fase 2 · Cloud QA</strong><p>Paquete de revisión técnica. Sin conexión ni acceso a datos.</p></header><p>Activación pendiente de TI. El simulador publicado no ha sido reemplazado.</p><EvidenceReviewLab/></div>;
 if(location.origin!==P06_ORIGIN)return <p>Acceso bloqueado: origen QA no autorizado.</p>;
 if(!isPublishableKey(key))return <p>Configuración QA pendiente. Se requiere una clave pública de Supabase.</p>;
 return <div className="r7-connected"><header><strong>Aveliza · Fase 2 · Cloud QA / Solo lectura</strong><p>Cuenta QA autorizada y datos sintéticos. Sin simulación, escrituras ni producción.</p></header><p role="status">{status}</p>
 {!auth?<form onSubmit={login}><label>Correo QA <input name="email" type="email" autoComplete="username" required/></label><label>Contraseña <input name="password" type="password" autoComplete="current-password" required/></label><button disabled={busy}>Ingresar</button></form>:<>
 <button onClick={logout}>Cerrar sesión</button>
 <form onSubmit={e=>{e.preventDefault();if(isId(context))setSelected({module,context});else setStatus("Identificador de contexto inválido.");}}>
 <label>Módulo <select value={module} onChange={e=>{setSelected(null);setModule(e.target.value as Module);}}><option value="DISPATCH">Despacho</option><option value="RECEPTION">Recepción / pesaje</option><option value="REPARTO">Reparto / aceptación</option></select></label>
 <label>UUID contexto QA <input value={context} onChange={e=>{setSelected(null);setContext(e.target.value.trim().toLowerCase());}} required maxLength={36}/></label>
 <button>Seleccionar contexto</button></form>
 {binding&&<div key={selected!.module+":"+selected!.context}><R7ConnectedSurface binding={binding} mode="cloud-ro"/></div>}</>}
 </div>;
}
root.render(<App/>);
