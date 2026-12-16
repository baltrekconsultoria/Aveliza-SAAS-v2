import {useState} from 'react';
import type {PurchaseRow} from '../features/warehouseT2/intF035PurchaseTypes';
import {warehouseT2QaCrateTypes} from '../features/warehouseT2/warehouseT2QaCrateTypes';

/**
 * Programmed trailers and their declared load. Append-only: the latest entry per T1 route line is effective and
 * earlier ones remain as history. It never edits T1 and the declared load is not the physical reception.
 */
export type CrateMix={type:string;crates:number|null};
export type LoadLine={product:string;crates:number;mix:CrateMix[]};
export type LoadAdjustment={rowId:string;route:string;supplier:string;product:string;guideCrates:number|null;lines:LoadLine[];reason:string;at:string;by?:string};
/** Crates of a route line and product already tied to origins or receptions; a declared load cannot go below them. */
export type UsedCrates=(rowId:string,product:string)=>number;
const text=(v:unknown):v is string=>typeof v==='string'&&v.trim().length>0;
const uint=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
const object=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const isMix=(v:unknown):v is CrateMix[]=>Array.isArray(v)&&v.length<=20&&v.every(c=>object(c)&&text(c.type)&&(c.crates===null||uint(c.crates)));
export function parseAdjustments(raw:unknown):LoadAdjustment[]|null{
 if(raw===undefined)return [];
 if(!Array.isArray(raw)||raw.length>500)return null;
 const out:LoadAdjustment[]=[];
 for(const x of raw){
  if(!object(x)||!text(x.rowId)||!text(x.route)||!text(x.supplier)||!text(x.product)||!(x.guideCrates===null||uint(x.guideCrates))||typeof x.reason!=='string'||!text(x.at))return null;
  // Sessions saved earlier carry one product, one quantity and one optional crate type.
  const lines:unknown=x.lines??[{product:x.loadProduct,crates:x.crates,mix:typeof x.crateType==='string'&&x.crateType?[{type:x.crateType,crates:null}]:[]}];
  if(!Array.isArray(lines)||!lines.length||lines.length>20||!lines.every(l=>object(l)&&text(l.product)&&uint(l.crates)&&isMix(l.mix)))return null;
  out.push({rowId:x.rowId,route:x.route,supplier:x.supplier,product:x.product,guideCrates:x.guideCrates as number|null,lines:(lines as LoadLine[]).map(l=>({product:l.product,crates:l.crates,mix:l.mix.map(c=>({type:c.type,crates:c.crates}))})),reason:x.reason,at:x.at,...(typeof x.by==='string'&&x.by.length<=64?{by:x.by}:{})});
 }
 return out;
}
export const effectiveAdjustments=(history:readonly LoadAdjustment[])=>[...new Map(history.map(a=>[a.rowId,a])).values()];
/** Supply lines as declared. Each declared product is its own supply line of the same T1 route line. */
export function applyAdjustments(rows:readonly PurchaseRow[],history:readonly LoadAdjustment[]):PurchaseRow[]{
 const current=effectiveAdjustments(history);
 return rows.flatMap(row=>{const a=current.find(x=>x.rowId===row.id);return a?a.lines.map(l=>({...row,product:l.product,crates:l.crates})):[row];});
}
export const shortProduct=(product:string)=>product.replace(/^[A-Z]+-\d+\s*·\s*/,'').replace(/^Pollo\s+/i,'');
export const describeMix=(mix:readonly CrateMix[])=>{const quantified=mix.filter(c=>c.crates!==null),open=mix.filter(c=>c.crates===null);return [...quantified.map(c=>c.type+': '+c.crates),...(open.length?[open.map(c=>c.type).join(' · ')+': por determinar']:[])].join(' · ')||'—';};

