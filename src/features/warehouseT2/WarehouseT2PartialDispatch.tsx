import { useState } from 'react';
import { INITIAL_DISPATCH_BOARD_TRUCKS } from './warehouseT2DispatchBoardModel';
import { dispatchZoneAccent } from './warehouseT2DispatchSequenceModel';
import { assignPartial, availableQuantity, lineAllocations, lineDiagnostic, reducePartial, removePartial, truckAllocations, type PartialLedger, type PartialLine, type QuantityDimension } from './warehouseT2PartialDispatchModel';

type Fixture = PartialLine & { customer: string; zone: string; product: string };
const fixtures: readonly Fixture[] = [
 {projectionId:'qa-projection',orderId:'qa-order-a',lineId:'shared',customer:'Cliente QA Alfa',zone:'Zona Norte',product:'Producto ficticio QA A',unit:'jabas',total:100},
 {projectionId:'qa-projection',orderId:'qa-order-b',lineId:'shared',customer:'Cliente QA Beta',zone:'Zona Sur',product:'Producto ficticio QA B',unit:'jabas',total:80},
 {projectionId:'qa-projection',orderId:'qa-order-c',lineId:'split',customer:'Cliente QA Gamma',zone:'Zona Centro',product:'Producto ficticio QA M/H',unit:'aves',total:100,breakdown:{M:60,H:40}},
 {projectionId:'qa-projection',orderId:'qa-order-d',lineId:'bad',customer:'Cliente QA Delta',zone:'Zona Centro',product:'Producto ficticio QA inconsistente',unit:'aves',total:100,breakdown:{M:61,H:40}},
 {projectionId:'qa-projection',orderId:'qa-order-e',lineId:'missing',customer:'Cliente QA Épsilon',zone:'Zona Norte',product:'Producto ficticio QA sin unidad',unit:'',total:20},
 {projectionId:'qa-projection',orderId:'qa-order-f',lineId:'zero',customer:'Cliente QA Zeta',zone:'Zona Sur',product:'Producto ficticio QA cero',unit:'jabas',total:0},
];
const key = (line: Pick<PartialLine,'projectionId'|'orderId'|'lineId'>) => JSON.stringify([line.projectionId,line.orderId,line.lineId]);
const initialLedger = (): PartialLedger => ({lines: fixtures, truckIds: INITIAL_DISPATCH_BOARD_TRUCKS.map(t=>t.id), allocations: []});
export function WarehouseT2PartialDispatch() {
 const [ledger,setLedger] = useState(initialLedger);
 const [lineKey,setLineKey] = useState(key(fixtures[0]));
 const [truckId,setTruckId] = useState(INITIAL_DISPATCH_BOARD_TRUCKS[0].id);
 const [truckOrder,setTruckOrder] = useState(() => INITIAL_DISPATCH_BOARD_TRUCKS.map(t=>t.id));
 const [dimension,setDimension] = useState<QuantityDimension>('total');
 const [amount,setAmount] = useState('');
 const [edit,setEdit] = useState<Record<string,string>>({});
 const [message,setMessage] = useState('');
 const [nextId,setNextId] = useState(1);
 const line = fixtures.find(item=>key(item)===lineKey)!;
 const selectLine = (item: Fixture) => { setLineKey(key(item)); setDimension(item.breakdown ? 'M' : 'total'); setMessage(''); };
 const assign = () => { const next = assignPartial(ledger,line,{id:`qa-allocation-${nextId}`,projectionId:line.projectionId,orderId:line.orderId,lineId:line.lineId,truckId,dimension,unit:line.unit,quantity:Number(amount)}); if(next===ledger) {setMessage('No se pudo asignar: revise identidad, dimensión, unidad, cantidad entera positiva y saldo disponible.'); return;} setLedger(next); setNextId(nextId+1); setMessage('Asignación QA agregada.'); };
 const change = (id:string, remove=false) => { if (!remove && (!edit[id]?.trim() || Number(edit[id]) <= 0)) { setMessage('Indique una cantidad positiva para reducir; use Retirar para eliminar.'); return; } const next = remove ? removePartial(ledger,id) : reducePartial(ledger,id,Number(edit[id])); if(next===ledger) {setMessage('No se pudo reducir: indique un entero no negativo menor que la cantidad asignada.'); return;} setLedger(next); setMessage(remove ? 'Asignación retirada.' : 'Asignación reducida.'); };
 const move = (id:string, delta:number) => setTruckOrder(current=>{const i=current.indexOf(id), j=i+delta; if(j<0 || j>=current.length) return current; const result=[...current]; [result[i],result[j]]=[result[j],result[i]]; return result;});
 const selectedAllocations = truckAllocations(ledger,truckId).filter(a=>a.quantity>0);
 return <section aria-label="Asignación parcial QA" className="space-y-3 text-slate-100">
  <p className="font-bold">DATOS SINTÉTICOS / QA</p><p>Asignaciones de demostración: los cambios no se guardan y se perderán al recargar o cerrar</p>
  <div className="grid gap-3 lg:grid-cols-2"><section aria-label="Líneas QA" className="space-y-2"><h3 className="font-bold">Líneas demostrativas</h3>{fixtures.map(item=>{const diag=lineDiagnostic(item); const assigned=lineAllocations(ledger,item).reduce((n,a)=>n+a.quantity,0); const pending=item.total-assigned; const status=diag?'Bloqueado por diagnóstico':assigned===0?'Pendiente':pending===0?'Totalmente asignado':'Parcialmente asignado'; return <article key={key(item)} className={`rounded border border-l-4 p-2 ${dispatchZoneAccent(item.zone).stripe}`}><button type="button" onClick={()=>selectLine(item)} aria-pressed={lineKey===key(item)} className="w-full text-left"><strong>{item.customer}</strong> · {item.zone} · {item.product}<br />Pedido {item.orderId} · Línea {item.lineId} · {item.total} {item.unit || '(sin unidad)'} · Asignado {assigned} · Pendiente {diag?'—':pending} · {status}</button>{diag && <p>{diag}</p>}</article>;})}</section>
  <section className="space-y-3"><h3 className="font-bold">Línea seleccionada</h3><p>{line.customer} · {line.zone} · {line.product} · Pedido {line.orderId} · Línea {line.lineId} · {line.unit || 'sin unidad'}</p><p>Original: {line.total} {line.unit} · Asignado: {lineAllocations(ledger,line).reduce((n,a)=>n+a.quantity,0)} · Pendiente: {lineDiagnostic(line) ? 'bloqueado' : line.total-lineAllocations(ledger,line).reduce((n,a)=>n+a.quantity,0)}</p>{lineDiagnostic(line) && <p role="alert">{lineDiagnostic(line)}</p>}
  {line.breakdown && !lineDiagnostic(line) && <p>M pendiente: {availableQuantity(ledger,line,'M')} · H pendiente: {availableQuantity(ledger,line,'H')}</p>}
  <label>Dimensión <select aria-label="Dimensión" value={dimension} onChange={e=>setDimension(e.target.value as QuantityDimension)} className="text-black">{line.breakdown ? <><option value="M">M</option><option value="H">H</option></> : <option value="total">Total</option>}</select></label>{' '}
  <label>Cantidad <input aria-label="Cantidad a asignar" type="number" value={amount} onChange={e=>setAmount(e.target.value)} className="w-24 text-black" /></label>{' '}<button type="button" disabled={!!lineDiagnostic(line)} onClick={assign} className="border p-1">Asignar al camión seleccionado</button><p role="status">{message}</p>
  <h3 className="font-bold">Camiones: orden de salida</h3><div aria-label="Camiones en columna" className="flex flex-col gap-2">{truckOrder.map((id,index)=>{const truck=INITIAL_DISPATCH_BOARD_TRUCKS.find(t=>t.id===id)!;return <article key={id} className="rounded border p-2"><button type="button" aria-pressed={truckId===id} onClick={()=>setTruckId(id)}>Seleccionar {truck.code}</button>{' '}<button type="button" aria-label={`Subir ${truck.code}`} disabled={index===0} onClick={()=>move(id,-1)}>↑ Subir</button>{' '}<button type="button" aria-label={`Bajar ${truck.code}`} disabled={index===truckOrder.length-1} onClick={()=>move(id,1)}>↓ Bajar</button></article>;})}</div>
  <h3 className="font-bold">Asignaciones de {INITIAL_DISPATCH_BOARD_TRUCKS.find(t=>t.id===truckId)?.code}</h3>{selectedAllocations.length===0 ? <p>Camión sin asignaciones parciales</p> : selectedAllocations.map(a=>{const item=fixtures.find(f=>key(f)===key(a))!;return <article key={a.id} className="rounded border p-2"><p>{item.customer} · {item.zone} · {item.product} · Pedido {a.orderId} · Línea {a.lineId} · {a.dimension} · {a.quantity} {a.unit}</p><label>Nueva cantidad <input aria-label={`Reducir ${a.id}`} type="number" value={edit[a.id]??''} onChange={e=>setEdit({...edit,[a.id]:e.target.value})} className="w-20 text-black" /></label>{' '}<button type="button" onClick={()=>change(a.id)}>Reducir</button>{' '}<button type="button" onClick={()=>change(a.id,true)}>Retirar</button></article>;})}</section></div>
 </section>;
}
