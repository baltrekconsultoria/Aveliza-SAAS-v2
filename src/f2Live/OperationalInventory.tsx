import {useRef,useState} from 'react';
import {supabase} from '../lib/supabase';
import {balanceLines,emptyForm,inventoryError,inventoryLine,requestKey,zoneLabels,type BalanceLine,type InventoryForm,type InventoryOperation,type InventoryZone} from './operationalInventoryModel';

const field='min-h-10 rounded border p-1',button='min-h-10 rounded border border-cyan-800 bg-white px-3 py-1 font-semibold text-cyan-950 disabled:opacity-50';

export function OperationalInventory(){
 const [lines,setLines]=useState<BalanceLine[]|null>(null),[operation,setOperation]=useState<InventoryOperation>('COUNT');
 const [form,setForm]=useState<InventoryForm>(emptyForm),[busy,setBusy]=useState(false),[notice,setNotice]=useState('');
 const pending=useRef<{key:string;payload:string}|null>(null);
 async function read(){
  setBusy(true);setNotice('');setLines(null);
  try{
   const reply=await supabase.rpc('f2_inventory_balance' as never);
   const next=reply.error?null:balanceLines(reply.data);
   if(next)setLines(next);else setNotice(reply.error?.message?.includes('INVENTORY_DENIED')?inventoryError(reply.error.message):'No se pudo consultar el inventario operativo.');
  }catch{setNotice('No se pudo consultar el inventario operativo.');}
  finally{setBusy(false);}
 }
 async function post(){
  const line=inventoryLine(operation,form);
  if(!line){setNotice('Complete ubicación, lote, proveedor, producto, kg, aves y jabas (escriba 0 si no hay).');return;}
  pending.current=requestKey(pending.current,JSON.stringify([operation,line]),()=>crypto.randomUUID());
  setBusy(true);setNotice('');
  try{
   const reply=await supabase.rpc('f2_inventory_post' as never,{p_request:pending.current.key,p_operation:operation,p_lines:[line]} as never);
   if(reply.error||!reply.data){setNotice(inventoryError(reply.error?.message));return;}
   pending.current=null;setForm(emptyForm);setLines(null);setNotice('Registrado en el servidor. Consulte el saldo para verlo.');
  }catch{setNotice(inventoryError(undefined));}
  finally{setBusy(false);}
 }
 const text=(key:keyof InventoryForm,label:string,numeric=false)=><label key={key} className='flex flex-col text-sm'>{label}
  <input className={field} inputMode={numeric?'decimal':'text'} value={form[key]} onChange={e=>setForm({...form,[key]:e.target.value})}/></label>;
 const zone=(key:'zone'|'toZone',label:string)=><label className='flex flex-col text-sm'>{label}
  <select className={field} value={form[key]} onChange={e=>setForm({...form,[key]:e.target.value as InventoryZone})}>{Object.entries(zoneLabels).map(([value,name])=><option key={value} value={value}>{name}</option>)}</select></label>;
 return <section aria-label='Inventario operativo' className='space-y-2 rounded border bg-white p-3'>
  <h3 className='font-bold'>Inventario operativo</h3>
  <p className='text-sm'>Registro del servidor, separado de los registros de evaluación. Sin conteo, la existencia inicial es desconocida.</p>
  <button type='button' className={button} disabled={busy} onClick={()=>void read()}>Consultar saldo operativo</button>
  {lines&&(lines.length===0?<p>No hay movimientos ni conteos registrados.</p>:<div className='overflow-x-auto'><table className='w-full text-sm'>
   <thead><tr>{['Ubicación','Zona','Lote','Proveedor | producto','Kg','Aves','Jabas','Conteo'].map(h=><th key={h} className='p-1 text-left'>{h}</th>)}</tr></thead>
   <tbody>{lines.map(l=><tr key={[l.location,l.zone,l.lot,l.product].join('|')}><td className='p-1'>{l.location}</td><td className='p-1'>{zoneLabels[l.zone]}</td><td className='p-1'>{l.lot}</td><td className='p-1'>{l.product}</td><td className='p-1'>{l.kg}</td><td className='p-1'>{l.birds}</td><td className='p-1'>{l.crates}</td><td className='p-1'>{l.anchored?'Contado':'Sin conteo inicial'}</td></tr>)}</tbody></table></div>)}
  <fieldset disabled={busy} className='flex flex-wrap items-end gap-2'>
   <label className='flex flex-col text-sm'>Operación<select className={field} value={operation} onChange={e=>setOperation(e.target.value as InventoryOperation)}>
    <option value='COUNT'>Conteo físico</option><option value='RECEIVE'>Recepción</option><option value='MOVE'>Traslado</option></select></label>
   {text('location','Ubicación')}{zone('zone','Zona')}{text('lot','Lote (proveedor o ruta)')}{text('supplier','Proveedor')}{text('product','Producto')}
   {text('kg','Kg',true)}{text('birds','Aves',true)}{text('crates','Jabas',true)}
   {operation==='MOVE'&&<>{text('toLocation','Ubicación destino')}{zone('toZone','Zona destino')}</>}
   <button type='button' className={button} onClick={()=>void post()}>Registrar operación</button>
  </fieldset>
  {notice&&<p role='status'>{notice}</p>}
 </section>;
}