type Declared={rowId:string;line:LoadLine;index:number};
const declaredLines=(rows:readonly PurchaseRow[],history:readonly LoadAdjustment[]):Declared[]=>{const current=effectiveAdjustments(history);return rows.flatMap(row=>(current.find(a=>a.rowId===row.id)?.lines??[{product:row.product,crates:row.crates??0,mix:[]}]).map((line,index)=>({rowId:row.id,line,index})));};
const total=(values:readonly (number|null)[])=>values.reduce<number>((n,v)=>n+(v??0),0);
/** Programmed against declared by product for one trailer. */
export function trailerSummary(rows:readonly PurchaseRow[],history:readonly LoadAdjustment[]){
 const declared=declaredLines(rows,history),products=[...new Set([...rows.map(r=>r.product),...declared.map(d=>d.line.product)])];
 return products.map(product=>{const programmed=rows.filter(r=>r.product===product),own=declared.filter(d=>d.line.product===product);return {product,programmed:programmed.length?total(programmed.map(r=>r.crates)):null,declared:total(own.map(d=>d.line.crates)),mix:own.flatMap(d=>d.line.mix),density:programmed[0]?.density??null,priceCategory:programmed[0]?.priceCategory??null};}).filter(l=>l.programmed!==null||l.declared>0);
}

const button='min-h-11 rounded border border-zinc-400 bg-white px-3 text-sm font-semibold text-zinc-950';
const primary='min-h-11 rounded border border-blue-800 bg-blue-700 px-4 text-sm font-bold text-white';
const input='min-h-11 rounded border border-zinc-400 bg-white p-1 text-zinc-950';
const cell='border border-zinc-300 px-2 py-1';
const head=(labels:readonly string[])=><tr>{labels.map(h=><th key={h} className={cell+' bg-zinc-200'}>{h}</th>)}</tr>;
type EditLine={rowId:string;index:number;product:string;crates:string;mix:CrateMix[]};
type MixDraft={type:string;crates:string};
type Props={rows:readonly PurchaseRow[];adjustments:readonly LoadAdjustment[];onChange:(next:LoadAdjustment[])=>void;used?:UsedCrates;actor?:string};

export function TrailerSchedule({rows,adjustments,onChange,used=()=>0,actor}:Props){
 const [search,setSearch]=useState('');
 const groups=[...new Map(rows.map(r=>[r.routeId??r.route,rows.filter(x=>(x.routeId??x.route)===(r.routeId??r.route))])).entries()];
 const needle=search.trim().toLocaleLowerCase('es');
 const shown=groups.filter(([,own])=>!needle||own.some(r=>[r.route,r.supplier,r.trailer,r.plate].some(v=>v?.toLocaleLowerCase('es').includes(needle))));
 return <section aria-label="Tráilers programados" className="f2-light space-y-3 text-sm text-zinc-950">
  <label className="block">Buscar <input aria-label="Buscar placa, ruta o proveedor" className={input+' w-full max-w-md'} placeholder="Buscar placa, ruta o proveedor" value={search} onChange={e=>setSearch(e.target.value)}/></label>
  {rows.length===0?<p>No hay rutas T1 visibles para esta jornada.</p>:shown.length===0?<p>Ninguna ruta coincide con la búsqueda.</p>:shown.map(([key,own])=><Trailer key={key} rows={own} catalog={rows} adjustments={adjustments} onChange={onChange} used={used} actor={actor}/>)}
 </section>;
}

