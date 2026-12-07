import type {ReactNode} from "react";
import {ClipboardList,Truck,MapPin,Package} from "lucide-react";

/** R7 presentation only: no fixtures, controller, state, network or write. */
export function R7DispatchHeader({titleId="dispatch-board-title",description,help,actions,status}:{titleId?:string;description:string;help?:ReactNode;actions?:ReactNode;status:ReactNode}){
 return <header className="rounded-xl border border-zinc-300 bg-white px-3 py-2.5"><div className="flex flex-wrap items-center justify-between gap-2"><div className="flex min-w-0 items-center gap-2.5"><span className="grid size-10 shrink-0 place-items-center rounded-lg bg-cyan-50 text-cyan-900"><ClipboardList className="size-5" aria-hidden="true"/></span><div><h2 id={titleId} className="text-lg font-bold">Tablero de despacho T2</h2><p className="text-xs text-zinc-700">{description}</p>{help}</div></div>{actions}</div><p role="status" aria-live="polite" className="min-h-4 px-1 pt-0.5 text-xs font-semibold text-cyan-900">{status}</p></header>;
}
export function R7DispatchLaneHeading({id,kind,label,children}:{id:string;kind:"zone"|"order"|"truck";label:string;children?:ReactNode}){
 const Icon=kind==="zone"?MapPin:kind==="order"?Package:Truck;
 return <header className="dispatch-board-lane-heading"><h3 id={id} className="flex items-center gap-2 text-base font-bold"><Icon className="size-4 text-cyan-900" aria-hidden="true"/>{label}</h3>{children}</header>;
}
export function R7PurchaseHeading({title,description}:{title:string;description:string}){
 return <header><h2 className="font-bold">{title}</h2><p className="mt-1 text-sm text-zinc-700">{description}</p></header>;
}
export function R7Observed({children}:{children:ReactNode}){
 return <span className="mt-1 block rounded border border-cyan-200 bg-cyan-50 px-1.5 py-0.5 text-xs font-semibold text-cyan-950">Recepción QA · {children}</span>;
}
export function R7HmiHeading({title,description,children}:{title:string;description:string;children?:ReactNode}){
 return <header className="hmi-mode-bar flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-md border border-zinc-300 bg-white px-3 py-1"><div className="flex flex-wrap items-baseline gap-x-3 gap-y-1"><h2 className="text-sm font-bold text-zinc-950">{title}</h2><p className="text-xs font-semibold text-zinc-700">{description}</p></div>{children}</header>;
}
export function R7DriverHeading({title="Mi reparto T2",description}:{title?:string;description:string}){
 return <header className="rounded-2xl border border-slate-300 bg-white p-4 shadow-sm"><div className="flex items-start gap-3"><div className="grid size-11 shrink-0 place-items-center rounded-xl bg-[#971d75] text-white"><Truck className="size-5" aria-hidden="true"/></div><div><h1 className="text-xl font-extrabold text-slate-950">{title}</h1><p className="mt-1 text-sm font-medium text-slate-700">{description}</p></div></div></header>;
}
