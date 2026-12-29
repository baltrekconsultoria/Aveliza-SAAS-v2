import {useState} from 'react';
import {TouchInput} from './TouchInput';
import {offeredCrates,type CrateCatalog} from './crateCatalog';
import {allVariants,birdKindLabels,crateEnabled,variantError,type BirdKind,type DayConfig} from './dayConfig';

const button='min-h-11 rounded border border-zinc-500 bg-white px-3 text-sm font-semibold text-zinc-950';
const toggle=(on:boolean)=>'min-h-11 min-w-16 rounded border-2 px-2 text-base font-bold '+(on?'border-emerald-700 bg-emerald-50 text-emerald-950':'border-zinc-300 bg-zinc-100 text-zinc-500 line-through');

/** PES-F2 B3/B5: qué jabas y densidades se ofrecen hoy. No cambia el maestro ni las pesadas registradas. */
export function DayConfigPanel({config,onChange,catalog,onClose}:{config:DayConfig;onChange:(next:DayConfig)=>void;catalog:CrateCatalog;onClose:()=>void}){
 const [code,setCode]=useState(''),[density,setDensity]=useState(''),[kind,setKind]=useState<BirdKind>(''),[problem,setProblem]=useState('');
 const crates=offeredCrates(catalog),variants=allVariants(config);
 function switchCrate(target:string){
  const on=crates.map(c=>c.code).filter(c=>crateEnabled(config,c)),next=on.includes(target)?on.filter(c=>c!==target):[...on,target];
  const {crates:_previous,...rest}=config;
  onChange(next.length===crates.length?rest:{...rest,crates:next});
 }
 function switchBird(target:string){
  const off=config.offBirds??[],next=off.includes(target)?off.filter(c=>c!==target):[...off,target],{offBirds:_previous,...rest}=config;
  onChange(next.length?{...rest,offBirds:next}:rest);
 }
 function add(){
  const variant={code:code.trim().toUpperCase(),kind,density:Number(density)},found=variantError(variant,variants);
  if(found){setProblem(found);return;}
  setProblem('');setCode('');setDensity('');setKind('');onChange({...config,added:[...(config.added??[]),variant]});
 }
 return <div role="group" aria-label="Jabas y densidades de la jornada" className="space-y-2 rounded border-2 border-blue-700 bg-white p-2 text-sm">
  <div className="flex items-center gap-2"><b className="flex-1">Jabas y densidades habilitadas hoy</b><button type="button" className={button} onClick={onClose}>Cerrar</button></div>
  <p className="text-xs">Solo cambia lo que se ofrece al pesar en esta jornada. Use «Guardar evaluación» para conservarlo.</p>
  <div className="flex flex-wrap gap-1">{crates.map(c=><button key={c.code} type="button" aria-label={'Jaba '+c.code+' habilitada hoy'} aria-pressed={crateEnabled(config,c.code)} title={c.tareKg+' kg'} className={toggle(crateEnabled(config,c.code))} onClick={()=>switchCrate(c.code)}>{c.code}</button>)}</div>
  <div className="flex flex-wrap gap-1">{variants.map(v=><button key={v.code} type="button" aria-label={'Densidad '+v.code+' habilitada hoy'} aria-pressed={!config.offBirds?.includes(v.code)} title={birdKindLabels[v.kind]+' · '+v.density+' aves por jaba'} className={toggle(!config.offBirds?.includes(v.code))} onClick={()=>switchBird(v.code)}>{v.code}</button>)}</div>
  <div className="flex flex-wrap items-end gap-2">
   <label>Variante nueva<TouchInput label="Código de la variante" maxLength={5} className="block min-h-11 w-28 rounded border border-zinc-400 px-2 uppercase" value={code} onChange={next=>setCode(next.toUpperCase())}/></label>
   <label>Aves por jaba<TouchInput label="Aves por jaba de la variante" numeric maxLength={2} className="block min-h-11 w-24 rounded border border-zinc-400 px-2" value={density} onChange={setDensity}/></label>
   <label>Ave<select aria-label="Tipo de ave de la variante" className="block min-h-11 rounded border border-zinc-400 px-2" value={kind} onChange={e=>setKind(e.target.value as BirdKind)}>{(Object.keys(birdKindLabels) as BirdKind[]).map(k=><option key={k} value={k}>{birdKindLabels[k]}</option>)}</select></label>
   <button type="button" className={button} onClick={add}>Agregar variante</button>
  </div>
  {problem&&<p role="alert" className="font-semibold text-red-800">{problem}</p>}
 </div>;
}
