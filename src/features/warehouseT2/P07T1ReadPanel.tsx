import {useEffect,useRef,useState} from 'react';
import { IntF035PurchasesTable } from './IntF035PurchasesTable';
import type { PurchaseRow } from './intF035PurchaseTypes';
export function P07T1ReadPanel({read}:{read:(purchaseId:string)=>Promise<PurchaseRow[]>}) {
 const [id,setId]=useState(''),[rows,setRows]=useState<PurchaseRow[]|null>(null),[busy,setBusy]=useState(false),[message,setMessage]=useState('Introduzca una compra autorizada.');
 const generation=useRef(0); useEffect(()=>()=>{generation.current++;},[]);
 async function load(){const seq=++generation.current;setRows(null);setBusy(true);setMessage('Consultando…');try{const result=await read(id.trim());if(seq===generation.current){setRows(result);setMessage('Consulta de solo lectura.');}}catch{if(seq===generation.current){setRows(null);setMessage('Consulta no autorizada o no disponible. No se muestran datos de reemplazo.');}}finally{if(seq===generation.current)setBusy(false);}}
 return <section aria-label="Consulta T1 candidata" className="space-y-2"><h2>Consulta de Compras T1 candidata</h2><label>ID de compra <input aria-label="ID de compra T1" value={id} onChange={e=>{generation.current++;setRows(null);setBusy(false);setId(e.target.value)}} /></label><button type="button" disabled={busy} onClick={()=>void load()}>Consultar compra</button><p role="status">{message}</p>{rows && <IntF035PurchasesTable rows={rows} mode="connected"/>}<p>Sin comandos de recepción ni actualización de inventario.</p></section>;
}
