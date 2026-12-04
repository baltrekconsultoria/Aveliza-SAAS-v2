import type {DraftPurchasePage} from './purchaseDraftContract';
import {joinDraftPurchasePages} from './purchaseDraftContract';

/** Unbound draft view. Connect only after the purchase contract and identity are certified. */
export function PurchaseBalanceDraft({pages}:{pages:readonly DraftPurchasePage[]}){
 const result=joinDraftPurchasePages(pages);
 if(!result)return <p role="alert">No fue posible validar las paginas de compras. No se muestra un total.</p>;
 return <section aria-label="Compras previstas del alcance autorizado" className="mt-1 text-xs">
  <p className="font-bold">Compras previstas - alcance autorizado</p>
  <p>Cobertura {result.coverage==='partial'?'parcial':'no acreditada'}; no representa toda la jornada ni una recepcion fisica.</p>
  {result.has_more&&<p>Hay mas lineas fuera de las paginas cargadas.</p>}
  {(result.date_conflicts>0||result.purchases_without_items>0)&&<p>Hay compras con fecha discrepante o sin lineas visibles; consulte con Data.</p>}
  {result.items.length===0?<p>No hay lineas visibles en las paginas consultadas.</p>:<div className="mt-1 flex max-w-full gap-2 overflow-x-auto">{result.items.map(item=><article key={item.purchase_item_id} className="min-w-56 rounded border border-slate-600 bg-slate-950 px-2 py-1">
   <b>{item.supplier_name} - {item.product_code} - {item.product_name}</b>
   <p>Compra {item.purchase_code}</p>
   <p>Jabas previstas: {item.planned_crates===null?'No informadas':item.planned_crates}</p>
   <p>Programacion de esta linea: No determinada</p>
   <p>Sin asignacion a rutas: No determinado</p>
   <p>Recepcion: No acreditada</p>
  </article>)}</div>}
 </section>;
}
