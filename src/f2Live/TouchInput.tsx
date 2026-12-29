/**
 * Campo con teclado en pantalla para las estaciones táctiles: casi no se usa teclado físico ni ratón.
 * El teclado físico sigue funcionando; inputMode="none" evita que además aparezca el del sistema.
 */
import {useState} from 'react';

type Props={label:string;value:string;onChange:(next:string)=>void;numeric?:boolean;decimal?:boolean;maxLength?:number;placeholder?:string;className?:string;onEnter?:()=>void;disabled?:boolean};
const key='min-h-12 min-w-0 flex-1 touch-manipulation select-none rounded border border-zinc-400 bg-white text-xl font-bold text-zinc-950';
const letters=['1234567890','QWERTYUIOP','ASDFGHJKLÑ','ZXCVBNM.,-'];
export function TouchInput({label,value,onChange,numeric,decimal,maxLength=200,placeholder,className,onEnter,disabled}:Props){
 const [open,setOpen]=useState(false);
 // Con decimales se admite un solo punto (o coma escrita en teclado físico).
 const clean=(next:string)=>decimal?next.replace(',','.').replace(/[^\d.]/g,'').replace(/(\..*)\./g,'$1'):numeric?next.replace(/\D/g,''):next;
 const type=(c:string)=>{const next=value+c;if(next.length<=maxLength)onChange(clean(next));};
 // El teclado no debe quitar el foco ni disparar nada del formulario.
 const press=(run:()=>void)=>({type:'button' as const,onClick:run});
 return <>
  <input aria-label={label} inputMode="none" autoComplete="off" disabled={disabled} maxLength={maxLength} placeholder={placeholder} className={className} value={value}
   onFocus={()=>setOpen(true)} onClick={()=>setOpen(true)} onBlur={()=>setOpen(false)} onChange={e=>onChange(clean(e.target.value))} onKeyDown={e=>{if(e.key==='Enter'){setOpen(false);onEnter?.();}if(e.key==='Escape')setOpen(false);}}/>
  {open&&!disabled&&<div role="group" aria-label={'Teclado en pantalla: '+label} data-f2-touch-keyboard onPointerDown={e=>e.preventDefault()} onMouseDown={e=>e.preventDefault()} className="f2-light fixed inset-x-0 bottom-0 z-50 border-t-4 border-blue-700 bg-zinc-200 p-2 text-zinc-950 shadow-2xl">
   <div className={'mx-auto space-y-1 '+(numeric||decimal?'max-w-md':'max-w-5xl')}>
    <p className="flex items-center gap-2 text-sm font-bold"><span className="shrink-0">{label}:</span><output className="min-h-8 min-w-0 flex-1 truncate rounded border border-zinc-400 bg-white px-2 text-lg">{value}</output></p>
    {numeric||decimal?<div className="grid grid-cols-3 gap-1">{(decimal?'1234567890.':'1234567890').split('').map(c=><button key={c} className={key} {...press(()=>type(c))}>{c}</button>)}</div>
     :letters.map(row=><div key={row} className="flex gap-1">{row.split('').map(c=><button key={c} className={key} {...press(()=>type(value&&!value.endsWith(' ')?c.toLocaleLowerCase('es'):c))}>{c}</button>)}</div>)}
    <div className="flex gap-1">
     {!numeric&&!decimal&&<button className={key+' grow-[3]'} {...press(()=>type(' '))}>Espacio</button>}
     <button className={key} {...press(()=>onChange(value.slice(0,-1)))}>Borrar</button>
     <button className={key} {...press(()=>onChange(''))}>Limpiar</button>
     <button className={key+' !bg-blue-700 !text-white'} {...press(()=>{setOpen(false);onEnter?.();})}>Listo</button>
    </div>
   </div>
  </div>}
 </>;
}