function Trailer({rows,catalog,adjustments,onChange,used,actor}:{actor?:string;key?:string;rows:readonly PurchaseRow[];catalog:readonly PurchaseRow[];adjustments:readonly LoadAdjustment[];onChange:Props['onChange'];used:UsedCrates}){
 const first=rows[0],plate=first.trailer??first.plate??'sin placa',title=first.route+' · '+plate+' · '+first.supplier;
 const [panel,setPanel]=useState<''|'adjust'|'history'|{product:string}>(''),[lines,setLines]=useState<EditLine[]>([]),[mix,setMix]=useState<MixDraft[]>([]),[reason,setReason]=useState(''),[notice,setNotice]=useState('');
 const summary=trailerSummary(rows,adjustments),own=adjustments.filter(a=>rows.some(r=>r.id===a.rowId));
 const products=[...new Set([...catalog.map(r=>r.product),...adjustments.flatMap(a=>a.lines.map(l=>l.product))])];
 const current=()=>declaredLines(rows,adjustments).map(d=>({rowId:d.rowId,index:d.index,product:d.line.product,crates:String(d.line.crates),mix:d.line.mix}));
 const openAdjust=()=>{setLines(current());setReason('');setNotice('');setPanel('adjust');};
 const openMix=(product:string)=>{setMix((summary.find(l=>l.product===product)?.mix??[]).map(c=>({type:c.type,crates:c.crates===null?'':String(c.crates)})));setNotice('');setPanel({product});};
 /** One new history entry per changed route line. Nothing is rewritten. */
 function commit(next:{rowId:string;line:LoadLine}[],why:string){
  const entries:LoadAdjustment[]=[];
  for(const row of rows){
   const declared=next.filter(n=>n.rowId===row.id).map(n=>n.line),before=declaredLines([row],adjustments).map(d=>d.line);
   if(JSON.stringify(declared)===JSON.stringify(before))continue;
   for(const product of new Set(before.map(l=>l.product))){const taken=used(row.id,product),after=total(declared.filter(l=>l.product===product).map(l=>l.crates));if(after<taken){setNotice(shortProduct(product)+': ya hay '+taken+' jabas vinculadas a pesadas u orígenes; no se puede declarar menos.');return false;}}
   const quantities=(ls:LoadLine[])=>JSON.stringify(ls.map(l=>[l.product,l.crates]));
   const differs=quantities(declared)!==quantities([{product:row.product,crates:row.crates??0,mix:[]}]);
   if(quantities(declared)!==quantities(before)&&differs&&!why){setNotice('Indique el motivo del ajuste.');return false;}
   entries.push({rowId:row.id,route:row.route,supplier:row.supplier,product:row.product,guideCrates:row.crates,lines:declared,reason:why||(differs?(effectiveAdjustments(adjustments).find(a=>a.rowId===row.id)?.reason??''):''),at:new Date().toISOString(),...(actor?{by:actor}:{})});
  }
  if(entries.length)onChange([...adjustments,...entries]);
  return true;
 }
 function saveAdjust(){
  const parsed=lines.map(l=>({...l,n:/^\d{1,6}$/.test(l.crates.trim())?Number(l.crates):-1}));
  if(parsed.some(l=>!l.product||l.n<0)){setNotice('Cada línea necesita producto y jabas (entero ≥ 0).');return;}
  if(parsed.some(l=>l.index>0&&parsed.some(o=>o!==l&&o.product===l.product))){setNotice('Ese producto ya está en el tráiler: cambie las jabas de su línea en vez de agregar otra.');return;}
  if(commit(parsed.map(l=>({rowId:l.rowId,line:{product:l.product,crates:l.n,mix:l.n===0?[]:l.mix}})),reason.trim())){setPanel('');setNotice('Ajuste guardado en la sesión. Use «Guardar evaluación» para conservarlo.');}
 }
 function saveMix(product:string){
  const declared=summary.find(l=>l.product===product)?.declared??0;
  const parsed=mix.map(c=>({type:c.type,crates:c.crates.trim()===''?null:/^\d{1,6}$/.test(c.crates.trim())?Number(c.crates):-1}));
  if(parsed.some(c=>!c.type||(c.crates!==null&&c.crates<0))||new Set(parsed.map(c=>c.type)).size!==parsed.length){setNotice('Cada tipo de jaba se indica una vez; la cantidad es opcional.');return;}
  if(total(parsed.map(c=>c.crates))>declared){setNotice('Las cantidades por tipo superan las '+declared+' jabas declaradas.');return;}
  let placed=false;
  const next=current().map(l=>{const match=l.product===product,line={product:l.product,crates:Number(l.crates),mix:match?(placed?[]:parsed):l.mix};if(match)placed=true;return {rowId:l.rowId,line};});
  if(commit(next,'')){setPanel('');setNotice('Jabas previstas guardadas.');}
 }
 const setLine=(i:number,part:Partial<EditLine>)=>setLines(x=>x.map((l,j)=>j===i?{...l,...part}:l));
 const configured=total(mix.map(c=>/^\d+$/.test(c.crates.trim())?Number(c.crates):null));
 return <article aria-label={'Tráiler '+title} className="rounded border border-zinc-400 bg-white">
  <header className="flex flex-wrap items-center gap-2 border-b border-zinc-300 bg-zinc-100 p-2"><h3 className="mr-auto text-base font-bold">{title} · Chofer: {first.driver??'sin dato'}</h3><button type="button" className={primary} aria-label={'Ajustar carga '+first.route} onClick={openAdjust}>Ajustar carga</button><button type="button" className={button} aria-label={'Historial '+first.route} onClick={()=>setPanel(panel==='history'?'':'history')}>Historial</button></header>
  <div className="overflow-x-auto"><table className="w-full min-w-[56rem] border-collapse text-center"><thead>{head(['Tipo de pedido','Categoría de precio','Producto','Densidad','Programado','Declarado en granja','Diferencia','Jabas previstas','Acción'])}</thead><tbody>{summary.map(l=>{const diff=l.declared-(l.programmed??0);return <tr key={l.product}><td className={cell}>Vivo</td><td className={cell}>{l.priceCategory??'—'}</td><td className={cell}>{shortProduct(l.product)}</td><td className={cell}>{l.density??'—'}</td><td className={cell}>{l.programmed??'—'}</td><td className={cell}>{l.declared}</td><td className={cell+(diff?' bg-amber-100 font-bold':'')}>{diff?(diff>0?'+':'−')+Math.abs(diff):'0'}</td><td className={cell}>{describeMix(l.mix)}</td><td className={cell}><button type="button" className={button} aria-label={'Configurar jabas '+first.route+' '+shortProduct(l.product)} disabled={l.declared<1} onClick={()=>openMix(l.product)}>Configurar jabas</button></td></tr>;})}</tbody></table></div>
  <p className="p-2 text-center font-bold">Total del tráiler: {total(rows.map(r=>r.crates))} programadas · {total(summary.map(l=>l.declared))} declaradas</p>
  {panel==='adjust'&&<div aria-label="Ajustar carga" role="group" className="space-y-2 border-t-2 border-blue-700 p-2">
   <h4 className="text-base font-bold">Ajustar carga · {title}</h4><p>Conserva la programación original y no modifica pesadas confirmadas.</p>
   <table className="w-full border-collapse"><thead>{head(['Producto programado','Producto declarado','Jabas programadas','Jabas declaradas'])}</thead><tbody>{lines.map((l,i)=>{const row=rows.find(r=>r.id===l.rowId)!;return <tr key={i}><td className={cell}>{l.index===0?shortProduct(row.product):<i>Línea nueva</i>}</td><td className={cell}><select aria-label={'Producto declarado '+(i+1)} className={input+' w-full'} value={l.product} onChange={e=>setLine(i,{product:e.target.value})}><option value="">Seleccione</option>{products.map(p=><option key={p} value={p}>{shortProduct(p)}</option>)}</select></td><td className={cell}>{l.index===0?row.crates??'—':'—'}</td><td className={cell}><input aria-label={'Jabas declaradas '+(i+1)} className={input+' w-24 text-center'} inputMode="numeric" value={l.crates} onChange={e=>setLine(i,{crates:e.target.value})}/>{l.index>0&&<button type="button" className={button+' ml-2'} onClick={()=>setLines(x=>x.filter((_,j)=>j!==i))}>Quitar</button>}</td></tr>;})}</tbody></table>
   <button type="button" className={button} onClick={()=>setLines(x=>[...x,{rowId:first.id,index:Math.max(0,...x.filter(l=>l.rowId===first.id).map(l=>l.index))+1,product:'',crates:'',mix:[]}])}>+ Agregar producto</button>
   <label className="block">Motivo del ajuste <input aria-label="Motivo del ajuste" className={input+' w-full'} maxLength={200} value={reason} onChange={e=>setReason(e.target.value)}/></label>
   <p className="rounded bg-zinc-100 p-2 text-center font-semibold">Antes: {rows.map(r=>shortProduct(r.product)+' '+(r.crates??'—')).join(' + ')} | Ahora: {lines.map(l=>(l.product?shortProduct(l.product):'?')+' '+(l.crates||0)).join(' + ')}</p>
   <div className="flex gap-2"><button type="button" className={button+' flex-1'} onClick={()=>setPanel('')}>Cancelar</button><button type="button" className={primary+' flex-1'} onClick={saveAdjust}>Guardar ajuste</button></div>
  </div>}
  {typeof panel==='object'&&<div aria-label="Configurar jabas" role="group" className="space-y-2 border-t-2 border-blue-700 p-2">
   <h4 className="text-base font-bold">Configurar jabas · {plate} · {shortProduct(panel.product)} · {summary.find(l=>l.product===panel.product)?.declared??0} jabas declaradas</h4>
   {mix.map((c,i)=><div key={i} className="flex flex-wrap items-end gap-2"><label>Tipo <select aria-label={'Tipo de jaba '+(i+1)} className={input} value={c.type} onChange={e=>setMix(x=>x.map((m,j)=>j===i?{...m,type:e.target.value}:m))}><option value="">Seleccione</option>{warehouseT2QaCrateTypes.filter(x=>x.code!=='SE').map(x=><option key={x.code} value={x.code}>{x.code}</option>)}</select></label><label>Cantidad opcional <input aria-label={'Cantidad del tipo '+(i+1)} className={input+' w-32 text-center'} inputMode="numeric" placeholder="Por determinar" value={c.crates} onChange={e=>setMix(x=>x.map((m,j)=>j===i?{...m,crates:e.target.value}:m))}/></label><button type="button" className={button} onClick={()=>setMix(x=>x.filter((_,j)=>j!==i))}>Quitar tipo {i+1}</button></div>)}
   <div className="flex flex-wrap items-center gap-2"><button type="button" className={button} onClick={()=>setMix(x=>[...x,{type:'',crates:''}])}>+ Agregar tipo</button><strong>Configuradas: {configured} de {summary.find(l=>l.product===panel.product)?.declared??0}</strong></div>
   <p>Sin cantidad, el tipo queda por determinar y se obtendrá de las pesadas.</p>
   <div className="flex gap-2"><button type="button" className={button+' flex-1'} onClick={()=>setPanel('')}>Cancelar</button><button type="button" className={primary+' flex-1'} onClick={()=>saveMix(panel.product)}>Guardar jabas</button></div>
  </div>}
  {panel==='history'&&<div className="border-t border-zinc-300 p-2">{own.length===0?<p>Sin ajustes: la carga declarada es la programada.</p>:<ul>{own.map((a,i)=><li key={i}>{new Date(a.at).toLocaleString('es-PE')} · {a.lines.map(l=>l.crates+' '+shortProduct(l.product)+(l.mix.length?' ('+describeMix(l.mix)+')':'')).join(' + ')} · {a.reason||'sin diferencia'} · usuario {a.by?(a.by===actor?'actual':a.by.slice(0,8)):'sin registrar'} · aviso al nivel superior pendiente (sin canal definido)</li>)}</ul>}</div>}
  {notice&&<p role="status" className="p-2 font-semibold">{notice}</p>}
 </article>;
}
