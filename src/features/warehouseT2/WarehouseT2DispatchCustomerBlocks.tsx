import { dispatchZoneAccent, type DispatchCustomerBlock } from "./warehouseT2DispatchSequenceModel";

/** F2-FEEDBACK03 · read-only visual list of dispatch customers as blocks (not a dropdown), in the Board's QA sequence.
 * Selecting a block is a visual marker only: it never touches captures, weights, tare, product or tickets. */
export function WarehouseT2DispatchCustomerBlocks({ blocks, selectedKey, onSelect, mode='qa', detailsByKey }: { blocks: readonly DispatchCustomerBlock[]; selectedKey: string | null; onSelect(key: string | null): void; mode?:'qa'|'connected'; detailsByKey?:Readonly<Record<string,string>> }) {
  const selected = blocks.find((block) => block.key === selectedKey);
  return <section aria-label={mode==='qa'?'Clientes de despacho · Secuencia QA':'Clientes de despacho · Secuencia de evaluación'} className="min-w-0 rounded-md border border-zinc-300 bg-white p-3 text-zinc-900">
    <h2 className="text-sm font-bold text-zinc-900">Clientes de despacho · {mode==='qa'?'Secuencia QA':'Secuencia de evaluación'}</h2>
    <p className="mt-1 text-xs leading-snug text-zinc-700">{mode==='qa'?'Orden definido en el Tablero de despacho. Marca visual: no asigna tickets ni capturas.':'Seleccione una asignación de la secuencia para preparar su pesaje simulado.'}</p>
    {blocks.length === 0 ? <p className="mt-2 rounded-sm border border-dashed border-zinc-300 px-2 py-1.5 text-xs text-zinc-700">{mode==='qa'?'Sin clientes en la secuencia QA.':'Sin asignaciones en esta sesión.'}</p> : <ol className="mt-2 max-h-[22rem] space-y-1 overflow-y-auto overscroll-contain pr-0.5">{blocks.map((block) => {
      const isSelected = block.key === selectedKey; const accent = dispatchZoneAccent(block.zone);
      return <li key={block.key}><button type="button" aria-pressed={isSelected} onClick={() => onSelect(isSelected ? null : block.key)} className={`block min-h-11 w-full rounded-sm border border-l-4 px-2 py-1.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-cyan-700 focus-visible:ring-offset-1 ${accent.stripe} ${isSelected ? "border-cyan-800 bg-cyan-100 text-cyan-950 shadow-sm" : "border-zinc-300 bg-white text-zinc-900 hover:bg-cyan-50"}`}>
        <span className="flex flex-wrap items-start justify-between gap-1"><span className="break-words text-sm font-bold leading-snug">{block.position}. {block.customer}</span>{isSelected && <span className="shrink-0 rounded bg-cyan-800 px-1 text-xs font-extrabold text-white">Seleccionado</span>}</span>
        <span className="mt-0.5 flex flex-wrap items-center gap-1"><span className={`rounded border px-1 text-xs font-extrabold ${accent.badge}`}>{block.zone}</span><span className="text-xs font-semibold">Pedido{block.orderCodes.length > 1 ? "s" : ""}{mode==='qa'?' QA':''}: {block.orderCodes.join(", ")}</span></span>
      </button></li>;
    })}</ol>}
    <p role="status" className="mt-1 text-xs font-semibold text-zinc-700">{selected ? `Cliente visual: ${selected.customer} (posición ${selected.position}).` : "Sin cliente marcado."}</p>{selected && detailsByKey?.[selected.key] && <p className="mt-1 text-xs text-zinc-700">{detailsByKey[selected.key]}</p>}
  </section>;
}
