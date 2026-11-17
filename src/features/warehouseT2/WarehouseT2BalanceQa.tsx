import { useState } from 'react';
import { BALANCE_MAPPINGS, BALANCE_RECORDS } from './warehouseT2BalanceFixtures.qa';
import { aggregate } from './warehouseT2BalanceQaModel';
const show=(n:number|null)=>n===null?'No acreditado':String(n);
export function WarehouseT2BalanceQa(){
 const [branch,setBranch]=useState('TRAPICHE'); const [module,setModule]=useState('M1');
 const result=aggregate(BALANCE_RECORDS,BALANCE_MAPPINGS,branch,module,{confirmedCoverage:true,stockRule:'include'});
 return <section aria-label="Balance Ventas–Compras QA" className="space-y-3 rounded border p-4"><h3 className="font-bold">Balance Ventas–Compras — Simulación QA</h3><strong>DATOS SINTÉTICOS / QA</strong><p>Balance de planificación no operativo</p><p>No conectado a SharePoint ni Compras T1</p><p>Las jabas físicas por tipo son un inventario independiente y no se asignan a productos.</p>
 <label>Sucursal QA <select aria-label="Sucursal balance QA" value={branch} onChange={e=>setBranch(e.target.value)}><option>TRAPICHE</option><option>BAMBUES</option></select></label>{' '}<label>Módulo QA <select aria-label="Módulo balance QA" value={module} onChange={e=>setModule(e.target.value)}><option>M1</option><option>M2</option></select></label>
 <p>Política QA: cobertura de ingreso completa; incluir stock solo cuando está acreditado. Programado y corrección no son ingreso confirmado.</p>
 {result.rows.length===0?<p>Sin registros comparables.</p>:result.rows.map((r,i)=><article key={i} className="rounded border p-2"><h4>{r.label} · {r.date} · {r.product} · {r.sex} · {r.unit}</h4><p>Pedidos: {show(r.pedido)} · Compra programada: {show(r.programado)} · Ingreso físico confirmado: {show(r.confirmado)} · Stock anterior: {show(r.stock)} · Corrección informada: {show(r.correccion)}</p><p>Diferencia de planificación: {show(r.planning)} · Diferencia contra disponibilidad: {show(r.availability)}</p><details><summary>Detalle y procedencia</summary><ul>{r.records.map(x=><li key={x.id}>{x.id} · {x.kind} · {show(x.quantity)} {x.unit} · {x.provenance}</li>)}</ul></details></article>)}
 <h4>Diagnósticos</h4>{result.diagnostics.length?result.diagnostics.map(x=><p key={x}>{x}</p>):<p>Sin incidencias detectadas en el contexto seleccionado.</p>}</section>;
}
