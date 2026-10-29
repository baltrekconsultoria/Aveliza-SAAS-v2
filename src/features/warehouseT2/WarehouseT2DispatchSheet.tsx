import { useEffect, useRef, useState } from "react";
import type { KeyboardEvent, RefObject } from "react";
import { AlertTriangle, ClipboardPenLine, History, Info } from "lucide-react";
import {
  DISPATCH_SHEET_CATEGORIES,
  DISPATCH_SHEET_SUPPLIERS,
  INITIAL_DISPATCH_SHEET_LINES,
  dispatchSheetDelta,
  hasDispatchSheetWarning,
  updateDispatchSheetLine,
  type DispatchSheetEditableField,
  type DispatchSheetLine,
} from "./warehouseT2DispatchSheetModel";

type ActiveCell = { lineId: string; field: DispatchSheetEditableField };

const EDITABLE_FIELDS: readonly DispatchSheetEditableField[] = ["adjustedQuantity", "category", "supplier"];

function formatDelta(delta: number) {
  return delta > 0 ? `+${delta}` : String(delta);
}

/** QA-only spreadsheet. Its state is deliberately reset on reload. */
export function WarehouseT2DispatchSheet() {
  const [lines, setLines] = useState<DispatchSheetLine[]>(() => INITIAL_DISPATCH_SHEET_LINES.map((line) => ({ ...line })));
  const [activeCell, setActiveCell] = useState<ActiveCell | null>(null);
  const [draft, setDraft] = useState("");
  const [selectedLineId, setSelectedLineId] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | HTMLSelectElement>(null);
  const suppressNextBlurCommitRef = useRef(false);
  const hasSessionChanges = lines.some((line, index) => {
    const initial = INITIAL_DISPATCH_SHEET_LINES[index];
    return line.adjustedQuantity !== initial.adjustedQuantity || line.category !== initial.category || line.supplier !== initial.supplier;
  });

  useEffect(() => {
    inputRef.current?.focus();
    if (inputRef.current instanceof HTMLInputElement) inputRef.current.select();
  }, [activeCell]);

  function beginEdit(line: DispatchSheetLine, field: DispatchSheetEditableField) {
    setSelectedLineId(line.id);
    setActiveCell({ lineId: line.id, field });
    setDraft(String(line[field]));
  }

  function relativeCell(lineId: string, field: DispatchSheetEditableField, direction: -1 | 1): ActiveCell | null {
    const lineIndex = lines.findIndex((line) => line.id === lineId);
    const fieldIndex = EDITABLE_FIELDS.indexOf(field);
    const absolute = lineIndex * EDITABLE_FIELDS.length + fieldIndex + direction;
    const nextLineIndex = Math.floor(absolute / EDITABLE_FIELDS.length);
    const nextFieldIndex = ((absolute % EDITABLE_FIELDS.length) + EDITABLE_FIELDS.length) % EDITABLE_FIELDS.length;
    if (nextLineIndex < 0 || nextLineIndex >= lines.length) return null;
    return { lineId: lines[nextLineIndex].id, field: EDITABLE_FIELDS[nextFieldIndex] };
  }

  function commitEdit(move: -1 | 0 | 1 = 0): boolean {
    if (!activeCell) return false;
    const line = lines.find((candidate) => candidate.id === activeCell.lineId);
    if (!line) return false;
    let value: number | string = draft;
    if (activeCell.field === "adjustedQuantity") {
      const parsed = Number(draft);
      if (!Number.isFinite(parsed) || parsed < 0) return false;
      value = parsed;
    }
    setLines((current) => updateDispatchSheetLine(current, activeCell.lineId, activeCell.field, value as never));
    if (move === 0) setActiveCell(null);
    else {
      const nextCell = relativeCell(activeCell.lineId, activeCell.field, move);
      if (nextCell) beginEdit(lines.find((candidate) => candidate.id === nextCell.lineId)!, nextCell.field);
    }
    return true;
  }

  function cancelEdit() {
    setActiveCell(null);
    setDraft("");
  }

  function suppressBlurCommit() {
    suppressNextBlurCommitRef.current = true;
    setTimeout(() => { suppressNextBlurCommitRef.current = false; }, 0);
  }

  function onEditorKeyDown(event: KeyboardEvent<HTMLInputElement | HTMLSelectElement>) {
    if (!activeCell) return;
    if (event.key === "Enter") { event.preventDefault(); suppressBlurCommit(); commitEdit(); return; }
    if (event.key === "Tab") {
      const direction = event.shiftKey ? -1 : 1;
      const nextCell = relativeCell(activeCell.lineId, activeCell.field, direction);
      suppressBlurCommit();
      if (!commitEdit(nextCell ? direction : 0)) { suppressNextBlurCommitRef.current = false; event.preventDefault(); return; }
      if (nextCell) event.preventDefault();
      return;
    }
    if (event.key === "Escape") { event.preventDefault(); suppressBlurCommit(); cancelEdit(); return; }
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      if (activeCell.field !== "adjustedQuantity") {
        event.preventDefault();
        commitEdit(event.key === "ArrowLeft" ? -1 : 1);
      }
    }
    if ((event.key === "ArrowUp" || event.key === "ArrowDown") && activeCell.field !== "adjustedQuantity") {
      event.preventDefault();
      const rowOffset = event.key === "ArrowUp" ? -EDITABLE_FIELDS.length : EDITABLE_FIELDS.length;
      const index = lines.findIndex((line) => line.id === activeCell.lineId) * EDITABLE_FIELDS.length + EDITABLE_FIELDS.indexOf(activeCell.field) + rowOffset;
      if (index >= 0 && index < lines.length * EDITABLE_FIELDS.length) beginEdit(lines[Math.floor(index / EDITABLE_FIELDS.length)], EDITABLE_FIELDS[index % EDITABLE_FIELDS.length]);
    }
  }

  function renderEditor(line: DispatchSheetLine, field: DispatchSheetEditableField) {
    const isActive = activeCell?.lineId === line.id && activeCell.field === field;
    if (!isActive) {
      return <button type="button" onClick={() => beginEdit(line, field)} className="min-h-11 w-full rounded-lg px-2 text-left font-semibold text-slate-100 outline-none hover:bg-cyan-400/15 focus-visible:ring-2 focus-visible:ring-cyan-200 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-950" aria-label={`Editar ${field} de ${line.orderReference}`}>{line[field]}</button>;
    }
    if (field === "adjustedQuantity") {
      return <input ref={inputRef as RefObject<HTMLInputElement>} type="number" min="0" step="1" value={draft} onChange={(event) => setDraft(event.target.value)} onBlur={() => { if (suppressNextBlurCommitRef.current) { suppressNextBlurCommitRef.current = false; return; } commitEdit(); }} onKeyDown={onEditorKeyDown} className="min-h-11 w-full rounded-lg border border-cyan-300 bg-white px-2 text-sm font-bold text-neutral-dark outline-none ring-2 ring-cyan-300/60 hover:border-cyan-200 focus:border-cyan-500 focus:bg-white focus:text-neutral-dark focus:ring-cyan-300 disabled:cursor-not-allowed disabled:border-slate-400 disabled:bg-slate-200 disabled:text-slate-600" aria-label={`Cantidad ajustada de ${line.orderReference}`} />;
    }
    const options = field === "category" ? DISPATCH_SHEET_CATEGORIES : DISPATCH_SHEET_SUPPLIERS;
    return <select ref={inputRef as RefObject<HTMLSelectElement>} value={draft} onChange={(event) => setDraft(event.target.value)} onBlur={() => { if (suppressNextBlurCommitRef.current) { suppressNextBlurCommitRef.current = false; return; } commitEdit(); }} onKeyDown={onEditorKeyDown} className="min-h-11 w-full rounded-lg border border-cyan-300 bg-white px-2 text-sm font-bold text-neutral-dark outline-none ring-2 ring-cyan-300/60 hover:border-cyan-200 focus:border-cyan-500 focus:bg-white focus:text-neutral-dark focus:ring-cyan-300 disabled:cursor-not-allowed disabled:border-slate-400 disabled:bg-slate-200 disabled:text-slate-600" aria-label={`Editar ${field} de ${line.orderReference}`}>{options.map((option) => <option key={option} value={option} className="bg-white text-neutral-dark">{option}</option>)}</select>;
  }

  const selectedLine = lines.find((line) => line.id === selectedLineId) ?? null;

  return <section className="overflow-hidden rounded-2xl border border-cyan-500/30 bg-slate-900 shadow-sm">
    <header className="flex flex-col gap-3 border-b border-slate-800 px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-start gap-3"><div className="grid size-11 shrink-0 place-items-center rounded-xl bg-cyan-100 text-cyan-950"><ClipboardPenLine className="size-5" /></div><div><div className="flex flex-wrap items-center gap-2"><h2 className="text-sm font-bold text-slate-100">Hoja Operativa de Despacho</h2><span className="rounded-full border border-cyan-400 bg-cyan-100 px-2 py-0.5 text-[10px] font-bold tracking-wider text-cyan-950">QA · MOCK</span></div><p className="mt-1 text-xs text-slate-300">Edición local efímera. Los ejemplos no constituyen reglas operativas.</p></div></div>
      <span className={`inline-flex min-h-11 items-center gap-2 rounded-lg border px-3 text-xs font-bold ${hasSessionChanges ? "border-amber-400 bg-amber-100 text-amber-950" : "border-slate-700 bg-slate-950 text-slate-300"}`}><Info className="size-4" />{hasSessionChanges ? "Cambios de sesión pendientes · se descartan al recargar" : "Sin cambios de sesión"}</span>
    </header>
    <div className="overflow-x-auto p-3">
      <table className="w-full min-w-[930px] border-separate border-spacing-y-1 text-left text-xs">
        <thead className="text-[10px] uppercase tracking-wider text-slate-500"><tr>{["Pedido", "Cliente", "Confirmado", "Ajustado (editable)", "Delta", "Clasificación", "Proveedor", "Estado"].map((heading) => <th key={heading} className="px-3 py-2 font-bold">{heading}</th>)}</tr></thead>
        <tbody>{lines.map((line) => { const delta = dispatchSheetDelta(line); const warning = hasDispatchSheetWarning(line); return <tr key={line.id} className={`rounded-xl ${warning ? "bg-amber-400/10" : "bg-slate-950/60"}`}><td className="rounded-l-xl px-3 py-3 font-mono font-bold"><span className="rounded bg-cyan-100 px-1.5 py-0.5 text-cyan-950">{line.orderReference}</span></td><td className="px-3 py-3 text-slate-200">{line.customer}</td><td className="px-3 py-3 text-sm font-bold text-slate-100">{line.confirmedQuantity}</td><td className="px-3 py-1">{renderEditor(line, "adjustedQuantity")}</td><td className={`px-3 py-3 text-sm ${warning ? "bg-amber-100 font-semibold text-amber-950" : "font-bold text-slate-100"}`}>{formatDelta(delta)}</td><td className="px-3 py-1">{renderEditor(line, "category")}</td><td className="px-3 py-1">{renderEditor(line, "supplier")}</td><td className="rounded-r-xl px-3 py-3">{warning ? <span className="inline-flex min-h-11 items-center gap-1 rounded-lg border border-amber-400 bg-amber-100 px-2 text-amber-950"><AlertTriangle className="size-4" aria-hidden="true" />⚠ Ajustado != Confirmado · no bloqueante</span> : <span className="inline-flex items-center gap-1 text-slate-100"><span aria-hidden="true">✓</span>Sin diferencia</span>}</td></tr>; })}</tbody>
      </table>
    </div>
    <div className="grid gap-3 border-t border-slate-800 p-3 lg:grid-cols-[1fr_320px]"><p className="rounded-xl border border-slate-800 bg-slate-950/60 p-3 text-xs text-slate-400">Teclado: <strong className="text-slate-200">Enter</strong> confirma · <strong className="text-slate-200">Tab</strong> confirma y avanza · <strong className="text-slate-200">Esc</strong> cancela · flechas navegan categorías/proveedores. Las flechas conservan la edición del número.</p><aside className="rounded-xl border border-slate-800 bg-slate-950/60 p-3"><div className="flex items-center gap-2 text-xs font-bold text-slate-200"><History className="size-4 text-cyan-300" /> Contexto / historial mock</div>{selectedLine ? <ul className="mt-2 space-y-1 text-xs text-slate-400">{selectedLine.mockHistory.map((item) => <li key={item}>{item}</li>)}</ul> : <p className="mt-2 text-xs text-slate-500">Seleccione una celda para ver el historial del ejemplo.</p>}</aside></div>
  </section>;
}
