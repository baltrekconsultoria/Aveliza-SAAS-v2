/** Shared NET-08 touch target; null means no value has been entered. */
export function WarehouseT2DispatchMatrixCell({id,label,value,disabled,onEdit}:{id?:string;label:string;value:number|null;disabled?:boolean;onEdit:()=>void}){
 return <button id={id} type="button" aria-label={`Editar ${label}, ${value===null?'sin información':value}`} disabled={disabled}
  onClick={onEdit} className="min-h-11 w-16 rounded border border-slate-400 bg-white px-2 font-mono font-extrabold text-slate-900 outline-none hover:bg-cyan-50 focus-visible:ring-2 focus-visible:ring-cyan-700 focus-visible:ring-offset-2 disabled:hover:bg-white">{value===null?'—':value}</button>;
}
