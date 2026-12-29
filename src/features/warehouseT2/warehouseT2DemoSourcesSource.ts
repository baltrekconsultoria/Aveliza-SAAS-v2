import type { DemoPurchase } from "./warehouseT2DemoSourcesModel";

/** Source-neutral raw records preserve incomplete and invalid source values for diagnosis. */
export interface SalesSourceRecord { id?: unknown; fields?: Record<string, unknown> }
export interface SalesSourceData { headers: readonly SalesSourceRecord[]; details: readonly SalesSourceRecord[] }
export interface SourceResult<T> { data: T; completeness: "complete" | "partial"; diagnostics: readonly string[] }
export interface DemoSource<T> { provenance: "QA" | "real"; system: string; read(): Promise<SourceResult<T>> }
export type SalesDemoSource = DemoSource<SalesSourceData>;
export type PurchasesDemoSource = DemoSource<readonly DemoPurchase[]>;
export interface SourceErrorDiagnostic { source: "Ventas" | "Compras"; code: "unexpected_error"; description: string; phase: "consulta"; currentData: false }
export type QueryState<T> = { status: "idle" } | { status: "loading" } | { status: "error"; diagnostic: SourceErrorDiagnostic } | { status: "ready"; result: SourceResult<T> };
