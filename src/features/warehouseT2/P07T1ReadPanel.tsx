import {useEffect,useRef,useState} from 'react';
import { IntF035PurchasesTable } from './IntF035PurchasesTable';
import type { PurchaseRow } from './intF035PurchaseTypes';
export function P07T1ReadPanel({read}:{read:(purchaseId:string,signal?:AbortSignal)=>Promise<PurchaseRow[]>}) {
 const [id,setId]=useState(''),[rows,setRows]=useState<PurchaseRow[]|null>(null),[busy,setBusy]=useState(false),[message,setMessage]=useState('Introduzca una compra autorizada.');
 const generation=useRef(0), inFlight=useRef(false), controller=useRef<AbortController|null>(null);
 useEffect(()=>()=>{generation.current++;controller.current?.abort();},[]);
 async function load(){if(inFlight.current)return;inFlight.current=true;const abort=new AbortController();controller.current=abort;const seq=++generation.current;setRows(null);setBusy(true);setMessage('Consultando…');try{const result=await read(id.trim(),abort.signal);if(seq===generation.current){setRows(result);setMessage('Consulta de solo lectura.');}}catch{if(seq===generation.current){setRows(null);setMessage('Consulta no autorizada o no disponible. No se muestran datos de reemplazo.');}}finally{inFlight.current=false;if(controller.current===abort)controller.current=null;if(seq===generation.current)setBusy(false);}}
 return <section aria-label="Consulta T1 candidata" className="space-y-2"><h2>Consulta de Compras T1 candidata</h2><label>ID de compra <input aria-label="ID de compra T1" disabled={busy} value={id} onChange={e=>{generation.current++;setRows(null);setId(e.target.value)}} /></label><button type="button" disabled={busy} onClick={()=>void load()}>Consultar compra</button><p role="status">{message}</p>{rows && <IntF035PurchasesTable rows={rows} mode="connected"/>}<p>Sin comandos de recepción ni actualización de inventario.</p></section>;
}
