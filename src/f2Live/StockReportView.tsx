import {useState} from 'react';
/** Original values from the separately authorized report reader. */
export type ReportValue = string | number | boolean | null;
export type StockReportRow = {
  id: string;
  fecha: ReportValue;
  modulo: ReportValue;
  sucursal: ReportValue;
  tipo_pedido: ReportValue;
  tipo_producto: ReportValue;
  total_jabas: ReportValue;
  total_unidades: ReportValue;
};
export type StockReportPage = {
  code: 'report_read'; source: 'sharepoint_excel'; updated_at: string | null;
  retrieved_at: string; version: string; total_rows: number; offset: number; limit: number;
  rows: StockReportRow[];
};
export type StockReportState =
  | { status: 'unavailable' | 'loading' | 'denied' | 'error' | 'changed' }
  | { status: 'ready'; page: StockReportPage };

const object = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const reportValue = (value: unknown): value is ReportValue => value === null || typeof value === 'string' || typeof value === 'boolean' || typeof value === 'number' && Number.isFinite(value);
const columns = ['fecha','modulo','sucursal','tipo_pedido','tipo_producto','total_jabas','total_unidades'] as const;

/** Reject malformed pages; never infer values or join rows across versions. */
export function parseStockReportPage(value: unknown): StockReportPage | null {
  if (!object(value) || value.code !== 'report_read' || value.source !== 'sharepoint_excel' || !(value.updated_at === null || typeof value.updated_at === 'string') || typeof value.retrieved_at !== 'string' || typeof value.version !== 'string' || !value.version || !Number.isSafeInteger(value.total_rows) || Number(value.total_rows) < 0 || !Number.isSafeInteger(value.offset) || Number(value.offset) < 0 || !Number.isSafeInteger(value.limit) || Number(value.limit) < 1 || Number(value.limit) > 100 || !Array.isArray(value.rows) || value.rows.length > Number(value.limit)) return null;
  if (!value.rows.every(row => object(row) && typeof row.id === 'string' && row.id.length > 0 && columns.every(column => reportValue(row[column])))) return null;
  if (new Set(value.rows.map(row => row.id)).size !== value.rows.length || Number(value.offset) + value.rows.length > Number(value.total_rows)) return null;
  return value as StockReportPage;
}
const display = (value: ReportValue) => value === null || value === '' ? 'No informado' : String(value);
const button = 'min-h-10 rounded border border-cyan-800 px-3 disabled:opacity-50';

/** Caller owns authorization, transport and applying a version to subsequent requests. */
export function StockReportView({state, onPage, onRestart}: {state: StockReportState; onPage?: (offset: number, limit: number, version: string) => void; onRestart?: () => void}) {
  const [pageFilter,setPageFilter]=useState('');
  const query=pageFilter.trim().toLocaleLowerCase();
  const visibleRows=state.status==='ready'?state.page.rows.filter(row=>!query||columns.some(column=>display(row[column]).toLocaleLowerCase().includes(query))):[];
  return <section aria-label="Reporte de stock" className="space-y-3 rounded-xl border border-zinc-300 bg-white p-3">
    <h2 className="font-bold">Datos del reporte de stock</h2>
    <p className="text-sm">Valores originales del reporte. Su significado está pendiente de validación por Almacén; no representan disponibilidad física acreditada ni validan asignaciones.</p>
    {state.status === 'unavailable' && <p role="status">La fuente del reporte aún no está conectada.</p>}
    {state.status === 'loading' && <p role="status">Consultando el reporte…</p>}
    {state.status === 'denied' && <p role="alert">Su sesión no tiene acceso al reporte.</p>}
    {state.status === 'error' && <p role="alert">No fue posible consultar el reporte. Inténtelo de nuevo.</p>}
    {state.status === 'changed' && <p role="alert">El archivo cambió durante la consulta. Reinicie para consultar una sola versión.</p>}
    {onRestart && <button type="button" className={button} onClick={onRestart}>Consultar desde el inicio</button>}
    {state.status === 'ready' && <><label className="block text-sm">Filtrar solo esta página <input aria-label="Filtrar solo esta página del reporte" value={pageFilter} onChange={event=>setPageFilter(event.target.value)} className="rounded border p-2"/></label><p className="text-xs">El filtro no consulta ni representa las demás páginas del reporte.</p><p className="text-sm">Actualización de la fuente: {display(state.page.updated_at)} · consulta: {state.page.retrieved_at}</p>{state.page.rows.length === 0 ? <p>No hay filas disponibles en esta página.</p> : visibleRows.length===0 ? <p>No hay coincidencias en esta página.</p> : <div className="overflow-x-auto"><table className="w-full min-w-[850px] text-left text-sm"><thead><tr>{['Fecha','Módulo','Sucursal','Tipo de pedido','Tipo de producto','Total jabas','Total unidades'].map(label => <th key={label} className="p-2">{label}</th>)}</tr></thead><tbody>{visibleRows.map(row => <tr key={row.id} className="border-t border-zinc-200"><td className="p-2">{display(row.fecha)}</td><td className="p-2">{display(row.modulo)}</td><td className="p-2">{display(row.sucursal)}</td><td className="p-2">{display(row.tipo_pedido)}</td><td className="p-2">{display(row.tipo_producto)}</td><td className="p-2">{display(row.total_jabas)}</td><td className="p-2">{display(row.total_unidades)}</td></tr>)}</tbody></table></div>}<div className="flex flex-wrap items-center gap-2"><span>{state.page.total_rows} filas · desde {state.page.rows.length ? state.page.offset + 1 : 0}</span><button type="button" className={button} disabled={!onPage || state.page.offset === 0} onClick={() => onPage?.(Math.max(0,state.page.offset-state.page.limit),state.page.limit,state.page.version)}>Anterior</button><button type="button" className={button} disabled={!onPage || state.page.offset+state.page.rows.length >= state.page.total_rows || state.page.rows.length === 0} onClick={() => onPage?.(state.page.offset+state.page.rows.length,state.page.limit,state.page.version)}>Siguiente</button></div></>}
  </section>;
}
