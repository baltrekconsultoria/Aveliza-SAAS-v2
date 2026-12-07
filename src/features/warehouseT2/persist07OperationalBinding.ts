/** P07.2 composition for a future authoritative context catalog.
 * The existing controllers are reused; the synthetic journal namespace is NOT.
 * No simulator, no actor selection, no hard-coded fixture IDs.
 * Deliberately not imported by App or the existing QA entrypoint.
 */
import {createDispatchController} from "../../qaPersistence/dispatchController";
import {createOperationsController} from "../../qaPersistence/operationsController";
import {createP07RpcTransport,type P07Session} from "./persist07RpcTransport";
export type P07Context={module:"DISPATCH"|"RECEPTION"|"REPARTO";id:string};
export type P07Binding=
 |{module:"DISPATCH";controller:ReturnType<typeof createDispatchController>}
 |{module:"RECEPTION"|"REPARTO";controller:ReturnType<typeof createOperationsController>};
type StoragePort=Pick<Storage,"getItem"|"setItem"|"removeItem">;
export function createP07OperationalBinding(d:{enabled:boolean;projectUrl:string;publishableKey:string;actor:string;context:P07Context;session:()=>Promise<P07Session|null>;storage:StoragePort;expectedScope?:"PRODUCTIVE";fetcher?:typeof fetch;newId?:()=>string}):P07Binding{
 if(d.enabled!==true)throw Error("P07_DISABLED");
 const {module,id}=d.context;
 const send=createP07RpcTransport({...d,module,context:id});
 // Preserve the controller's recovery semantics while isolating live-RPC
 // requests from all earlier synthetic and Edge journals.
 const slot=(key:string)=>{
  const prefix="aveliza:p06c:synthetic:";
  if(!key.startsWith(prefix))throw Error("P07_JOURNAL_SCOPE");
  return "aveliza:p07:rpc:"+key.slice(prefix.length);
 };
 const storage:StoragePort={
  getItem:key=>d.storage.getItem(slot(key)),
  setItem:(key,value)=>d.storage.setItem(slot(key),value),
  removeItem:key=>d.storage.removeItem(slot(key))
 };
 return module==="DISPATCH"
  ?{module,controller:createDispatchController({load:id,identity:d.actor,storage,send,newId:d.newId})}
  :{module,controller:createOperationsController({module,context:id,identity:d.actor,storage,send,newId:d.newId})};
}
