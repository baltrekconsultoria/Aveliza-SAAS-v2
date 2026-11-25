import {createRoot} from "react-dom/client";
import {DispatchPersistencePanel} from "./DispatchPersistencePanel";
import {createDispatchController,type Transport} from "./dispatchController";
import {createOperationsController,type OperationsTransport} from "./operationsController";
import {OperationsPersistencePanel} from "./OperationsPersistencePanel";
// This entry is never part of R7. A loopback-only fixture server supplies
// actor and JWT in memory; no secrets or credentials are baked into the build.
async function start(){
 const root=createRoot(document.getElementById("root")!);
 if(location.protocol!=="http:"||location.hostname!=="127.0.0.1"){root.render(<p>QA local únicamente. Acceso bloqueado.</p>);return;}
 try{
 const r=await fetch("/qa-session",{cache:"no-store",credentials:"same-origin"});if(!r.ok)throw Error("NO_SESSION");
 const x=await r.json();if(typeof x.token!=="string")throw Error("NO_SESSION");
 const send:Transport & OperationsTransport=async command=>{const r=await fetch("/qa-command",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+x.token},cache:"no-store",credentials:"same-origin",body:JSON.stringify(command)});return {status:r.status,body:await r.json()};};
 if(x.module==="RECEPTION"||x.module==="REPARTO"){root.render(<OperationsPersistencePanel module={x.module} controller={createOperationsController({module:x.module,context:x.context,identity:x.actor,storage:sessionStorage,send})}/>);}
 else root.render(<DispatchPersistencePanel controller={createDispatchController({load:x.load,identity:x.actor,storage:sessionStorage,send})}/>);
 }catch{root.render(<p>Sin sesión QA conectada. No se guardarán operaciones.</p>);}
}
void start();
