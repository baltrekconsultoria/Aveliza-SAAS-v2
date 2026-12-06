import type {DraftPurchasePage} from './purchaseDraftContract';
import type {DraftPurchaseLoadResult} from './loadPurchaseDraft';
import {joinDraftPurchasePages} from './purchaseDraftContract';

/** Planned purchases and route quantities do not represent physical receipt or global allocation. */
export function PurchaseBalanceDraft({pages,result:loaded}:{pages?:readonly DraftPurchasePage[];result?:Extract<DraftPurchaseLoadResult,{status:'ready'}>}){
 const result=loaded??joinDraftPurchasePages(pages??[]);
 if(!result)return <p role="alert">No fue posible validar las paginas de compras. No se muestra un total.</p>;
 const purchases=new Map<string,typeof result.items>();
 for(const item of result.items){const lines=purchases.get(item.purchase_id);if(lines)lines.push(item);else purchases.set(item.purchase_id,[item]);}
 return <section aria-label="Compras previstas del alcance autorizado" className="mt-1 text-xs">
  <p className="font-bold">Compras previstas - alcance autorizado</p>
  <p>Cobertura {result.coverage==='partial'?'parcial':'no acreditada'}; no representa toda la jornada ni una recepcion fisica.</p>
  {result.has_more&&<p>Hay mas lineas fuera de las paginas cargadas.</p>}
  {(result.date_conflicts>0||result.purchases_without_items>0)&&<p>Hay compras con fecha discrepante o sin lineas visibles; consulte con Data.</p>}
  {result.items.length===0?<p>No hay lineas visibles en las paginas consultadas.</p>:<div className="mt-1 flex max-w-full gap-2 overflow-x-auto">{[...purchases].map(([id,items])=><article key={id} className="min-w-56 rounded border border-slate-600 bg-slate-950 px-2 py-1">
   <h3 className="font-bold">Compra {items[0].purchase_code}</h3>
   {items.map(item=><div key={item.purchase_item_id} className="mt-1 border-t border-slate-700 pt-1"><b>{item.supplier_name} · {item.product_code} - {item.product_name}</b>
   <p>Jabas previstas: {item.planned_crates===null?'No informadas':item.planned_crates}</p>
   <p>Jabas programadas en rutas autorizadas: {item.authorized_route_line_count===0?'Sin lineas visibles':item.assigned_crates_in_authorized_routes??'No informadas'}</p>
   <p>Asignacion global o falta de asignacion: No acreditada</p>
   <p>Recepcion: No acreditada</p>
   </div>)}
  </article>)}</div>}
 </section>;
}
