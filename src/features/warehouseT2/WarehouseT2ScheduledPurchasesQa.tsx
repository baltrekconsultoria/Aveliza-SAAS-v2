import { useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { BALANCE_MAPPINGS, BALANCE_RECORDS } from './warehouseT2BalanceFixtures.qa';
import {
  createPurchaseReceptionDraft, crateReadOnlyReason, purchaseReceptionProducts,
  PURCHASE_DIMENSIONS, scheduledCrates, validatePurchaseReceptionDraft,
  type PurchaseReceptionCorrection, type PurchaseReceptionCorrections, type PurchaseReceptionDraft,
  type ScheduledPurchaseRecord,
} from './warehouseT2PurchaseReceptionQa';

const buttonClass = 'inline-flex min-h-11 items-center justify-center rounded-md border border-zinc-400 bg-white px-3 py-1 text-sm font-semibold text-zinc-900 outline-none hover:border-cyan-700 hover:bg-cyan-50 focus-visible:ring-2 focus-visible:ring-cyan-700';
const primaryClass = 'inline-flex min-h-11 items-center justify-center rounded-md border border-cyan-800 bg-cyan-800 px-3 py-1 text-sm font-semibold text-white outline-none hover:bg-cyan-900 focus-visible:ring-2 focus-visible:ring-cyan-700 focus-visible:ring-offset-2';
const controlClass = 'min-h-11 w-full rounded-md border border-zinc-400 bg-white px-2 text-base text-zinc-900 outline-none focus-visible:ring-2 focus-visible:ring-cyan-700 aria-invalid:border-rose-700';
const actionCell = 'sticky right-0 border-l border-zinc-300 bg-white p-2';
const headings = ['Referencia sintética', 'Proveedor QA', 'Sucursal / módulo', 'Producto', 'Dimensión', 'Cantidad', 'Unidad', 'Densidad', 'Procedencia QA', 'Diagnósticos'];

function originalQuantity(record: ScheduledPurchaseRecord) {
  const quantity = record.quantity;
  if (record.unit === 'JABAS') return scheduledCrates(record);
  return typeof quantity === 'number' && Number.isFinite(quantity) && quantity >= 0 ? quantity : null;
}

function Observed({ children }: { children: ReactNode }) {
  return <span className="mt-1 block rounded border border-cyan-200 bg-cyan-50 px-1.5 py-0.5 text-xs font-semibold text-cyan-950">Recepción QA · {children}</span>;
}

function Original({ value }: { value: string | number }) {
  return <span className="text-xs text-zinc-700">Programado · {value}</span>;
}

type Errors = Partial<Record<keyof PurchaseReceptionDraft, string>>;

function PurchaseReceptionEditor({ record, correction, products, onSave, onCancel, onRestore }: {
  record: ScheduledPurchaseRecord;
  correction?: PurchaseReceptionCorrection;
  products: readonly string[];
  onSave: (correction: PurchaseReceptionCorrection | null) => void;
  onCancel: () => void;
  onRestore: () => void;
}) {
  const [draft, setDraft] = useState(() => createPurchaseReceptionDraft(record, correction));
  const [errors, setErrors] = useState<Errors>({});
  const setField = <K extends keyof PurchaseReceptionDraft,>(key: K, value: PurchaseReceptionDraft[K]) => {
    setDraft(current => ({ ...current, [key]: value }));
    setErrors(current => ({ ...current, [key]: undefined }));
  };
  const readOnlyReason = crateReadOnlyReason(record);
  return <form aria-labelledby="purchase-reception-title" className="space-y-3 rounded-xl border border-cyan-600 bg-cyan-50 p-3 sm:p-4" noValidate
    onSubmit={event => {
      event.preventDefault();
      const result = validatePurchaseReceptionDraft(record, draft, products);
      if (result.ok === false) setErrors(result.errors);
      else onSave(result.correction);
    }}
    onKeyDown={event => { if (event.key === 'Escape') { event.preventDefault(); onCancel(); } }}>
    <div>
      <h3 id="purchase-reception-title" className="font-bold text-cyan-950">Recepción QA · {record.id}</h3>
      <p className="mt-0.5 text-sm text-zinc-700">{record.branch} / {record.module} · Unidad programada {record.unit ?? 'no acreditada'}</p>
    </div>
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <label className="flex min-w-0 flex-col gap-1 text-sm font-semibold">
        Producto
        <select autoFocus aria-label="Producto" className={controlClass} value={draft.product} aria-invalid={!!errors.product}
          onChange={event => setField('product', event.target.value)}>
          {products.map(product => <option key={product}>{product}</option>)}
        </select>
        <Original value={record.product} />
      </label>
      <label className="flex min-w-0 flex-col gap-1 text-sm font-semibold">
        Dimensión
        <select aria-label="Dimensión" className={controlClass} value={draft.sex} aria-invalid={!!errors.sex}
          onChange={event => setField('sex', event.target.value as PurchaseReceptionDraft['sex'])}>
          {PURCHASE_DIMENSIONS.map(dimension => <option key={dimension}>{dimension}</option>)}
        </select>
        <Original value={record.sex} />
      </label>
      {readOnlyReason ? <div className="space-y-1 text-sm">
        <p className="font-semibold">Cantidad programada</p>
        <p>{originalQuantity(record) ?? 'No acreditada'} {record.unit}</p>
        <p className="text-xs text-zinc-700">{readOnlyReason}</p>
      </div> : <label className="flex min-w-0 flex-col gap-1 text-sm font-semibold">
        Cantidad de jabas
        <input aria-label="Cantidad de jabas" className={controlClass} inputMode="numeric" value={draft.crates}
          aria-invalid={!!errors.crates} onChange={event => setField('crates', event.target.value)} />
        <Original value={scheduledCrates(record) ?? 'No acreditada'} />
      </label>}
      <label className="flex min-w-0 flex-col gap-1 text-sm font-semibold">
        Densidad observada (aves por jaba)
        <input aria-label="Densidad observada (aves por jaba)" className={controlClass} inputMode="decimal" value={draft.density}
          placeholder="Sin dato" aria-invalid={!!errors.density} onChange={event => setField('density', event.target.value)} />
        <Original value="No acreditada" />
      </label>
    </div>
    {Object.values(errors).some(Boolean) && <ul role="alert" className="space-y-1 rounded-md border border-rose-300 bg-rose-50 p-2 text-sm text-rose-900">
      {Object.entries(errors).map(([field, message]) => message && <li key={field}>{message}</li>)}
    </ul>}
    <div className="flex flex-wrap gap-2">
      <button type="submit" className={primaryClass}>Guardar</button>
      <button type="button" className={buttonClass} onClick={onCancel}>Cancelar</button>
      {correction && <button type="button" className={buttonClass} onClick={onRestore}>Restaurar original</button>}
    </div>
  </form>;
}

export function WarehouseT2ScheduledPurchasesQa({ records = BALANCE_RECORDS, corrections, onCorrection }: {
  records?: readonly ScheduledPurchaseRecord[];
  corrections?: PurchaseReceptionCorrections;
  onCorrection?: (id: string, correction: PurchaseReceptionCorrection | null) => void;
}) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const editTrigger = useRef<HTMLButtonElement | null>(null);
  const purchases = records.filter(record => record.kind === 'programado');
  const selected = purchases.find(record => record.id === editingId);
  const close = (message: string) => {
    setEditingId(null);
    setNotice(message);
    editTrigger.current?.focus();
  };

  return <section aria-label="Compras programadas QA" className="min-w-0 space-y-3 rounded-xl border border-zinc-300 bg-white p-3 text-zinc-900 sm:p-4">
    <header>
      <h2 className="font-bold">COMPRAS PROGRAMADAS — SIMULACIÓN QA</h2>
      <p className="mt-1 text-sm text-zinc-700">La tabla conserva lo programado. Las correcciones de recepción se muestran en azul durante esta sesión QA. Consulte los ingresos confirmados QA en el Balance.</p>
    </header>
    {selected && onCorrection && <div key={selected.id}><PurchaseReceptionEditor record={selected} correction={corrections?.get(selected.id)}
      products={purchaseReceptionProducts(records)}
      onSave={correction => {
        onCorrection(selected.id, correction);
        close(correction ? `Corrección QA guardada para ${selected.id}.` : `${selected.id} conserva sus valores programados.`);
      }}
      onCancel={() => close('Edición cancelada.')}
      onRestore={() => {
        onCorrection(selected.id, null);
        close(`Valores programados restaurados para ${selected.id}.`);
      }} /></div>}
    {notice && <p role="status" className="text-sm font-semibold text-cyan-900">{notice}</p>}
    <div role="region" aria-label="Tabla desplazable de compras programadas" tabIndex={0}
      className="max-w-full overflow-x-auto rounded-lg border border-zinc-300 outline-none focus-visible:ring-2 focus-visible:ring-cyan-700">
      <table className="w-full min-w-[64rem] border-separate border-spacing-0 text-left text-sm">
        <thead className="bg-zinc-50">
          <tr>
            {headings.map(label => <th scope="col" key={label} className="p-2">{label}</th>)}
            {onCorrection && <th scope="col" className={`${actionCell} z-20 bg-zinc-50`}>Recepción QA</th>}
          </tr>
        </thead>
        <tbody>
          {purchases.map((record, index) => {
            const matches = BALANCE_MAPPINGS.filter(mapping => mapping.ref === record.supplierRef);
            const quantity = originalQuantity(record);
            const unique = !!record.id.trim() && records.filter(item => item.id === record.id).length === 1;
            const correction = unique ? corrections?.get(record.id) : undefined;
            const diagnostics = [
              !unique ? 'Identidad ambigua' : '',
              matches.length !== 1 ? (matches.length ? 'Proveedor ambiguo' : 'Proveedor sin mapeo') : '',
              quantity === null ? 'Cantidad ausente o inválida' : '',
              !record.unit ? 'Unidad no acreditada' : '',
              !/^\d{4}-\d{2}-\d{2}$/.test(record.date) ? 'Fecha inválida' : '',
            ].filter(Boolean);
            return <tr key={unique ? record.id : `ambiguous-${index}`} className="[&>td]:border-t [&>td]:border-t-zinc-200 [&>td]:align-top">
              <td className="p-2">{record.id}</td>
              <td className="p-2">{matches.length === 1 ? matches[0].label : 'No acreditado'}</td>
              <td className="p-2">{record.branch} / {record.module}</td>
              <td className="p-2">{record.product}{correction && correction.product !== record.product && <Observed>{correction.product}</Observed>}</td>
              <td className="p-2">{record.sex}{correction && correction.sex !== record.sex && <Observed>{correction.sex}</Observed>}</td>
              <td className="p-2">
                {quantity ?? 'No acreditado'}
                {correction?.crates != null && correction.crates !== quantity && <Observed>{correction.crates} jabas</Observed>}
              </td>
              <td className="p-2">{record.unit || 'No acreditada'}</td>
              <td className="p-2">No acreditada{correction?.density != null && <Observed>{correction.density} aves/jaba</Observed>}</td>
              <td className="p-2">{record.provenance}</td>
              <td className="p-2">{diagnostics.join(' · ') || 'Sin incidencias detectadas'}</td>
              {onCorrection && <td className={`${actionCell} z-10`}>
                {correction && <p className="mb-1 text-xs font-bold text-cyan-900">Corregida QA</p>}
                {unique ? <button type="button" aria-label={`Editar compra ${record.id}`} className={buttonClass}
                  onClick={event => {
                    editTrigger.current = event.currentTarget;
                    setNotice('');
                    setEditingId(record.id);
                  }}>Editar</button> : <span className="text-xs text-zinc-700">Identidad ambigua</span>}
              </td>}
            </tr>;
          })}
        </tbody>
      </table>
    </div>
  </section>;
}
