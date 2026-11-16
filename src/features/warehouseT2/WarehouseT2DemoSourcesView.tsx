import { useEffect, useMemo, useState } from "react";
import { WarehouseT2DemoSourcesContent } from "./WarehouseT2DemoSourcesContent";
import { WAREHOUSE_T2_SALES_ORDER_QA_HEADERS, WAREHOUSE_T2_SALES_ORDER_QA_DETAILS } from "./WarehouseT2SalesOrdersQaView";
import { DEMO_PURCHASES } from "./warehouseT2DemoSourcesFixtures.qa";
import type { WarehouseT2SalesOrderQaProjection } from "./warehouseT2SalesOrderQaProjection";
import { demoHeaderIncidents, projectDemoSalesLines, type DemoPurchase } from "./warehouseT2DemoSourcesModel";
import type { SalesSourceRecord, SalesSourceData, SalesDemoSource, PurchasesDemoSource, QueryState, DemoSource } from "./warehouseT2DemoSourcesSource";

const qaSales: SalesDemoSource = { provenance: "QA", system: "Ventas QA", async read() { return {data: {headers: WAREHOUSE_T2_SALES_ORDER_QA_HEADERS, details: WAREHOUSE_T2_SALES_ORDER_QA_DETAILS}, completeness: "complete", diagnostics: []}; } };
const qaPurchases: PurchasesDemoSource = { provenance: "QA", system: "Compras QA", async read() { return {data: DEMO_PURCHASES, completeness: "complete", diagnostics: []}; } };
function useSource<T>(source: DemoSource<T>, domain: "Ventas" | "Compras"): QueryState<T> {
  const [entry, setEntry] = useState<{source: DemoSource<T>; state: QueryState<T>}>({source, state:{status:"idle"}});
  const state: QueryState<T> = entry.source === source ? entry.state : {status:"idle"};
  useEffect(() => { let active = true; setEntry({source,state:{status:"loading"}}); Promise.resolve().then(() => source.read()).then(result => { if(active) setEntry({source,state:{status:"ready",result}}); }, () => { if(active) setEntry({source,state:{status:"error", diagnostic:{source:domain, code:"unexpected_error", description:"La consulta falló por una causa no identificada.", phase:"consulta", currentData:false}}}); }); return () => { active = false; }; }, [source, domain]);
  return state;
}
function Status<T>({label, source, state, empty, issues = () => false}:{label:string; source:{system:string; provenance:"QA" | "real"}; state:QueryState<T>; empty:(data:T)=>boolean; issues?:(data:T)=>boolean}) {
  const text = state.status === "idle" ? "No iniciado" : state.status === "loading" ? "Cargando" : state.status === "error" ? "Error de fuente" : state.result.completeness === "partial" || state.result.diagnostics.length || issues(state.result.data) ? "Resultado parcial o con incidencias" : empty(state.result.data) ? "Resultado vacío" : "Datos disponibles";
  return <section aria-label={`Estado de ${label}`}><p>{label} · Procedencia: {source.provenance} · Sistema: {source.system} · {text}</p>{state.status === "error" && <p>Fuente: {state.diagnostic.source} · Código: {state.diagnostic.code} · Fase: {state.diagnostic.phase} · {state.diagnostic.description} No hay datos vigentes para esta fuente.</p>}{state.status === "ready" && (state.result.completeness === "partial" || state.result.diagnostics.length > 0) && <p>Diagnóstico: {state.result.completeness === "partial" ? "incomplete_data · Resultado parcial" : "Incidencias de fuente"} · {state.result.diagnostics.length} incidencia(s); requiere revisión.</p>}{state.status === "ready" && state.result.diagnostics.map((_, index) => <p key={index}>Incidencia de fuente {index + 1} · Categoría no identificada · Pendiente de revisión.</p>)}</section>;
}
type Props = { salesSource?: SalesDemoSource; purchasesSource?: PurchasesDemoSource; sales?: WarehouseT2SalesOrderQaProjection; purchases?: readonly DemoPurchase[]; headers?: readonly SalesSourceRecord[]; details?: readonly SalesSourceRecord[] };
export function WarehouseT2DemoSourcesView({salesSource, purchasesSource, sales, purchases, headers, details}: Props = {}) {
  // Each domain resolves independently: injected source, explicit legacy data, then QA.
  const legacySales = sales !== undefined || headers !== undefined || details !== undefined;
  const legacySalesSource = useMemo<SalesDemoSource>(() => ({provenance:"QA", system:"Ventas legacy", read:async () => ({data:{headers:headers ?? [], details:details ?? []}, completeness:"complete", diagnostics:[]})}), [headers, details]);
  const legacyPurchasesSource = useMemo<PurchasesDemoSource>(() => ({provenance:"QA", system:"Compras legacy", read:async () => ({data:purchases ?? [], completeness:"complete", diagnostics:[]})}), [purchases]);
  const effectiveSales = salesSource ?? (legacySales ? legacySalesSource : qaSales);
  const effectivePurchases = purchasesSource ?? (purchases !== undefined ? legacyPurchasesSource : qaPurchases);
  const salesState = useSource<SalesSourceData>(effectiveSales, "Ventas");
  const purchasesState = useSource<readonly DemoPurchase[]>(effectivePurchases, "Compras");
  const salesData = salesState.status === "ready" ? salesState.result.data : {headers:[],details:[]};
  const purchaseData = purchasesState.status === "ready" ? purchasesState.result.data : [];
  return <><Status label="Ventas" source={effectiveSales} state={salesState} empty={x=>x.headers.length===0 && x.details.length===0 && (!(!salesSource && legacySales && sales) || sales.orders.length===0)} issues={x=>demoHeaderIncidents(x.headers).length > 0 || projectDemoSalesLines(x.headers,x.details).some(line=>line.incidents.length > 0)}/><Status label="Compras" source={effectivePurchases} state={purchasesState} empty={x=>x.length===0}/><WarehouseT2DemoSourcesContent sales={!salesSource && legacySales ? sales : undefined} headers={salesData.headers} details={salesData.details} purchases={purchaseData} showSales={salesState.status === "ready"} showPurchases={purchasesState.status === "ready"} synthetic={effectiveSales.provenance === "QA" && effectivePurchases.provenance === "QA"} /></>;
}
