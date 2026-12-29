/** P06C client boundary for the isolated future command contract. No live URL,
 * browser storage, credential, or UI. Inject a trusted session-scoped port.
 * A missing receipt is never proof that an operation failed.
 */
export type PersistentReceipt={ok:true;request_key:string;operation:"ASSIGN"|"CANCEL"|"REASSIGN";assignment_id:string;reservation_id:string;replayed:boolean};
export type ReceiptPort={lookup:(key:string)=>Promise<unknown>};
const uuid=(v:unknown):v is string=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(v);
export async function recoverDispatchReceipt(port:ReceiptPort,key:string):Promise<{status:"confirmed";receipt:PersistentReceipt}|{status:"unconfirmed"}>{
 if(!uuid(key))return {status:"unconfirmed"};
 try{
  const raw=await port.lookup(key);
  if(!raw||typeof raw!=="object"||Array.isArray(raw))return {status:"unconfirmed"};
  const r=raw as Record<string,unknown>;
  if(r.ok!==true||r.request_key!==key||!["ASSIGN","CANCEL","REASSIGN"].includes(String(r.operation))||!uuid(r.assignment_id)||!uuid(r.reservation_id)||typeof r.replayed!=="boolean")return {status:"unconfirmed"};
  return {status:"confirmed",receipt:{ok:true,request_key:key,operation:r.operation as PersistentReceipt["operation"],assignment_id:r.assignment_id,reservation_id:r.reservation_id,replayed:r.replayed}};
 }catch{return {status:"unconfirmed"};}
}
