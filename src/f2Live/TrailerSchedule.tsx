import {useState} from 'react';
import type {PurchaseRow} from '../features/warehouseT2/intF035PurchaseTypes';
import {selectableCrateTypes} from '../features/warehouseT2/warehouseT2QaCrateTypes';
import {WarehouseT2QaNumericTouchPad} from '../features/warehouseT2/WarehouseT2QaNumericTouchPad';
import {describeMix,effectiveAdjustments,shortProduct,type LoadAdjustment,type UsedCrates} from './LoadAdjustments';
import {difference,signedCount,trailerLines,trailerState,type Guide,type TrailerEvent} from './trailerRecords';
import type {TrailerSync} from './EvaluationPersistenceControls';

const button='min-h-11 rounded border border-zinc-400 bg-white px-3 text-sm font-semibold text-zinc-950';
const primary='min-h-11 rounded border border-blue-800 bg-blue-700 px-4 text-sm font-bold text-white';
const input='min-h-11 rounded border border-zinc-400 bg-white p-1 text-zinc-950';
const cell='border border-zinc-300 px-2 py-1';
const sum=(values:readonly (number|null)[])=>values.reduce<number>((n,v)=>n+(v??0),0);
const whole=(v:string)=>/^\d{1,6}$/.test(v.trim())?Number(v):null;
const weight=(v:string)=>{const t=v.trim().replace(',','.');return t===''?null:/^\d{1,7}(\.\d{1,3})?$/.test(t)?Number(t):NaN;};
const guideText=(g:Guide|null)=>g&&(g.number||g.grossKg!==null||g.netKg!==null)?'Guía '+(g.number||'sin número')+' · bruto '+(g.grossKg??'—')+' kg · neto '+(g.netKg??'—')+' kg':'Sin datos de guía';
const cancelled=(row:PurchaseRow)=>row.routeStatus==='cancelled'||row.routeStatus==='annulled';

type Filter='all'|'open'|'closed';
/** Con `sync`, un registro solo cuenta como guardado cuando el servidor lo confirmó. */
type Saving={sync?:TrailerSync;discarded?:readonly TrailerEvent[];onRecover?:()=>void;onDiscard?:(routeId:string)=>void};
type Props={rows:readonly PurchaseRow[];events:readonly TrailerEvent[];onChange:(next:TrailerEvent[])=>void;used?:UsedCrates;actor?:string;earlier?:readonly LoadAdjustment[];closeWithoutReception?:boolean}&Saving;
const confirmedClose=(events:readonly TrailerEvent[],closed:TrailerEvent|null,sync?:TrailerSync)=>!!closed&&(!sync||events.indexOf(closed)<sync.stored);

export function TrailerSchedule({rows,events,onChange,used=()=>0,actor,earlier=[],closeWithoutReception=false,sync,discarded,onRecover,onDiscard}:Props){
 const [search,setSearch]=useState(''),[filter,setFilter]=useState<Filter>('all');
 const byRoute=new Map<string,PurchaseRow[]>();
 for(const row of rows)if(!cancelled(row)){const key=row.routeId??row.route;byRoute.set(key,[...(byRoute.get(key)??[]),row]);}
 // Un tráiler cerrado se sigue viendo aunque la consulta actual de T1 ya no lo devuelva.
 for(const event of events)if(event.type==='close'&&!byRoute.has(event.routeId))byRoute.set(event.routeId,[]);
 const needle=search.trim().toLocaleLowerCase('es');
 const trailers=[...byRoute.entries()].map(([key,own])=>({key,own,state:trailerState(events,key)}));
 const isClosed=(t:{state:{closed:TrailerEvent|null}})=>confirmedClose(events,t.state.closed,sync);
 const shown=trailers.filter(t=>(filter==='all'||(filter==='closed')===isClosed(t))&&(!needle||[t.state.closed?.route,t.state.closed?.supplier,t.state.closed?.plate,...t.own.flatMap(r=>[r.route,r.supplier,r.trailer,r.plate])].some(v=>v?.toLocaleLowerCase('es').includes(needle))));
 const closedCount=trailers.filter(isClosed).length;
 return <section aria-label="Tráilers programados" className="f2-light space-y-3 text-sm text-zinc-950">
  <div className="flex flex-wrap items-end gap-2">
   <label className="block grow">Buscar <input aria-label="Buscar placa, ruta o proveedor" className={input+' w-full max-w-md'} placeholder="Buscar placa, ruta o proveedor" value={search} onChange={e=>setSearch(e.target.value)}/></label>
   <label>Estado <select aria-label="Estado del tráiler" className={input} value={filter} onChange={e=>setFilter(e.target.value as Filter)}><option value="all">Todos ({trailers.length})</option><option value="open">Abiertos ({trailers.length-closedCount})</option><option value="closed">Cerrados ({closedCount})</option></select></label>
  </div>
  {trailers.length===0?<p>No hay rutas T1 visibles para esta jornada.</p>:shown.length===0?<p>Ningún tráiler coincide con el filtro.</p>:shown.map(t=><Trailer key={t.key} routeId={t.key} rows={t.own} catalog={rows} events={events} onChange={onChange} used={used} actor={actor} earlier={earlier} closeWithoutReception={closeWithoutReception} sync={sync} discarded={discarded} onRecover={onRecover} onDiscard={onDiscard}/>)}
 </section>;
}

