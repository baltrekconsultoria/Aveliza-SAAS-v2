import { BALANCE_MAPPINGS, BALANCE_RECORDS } from './warehouseT2BalanceFixtures.qa';
import type { RecordQa } from './warehouseT2BalanceQaModel';

type PurchaseRecord = Omit<RecordQa, 'unit' | 'quantity'> & {unit?: RecordQa['unit'] | null; quantity?: number | null};
export function WarehouseT2ScheduledPurchasesQa({records = BALANCE_RECORDS}: {records?: readonly PurchaseRecord[]}) {
 const purchases = records.filter(record => record.kind === 'programado');
 return <section aria-label="Compras programadas QA" className="space-y-2 rounded-xl border border-slate-700 bg-slate-900 p-4 text-slate-100">
  <h2 className="font-bold">COMPRAS PROGRAMADAS — SIMULACIÓN QA</h2>
  <p>Datos sintéticos de planificación; no son ingresos confirmados ni una consulta a Compras T1. Son los mismos registros usados en el Balance.</p>
  <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr>{['Referencia sintética','Proveedor QA','Sucursal / módulo','Producto','Dimensión','Cantidad','Unidad','Densidad','Procedencia QA','Diagnósticos'].map(label => <th key={label} className="p-2">{label}</th>)}</tr></thead><tbody>{purchases.map(record => {
   const matches = BALANCE_MAPPINGS.filter(mapping => mapping.ref === record.supplierRef);
   const quantityValid = typeof record.quantity === 'number' && Number.isFinite(record.quantity) && record.quantity >= 0;
   const diagnostics = [matches.length !== 1 ? (matches.length ? 'Proveedor ambiguo' : 'Proveedor sin mapeo') : '', !quantityValid ? 'Cantidad ausente o inválida' : '', !record.unit ? 'Unidad no acreditada' : '', !/^\d{4}-\d{2}-\d{2}$/.test(record.date) ? 'Fecha inválida' : ''].filter(Boolean);
   return <tr key={record.id} className="border-t border-slate-700"><td className="p-2">{record.id}</td><td className="p-2">{matches.length === 1 ? matches[0].label : 'No acreditado'}</td><td className="p-2">{record.branch} / {record.module}</td><td className="p-2">{record.product}</td><td className="p-2">{record.sex}</td><td className="p-2">{quantityValid ? record.quantity : 'No acreditado'}</td><td className="p-2">{record.unit || 'No acreditada'}</td><td className="p-2">No acreditada</td><td className="p-2">{record.provenance}</td><td className="p-2">{diagnostics.join('; ') || 'Sin incidencias detectadas'}</td></tr>;
  })}</tbody></table></div>
 </section>;
}
