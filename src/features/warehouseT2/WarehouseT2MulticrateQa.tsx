import { useState } from "react";
import { MULTICRATE_QA } from "./warehouseT2MulticrateFixtures.qa";
import { add, diagnostics, edit, recordsFor, remove, total } from "./warehouseT2MulticrateQaModel";
export function WarehouseT2MulticrateQa(){
 const [state,setState]=useState(MULTICRATE_QA);const [ingreso,setIngreso]=useState("ingreso-qa-001");const [next,setNext]=useState(1);const [message,setMessage]=useState("");
 const rows=recordsFor(state,ingreso);const issues=diagnostics(state,ingreso);const sum=total(state,ingreso);
 const change=(id:string,type:string|null,amount:number|null)=>{const result=edit(state,ingreso,id,type,amount);if(result===state)setMessage("Cantidad inválida: use enteros seguros no negativos.");else {setMessage("");setState(result)}};
 return <section aria-label="Registro multijaba QA" className="space-y-2 rounded border p-3">
 <h3 className="font-bold">Registro multijaba — Simulación de ingreso QA</h3><p>DATOS SINTÉTICOS / QA</p><p>Registro de ingreso de demostración. Los cambios no se guardan.</p><p>Pendiente de validar la relación entre ingreso, camión, ruta y compra real.</p><p>Esta simulación es independiente de la compra seleccionada.</p>
 <label>Ingreso QA <select aria-label="Ingreso QA" value={ingreso} onChange={e=>{setIngreso(e.target.value);setMessage("")}}>{state.ingresos.map(x=><option key={x.id} value={x.id}>{x.label}</option>)}</select></label>
 {rows.map(r=><div key={r.id} className="rounded border p-2"><label>Tipo <input aria-label={`Tipo ${r.id}`} value={r.type??""} onChange={e=>change(r.id,e.target.value||null,r.edited)}/></label>{" "}<label>Cantidad <input aria-label={`Cantidad ${r.id}`} type="number" value={r.edited??""} onChange={e=>change(r.id,r.type,e.target.value===""?null:Number(e.target.value))}/></label> jabas <span>· Original QA: {r.original===null?"ausente":r.original}</span>{" "}<button type="button" onClick={()=>setState(s=>remove(s,ingreso,r.id))}>Retirar {r.id}</button></div>)}
 <button type="button" onClick={()=>{const id=`nuevo-qa-${next}`;setState(s=>add(s,{id,ingresoId:ingreso,type:null,original:null,edited:null,unit:"jabas"}));setNext(n=>n+1)}}>Añadir otro tipo</button>
 <p role="status">{message}</p><p>{sum===null?"Total ilustrativo no conciliable":`Suma ilustrativa QA: ${sum} jabas`}. No conciliado con Compras T1.</p>{issues.length>0&&<ul aria-label="Diagnósticos multijaba">{issues.map(x=><li key={x}>{x}</li>)}</ul>}</section>
}