type ReceiveDraft={product:string;crates:string;added:boolean};
type MixDraft={type:string;crates:string};
type Panel=''|'receive'|'guide'|'close'|'history'|{product:string};

function Trailer({routeId,rows,catalog,events,onChange,used,actor,earlier,closeWithoutReception=false,sync,discarded=[],onRecover,onDiscard}:{key?:string;routeId:string;rows:readonly PurchaseRow[];catalog:readonly PurchaseRow[];events:readonly TrailerEvent[];onChange:Props['onChange'];used:UsedCrates;actor?:string;earlier:readonly LoadAdjustment[];closeWithoutReception?:boolean}&Saving){
 const [padLine,setPadLine]=useState<number|null>(null);
 const state=trailerState(events,routeId),closed=state.closed,first=rows[0],closeSaved=confirmedClose(events,closed,sync);
 const unsaved=sync?state.history.filter(e=>events.indexOf(e)>=sync.stored):[],failed=sync?.failed??'',lost=discarded.filter(e=>e.routeId===routeId);
 const route=closed?.route??first.route,supplier=closed?.supplier??first.supplier,plate=closed?.plate??first.trailer??first.plate??'sin placa',driver=closed?.driver??first.driver??'sin dato';
 const title=route+' · '+plate+' · '+supplier;
 const earlierMix=new Map(effectiveAdjustments(earlier).filter(a=>rows.some(r=>r.id===a.rowId)).flatMap(a=>a.lines.filter(l=>l.mix.length).map(l=>[l.product,l.mix] as const)));
 const lines=trailerLines(rows,state,earlierMix);
 const [panel,setPanel]=useState<Panel>(''),[receive,setReceive]=useState<ReceiveDraft[]>([]),[reason,setReason]=useState(''),[mix,setMix]=useState<MixDraft[]>([]),[guide,setGuide]=useState({number:'',gross:'',net:''}),[notice,setNotice]=useState('');
 const products=[...new Set(catalog.map(r=>r.product))];
 const stamp=()=>({routeId,route,at:new Date().toISOString(),...(actor?{by:actor}:{})});
 /** Solo agrega: nada de lo registrado se reescribe y un tráiler cerrado no admite más cambios. */
 const append=(event:TrailerEvent,done:string)=>{if(closed)return;if(failed){setNotice('Recupere la versión vigente antes de registrar; lo escrito sigue en el formulario.');return;}onChange([...events,event]);setPanel('');setNotice(sync?'':done);};
 const open=(next:Panel)=>{setNotice('');setPanel(panel===next?'':next);};
 const openReceive=()=>{setReceive(lines.map(l=>({product:l.product,crates:l.received===null?'':String(l.received),added:false})));setReason('');setPadLine(null);open('receive');};
 const openGuide=()=>{setGuide({number:state.guide?.number??'',gross:state.guide?.grossKg?.toString()??'',net:state.guide?.netKg?.toString()??''});open('guide');};
 const openMix=(product:string)=>{const saved=(lines.find(l=>l.product===product)?.mix??[]).map(c=>({type:c.type,crates:c.crates===null?'':String(c.crates)}));setMix(saved.length?saved:[{type:'',crates:''}]);setNotice('');setPadLine(null);setPanel({product});};
 function saveReceive(){
  const parsed=receive.map(l=>({product:l.product,crates:whole(l.crates)}));
  if(parsed.some(l=>!l.product||l.crates===null)){setNotice('Indique las jabas recibidas de cada producto (escriba 0 si no llegó).');return;}
  if(new Set(parsed.map(l=>l.product)).size!==parsed.length){setNotice('Cada producto se registra una sola vez.');return;}
  const next=parsed as {product:string;crates:number}[];
  for(const row of rows){const taken=used(row.id,row.product),after=sum(next.filter(l=>l.product===row.product).map(l=>l.crates));if(after<taken){setNotice(shortProduct(row.product)+': ya hay '+taken+' jabas vinculadas a pesadas u orígenes; no se puede registrar menos.');return;}}
  if(state.received&&JSON.stringify(state.received)!==JSON.stringify(next)&&!reason.trim()){setNotice('Indique el motivo de la corrección.');return;}
  append({...stamp(),type:'received',lines:next,reason:reason.trim()},'Recepción registrada.');
 }
 function saveGuide(){
  const grossKg=weight(guide.gross),netKg=weight(guide.net);
  if(Number.isNaN(grossKg)||Number.isNaN(netKg)){setNotice('Los pesos deben ser kilos, con hasta tres decimales, o quedar vacíos.');return;}
  append({...stamp(),type:'guide',number:guide.number.trim(),grossKg,netKg},'Guía registrada.');
 }
 function saveMix(product:string){
  const line=lines.find(l=>l.product===product),limit=Math.max(line?.programmed??0,line?.declared??0,line?.received??0);
  const parsed=mix.filter(c=>c.type||c.crates.trim()).map(c=>({type:c.type,crates:c.crates.trim()===''?null:whole(c.crates)??-1}));
  if(parsed.some(c=>!c.type||(c.crates!==null&&c.crates<0))||new Set(parsed.map(c=>c.type)).size!==parsed.length){setNotice('Cada tipo de jaba se indica una vez; la cantidad es opcional.');return;}
  if(sum(parsed.map(c=>c.crates))>limit){setNotice('Las cantidades por tipo superan las '+limit+' jabas de este producto.');return;}
  append({...stamp(),type:'mix',product,mix:parsed},'Jabas registradas.');
 }
 const pending=lines.some(l=>l.received===null);
 function close(){
  if(pending&&!closeWithoutReception){setNotice('Registre primero la recepción en local de todos los productos.');return;}
  append({...stamp(),type:'close',supplier,plate,driver,guide:state.guide??{number:'',grossKg:null,netKg:null},
   lines:lines.map(l=>({product:l.product,programmed:l.programmed,declared:l.declared,received:l.received,mix:l.mix.map(c=>({type:c.type,crates:c.crates})),density:l.density,priceCategory:l.priceCategory}))},'Tráiler cerrado.');
 }
 const setLine=(i:number,part:Partial<ReceiveDraft>)=>setReceive(x=>x.map((l,j)=>j===i?{...l,...part}:l));
 const who=(by?:string)=>by?(by===actor?'usted':by.slice(0,8)):'sin registrar';
 const describe=(e:TrailerEvent)=>e.type==='received'?'Recepción: '+e.lines.map(l=>l.crates+' '+shortProduct(l.product)).join(' + ')+(e.reason?' · '+e.reason:'')
  :e.type==='mix'?'Jabas '+shortProduct(e.product)+': '+describeMix(e.mix):e.type==='guide'?guideText(e):'Cierre del tráiler: '+e.lines.map(l=>l.received+' '+shortProduct(l.product)).join(' + ')+' · '+guideText(e.guide);
 return <article aria-label={'Tráiler '+title} className="rounded border border-zinc-400 bg-white">
  <header className="flex flex-wrap items-center gap-2 border-b border-zinc-300 bg-zinc-100 p-2">
   <h3 className="mr-auto text-base font-bold">{title} · Chofer: {driver}</h3>
   <span data-estado className={'rounded px-2 py-1 text-xs font-bold '+(closeSaved?'bg-zinc-700 text-white':closed?'bg-amber-200 text-amber-950':'bg-emerald-100 text-emerald-900')}>{closeSaved?'Cerrado':closed?(failed?'Cierre no guardado':'Cierre sin confirmar'):'Abierto'}</span>
   {!closed&&<><button type="button" className={primary} aria-label={'Registrar recepción '+route} onClick={openReceive}>Registrar recepción</button>
    <button type="button" className={button} aria-label={'Guía '+route} onClick={openGuide}>Guía</button>
    <button type="button" className={button} aria-label={'Cerrar tráiler '+route} onClick={()=>open('close')}>Cerrar tráiler</button></>}
   <button type="button" className={button} aria-label={'Historial '+route} onClick={()=>open('history')}>Historial</button>
  </header>
  {/* La confirmación va junto al botón: abrirla no bloquea nada todavía. */}
  {panel==='close'&&!closed&&<div aria-label="Cerrar tráiler" role="group" className="space-y-2 border-b-2 border-blue-700 bg-blue-50 p-2">
   <h4 className="text-base font-bold">Confirmar recepción y cerrar · {title}</h4>
   <p className="font-semibold">{pending?(closeWithoutReception?'ADVERTENCIA: este tráiler no tiene recepción registrada en local ('+lines.filter(l=>l.received===null).map(l=>shortProduct(l.product)).join(', ')+'). Puede cerrarse sin ella: quedará «sin recepción», no se copiarán las cantidades programadas y después no podrá registrarse. Sigue abierto hasta pulsar el botón.':'NO SE PUEDE CERRAR TODAVÍA: falta registrar la recepción en local ('+lines.filter(l=>l.received===null).map(l=>shortProduct(l.product)).join(', ')+'). El tráiler sigue abierto.'):'El tráiler sigue abierto hasta pulsar «Confirmar cierre». Después, recepción, jabas y guía quedan bloqueadas y no hay reapertura.'}</p>
   <div className="flex flex-wrap gap-2"><button type="button" className={button+' flex-1'} onClick={()=>setPanel('')}>Cancelar</button>{pending&&<button type="button" className={primary+' flex-1'} onClick={openReceive}>Registrar la recepción faltante</button>}<button type="button" className={primary+' flex-1 disabled:opacity-40'} disabled={pending&&!closeWithoutReception} onClick={close}>{pending&&closeWithoutReception?'Cerrar sin recepción':'Confirmar cierre'}</button></div>
  </div>}
  {closeSaved&&<p className="border-b border-zinc-700 bg-zinc-200 p-2 text-center font-bold">Tráiler cerrado: recepción, jabas y guía bloqueadas.</p>}
  {unsaved.length>0&&<div role={failed?'alert':'status'} className={'space-y-1 border-b p-2 '+(failed?'border-red-700 bg-red-50 text-red-950':'border-amber-500 bg-amber-50')}>
   <p className="font-bold">{failed==='rejected'?'NO GUARDADO: el servidor rechazó el guardado.':failed?'SIN CONFIRMAR: no se sabe si el servidor guardó.':'Cambios pendientes de guardar.'}</p>
   <ul>{unsaved.map((e,i)=><li key={i}>{describe(e)}</li>)}</ul>
   {failed&&<button type="button" className={button} onClick={onRecover}>Recuperar versión vigente</button>}
  </div>}
  {lost.length>0&&<div role="alert" className="space-y-1 border-b border-red-700 bg-red-50 p-2 text-red-950">
   <p className="font-bold">No se guardó. Se muestra la versión vigente; vuelva a registrar lo que corresponda:</p>
   <ul>{lost.map((e,i)=><li key={i}>{describe(e)}</li>)}</ul>
   <button type="button" className={button} onClick={()=>onDiscard?.(routeId)}>Descartar aviso</button>
  </div>}
  {sync&&!unsaved.length&&state.history.length>0&&<p className="px-2 pt-1 text-xs text-emerald-900">Guardado en el servidor.</p>}
  <div className="overflow-x-auto"><table className="w-full min-w-[60rem] border-collapse text-center">
   <thead><tr>{['Tipo de pedido','Categoría de precio','Producto','Densidad','Programado','Declarado en granja','Recibido en local','Diferencia','Jabas previstas',...(closed?[]:['Acción'])].map(h=><th key={h} className={cell+' bg-zinc-200'}>{h}</th>)}</tr></thead>
   <tbody>{lines.map(l=>{const diff=difference(l);return <tr key={l.product}><td className={cell}>Vivo</td><td className={cell}>{l.priceCategory??'—'}</td><td className={cell}>{shortProduct(l.product)}</td><td className={cell}>{l.density??'—'}</td><td className={cell}>{l.programmed??'—'}</td><td className={cell}>{l.declared}</td><td className={cell}>{l.received??'—'}</td><td className={cell+(diff?' bg-amber-100 font-bold':'')}>{signedCount(diff)}</td><td className={cell}>{describeMix(l.mix)}</td>{!closed&&<td className={cell}><button type="button" className={button} aria-label={'Configurar jabas '+route+' '+shortProduct(l.product)} onClick={()=>openMix(l.product)}>Configurar jabas</button></td>}</tr>;})}</tbody>
  </table></div>
  <p className="p-2 text-center font-bold">Total del tráiler: {sum(lines.map(l=>l.programmed))} programadas · {sum(lines.map(l=>l.declared))} declaradas · {pending?'recepción pendiente':sum(lines.map(l=>l.received))+' recibidas'}</p>
  <p className="px-2 pb-2 text-center">{guideText(closed?closed.guide:state.guide)}{closed&&(closeSaved?' · cerrado el ':' · cierre solicitado el ')+new Date(closed.at).toLocaleString('es-PE')+' por '+who(closed.by)}</p>
  {panel==='receive'&&!closed&&<div aria-label="Registrar recepción" role="group" className="space-y-2 border-t-2 border-blue-700 p-2">
   <h4 className="text-base font-bold">Recibido en local · {title}</h4><p>No cambia lo programado ni lo declarado en granja.</p>
   {receive.map((l,i)=><div key={i} className="flex flex-wrap items-end gap-2">
    {l.added?<label>Producto <select aria-label={'Producto recibido '+(i+1)} className={input} value={l.product} onChange={e=>setLine(i,{product:e.target.value})}><option value="">Seleccione</option>{products.map(p=><option key={p} value={p}>{shortProduct(p)}</option>)}</select></label>:<strong className="min-w-40 self-center">{shortProduct(l.product)}</strong>}
    <label>Jabas recibidas <input aria-label={'Jabas recibidas '+(i+1)} className={input+' w-28 text-center'} inputMode="none" value={l.crates} onFocus={()=>setPadLine(i)} onChange={e=>setLine(i,{crates:e.target.value})}/></label>
    {l.added&&<button type="button" className={button} onClick={()=>setReceive(x=>x.filter((_,j)=>j!==i))}>Quitar</button>}</div>)}
   {padLine!==null&&receive[padLine]&&<WarehouseT2QaNumericTouchPad resetKey={String(padLine)} label="Teclado numérico de recepción" draft={receive[padLine].crates} onDraft={draft=>setLine(padLine,{crates:draft.slice(0,6)})}><button type="button" className={button+' w-full'} onClick={()=>setPadLine(null)}>Ocultar teclado</button></WarehouseT2QaNumericTouchPad>}
   <button type="button" className={button} onClick={()=>setReceive(x=>[...x,{product:'',crates:'',added:true}])}>+ Agregar producto</button>
   {state.received&&<label className="block">Motivo de la corrección <input aria-label="Motivo de la corrección" className={input+' w-full'} maxLength={200} value={reason} onChange={e=>setReason(e.target.value)}/></label>}
   <div className="flex gap-2"><button type="button" className={button+' flex-1'} onClick={()=>setPanel('')}>Cancelar</button><button type="button" className={primary+' flex-1'} onClick={saveReceive}>Guardar recepción</button></div>
  </div>}
  {panel==='guide'&&!closed&&<div aria-label="Registro de guía" role="group" className="space-y-2 border-t-2 border-blue-700 p-2">
   <h4 className="text-base font-bold">Guía · {title}</h4><p>Los tres datos son opcionales.</p>
   <div className="flex flex-wrap items-end gap-2">
    <label>Número de guía <input aria-label="Número de guía" className={input} maxLength={40} value={guide.number} onChange={e=>setGuide({...guide,number:e.target.value})}/></label>
    <label>Peso bruto kg <input aria-label="Peso bruto de guía" className={input+' w-32'} inputMode="decimal" value={guide.gross} onChange={e=>setGuide({...guide,gross:e.target.value})}/></label>
    <label>Peso neto kg <input aria-label="Peso neto de guía" className={input+' w-32'} inputMode="decimal" value={guide.net} onChange={e=>setGuide({...guide,net:e.target.value})}/></label>
   </div>
   <div className="flex gap-2"><button type="button" className={button+' flex-1'} onClick={()=>setPanel('')}>Cancelar</button><button type="button" className={primary+' flex-1'} onClick={saveGuide}>Guardar guía</button></div>
  </div>}
  {typeof panel==='object'&&!closed&&<div aria-label="Configurar jabas" role="group" className="space-y-2 border-t-2 border-blue-700 p-2">
   <h4 className="text-base font-bold">Configurar jabas · {plate} · {shortProduct(panel.product)}</h4>
   {mix.map((c,i)=><div key={i} className="flex flex-wrap items-end gap-2"><label>Tipo <select aria-label={'Tipo de jaba '+(i+1)} className={input} value={c.type} onChange={e=>setMix(x=>x.map((m,j)=>j===i?{...m,type:e.target.value}:m))}><option value="">Seleccione</option>{selectableCrateTypes.filter(x=>x.code!=='SE').map(x=><option key={x.code} value={x.code}>{x.code}</option>)}</select></label><label>Cantidad opcional <input aria-label={'Cantidad del tipo '+(i+1)} className={input+' w-32 text-center'} inputMode="none" placeholder="Por determinar" value={c.crates} onFocus={()=>setPadLine(i)} onChange={e=>setMix(x=>x.map((m,j)=>j===i?{...m,crates:e.target.value}:m))}/></label><button type="button" className={button} onClick={()=>{setPadLine(null);setMix(x=>x.filter((_,j)=>j!==i));}}>Quitar tipo {i+1}</button></div>)}
   {padLine!==null&&mix[padLine]&&<WarehouseT2QaNumericTouchPad resetKey={'mix'+padLine} label="Teclado numérico de jabas" draft={mix[padLine].crates} onDraft={draft=>setMix(x=>x.map((m,j)=>j===padLine?{...m,crates:draft.slice(0,6)}:m))}><button type="button" className={button+' w-full'} onClick={()=>setPadLine(null)}>Ocultar teclado</button></WarehouseT2QaNumericTouchPad>}
   <div className="flex flex-wrap items-center gap-2"><button type="button" className={button} onClick={()=>setMix(x=>[...x,{type:'',crates:''}])}>+ Agregar tipo</button><strong>Con cantidad: {sum(mix.map(c=>whole(c.crates)))}</strong></div>
   <div className="flex gap-2"><button type="button" className={button+' flex-1'} onClick={()=>setPanel('')}>Cancelar</button><button type="button" className={primary+' flex-1'} onClick={()=>saveMix(panel.product)}>Guardar jabas</button></div>
  </div>}
  {panel==='history'&&<div className="border-t border-zinc-300 p-2">{state.history.length===0?<p>Sin registros en este tráiler.</p>:<ul>{state.history.map((e,i)=><li key={i}>{new Date(e.at).toLocaleString('es-PE')} · {describe(e)} · {who(e.by)}</li>)}</ul>}</div>}
  {notice&&<p role="status" className="p-2 font-semibold">{notice}</p>}
 </article>;
}
