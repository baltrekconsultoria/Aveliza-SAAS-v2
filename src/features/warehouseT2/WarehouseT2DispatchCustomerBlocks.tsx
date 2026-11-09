import { dispatchZoneAccent, type DispatchCustomerBlock } from "./warehouseT2DispatchSequenceModel";

/** F2-FEEDBACK03 · read-only visual list of dispatch customers as blocks (not a dropdown), in the Board's QA sequence.
 * Selecting a block is a visual marker only: it never touches captures, weights, tare, product or tickets. */
export function WarehouseT2DispatchCustomerBlocks({ blocks, selectedKey, onSelect }: { blocks: readonly DispatchCustomerBlock[]; selectedKey: string | null; onSelect(key: string | null): void }) {
  const selected = blocks.find((block) => block.key === selectedKey);
  return <section aria-label="Clientes de despacho · Secuencia QA" className="rounded-sm border border-slate-600 bg-slate-850 p-2">
    <h2 className="text-[10px] font-bold uppercase tracking-wider text-slate-300">Clientes de despacho · Secuencia QA</h2>
    <p className="mt-1 text-[9px] leading-tight text-slate-500">Orden definido en el Tablero de despacho. Marca visual: no asigna tickets ni capturas.</p>
    {blocks.length === 0 ? <p className="mt-2 rounded-sm border border-dashed border-slate-600 px-2 py-1.5 text-[9px] text-slate-500">Sin clientes en la secuencia QA.</p> : <ol className="mt-2 max-h-[22rem] space-y-1 overflow-y-auto overscroll-contain pr-0.5">{blocks.map((block) => {
      const isSelected = block.key === selectedKey; const accent = dispatchZoneAccent(block.zone);
      return <li key={block.key}><button type="button" aria-pressed={isSelected} onClick={() => onSelect(isSelected ? null : block.key)} className={`block min-h-11 w-full rounded-sm border border-l-4 px-1.5 py-1 text-left outline-none focus-visible:ring-2 focus-visible:ring-cyan-700 focus-visible:ring-offset-1 ${accent.stripe} ${isSelected ? "border-cyan-800 bg-cyan-100 text-cyan-950 shadow-sm" : "border-slate-600 bg-white text-slate-100 hover:bg-slate-800"}`}>
        <span className="flex items-start justify-between gap-1"><span className="text-[11px] font-extrabold leading-tight">{block.position}. {block.customer}</span>{isSelected && <span className="shrink-0 rounded bg-cyan-800 px-1 text-[9px] font-extrabold text-white">Seleccionado</span>}</span>
        <span className="mt-0.5 flex flex-wrap items-center gap-1"><span className={`rounded border px-1 text-[9px] font-extrabold ${accent.badge}`}>{block.zone}</span><span className="text-[9px] font-semibold">Pedido{block.orderCodes.length > 1 ? "s" : ""} QA: {block.orderCodes.join(", ")}</span></span>
      </button></li>;
    })}</ol>}
    <p role="status" className="mt-1 text-[9px] font-semibold text-slate-400">{selected ? `Cliente visual: ${selected.customer} (posición ${selected.position}).` : "Sin cliente marcado."}</p>
  </section>;
}
