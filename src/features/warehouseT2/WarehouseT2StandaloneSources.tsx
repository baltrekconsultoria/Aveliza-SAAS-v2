import { useState } from 'react';
import { BALANCE_MAPPINGS, BALANCE_RECORDS } from './warehouseT2BalanceFixtures.qa';
import { aggregate } from './warehouseT2BalanceQaModel';
import { WarehouseT2BalanceQa } from './WarehouseT2BalanceQa';
import { WarehouseT2MulticrateQa } from './WarehouseT2MulticrateQa';
export function WarehouseT2StandaloneSources(){
 const [selected,setSelected]=useState<string|null>(null);
 const diagnostics=aggregate(BALANCE_RECORDS,BALANCE_MAPPINGS,'TRAPICHE','M2',{confirmedCoverage:false,stockRule:null}).diagnostics; const sales=BALANCE_RECORDS.filter(r=>r.kind==='pedido'); const purchases=BALANCE_RECORDS.filter(r=>r.kind==='programado');
 return <div className="space-y-4 p-4 text-slate-900"><section><h2>Fuentes sintéticas Ventas y Compras QA</h2><p>Vista simplificada con fixtures sintéticas del balance; no reproduce las fuentes originales ni existe asociación entre pedidos y compras individuales.</p><h3>Pedidos QA</h3>{sales.map(r=><button className="block underline" key={r.id} onClick={()=>setSelected(r.id)}>{r.id} · {r.branch} · {r.sex}</button>)}{selected&&sales.filter(r=>r.id===selected).map(r=><p key={r.id}>Detalle: {r.id} · {r.product} · {r.quantity??'No acreditado'} {r.unit} · {r.provenance}</p>)}<h3>Compras programadas QA</h3>{purchases.map(r=><p key={r.id}>{r.id} · {r.branch} · {r.sex} · {r.quantity??'No acreditado'} {r.unit} · {r.provenance}</p>)}<h3>Diagnósticos QA — TRAPICHE / M2</h3>{diagnostics.map(d=><p key={d}>{d}</p>)}</section><WarehouseT2BalanceQa/><WarehouseT2MulticrateQa/></div>;
}
