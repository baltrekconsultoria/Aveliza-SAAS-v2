import { WarehouseT2BalanceQa } from "./WarehouseT2BalanceQa";
import { useContext, useEffect, useMemo, useState } from "react";
import { AuthContext } from "../auth/AuthContext";
import { canViewPurchaseOrderLogistics } from "../purchaseOrders/purchaseOrderPermissions";
import { createPurchaseT1Source, purchaseT1Repository, type PurchaseT1Repository } from "./warehouseT2PurchaseT1Source";
import { WarehouseT2MulticrateQa } from "./WarehouseT2MulticrateQa";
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
  const text = state.status === "idle" ? "No iniciado" : state.status === "loading" ? "Cargando" : state.status === "error" ? "Error de fuente" : state.result.completeness === "partial" || (label !== "Compras" && (state.result.diagnostics.length > 0 || issues(state.result.data))) ? "Resultado parcial o con incidencias" : empty(state.result.data) ? "Resultado vacío" : state.result.diagnostics.length || issues(state.result.data) ? "Datos disponibles con incidencias" : "Datos disponibles";
  return <section aria-label={`Estado de ${label}`}><p>{label} · Procedencia: {source.provenance} · Sistema: {source.system} · {text}</p>{state.status === "error" && <p>Fuente: {state.diagnostic.source} · Código: {state.diagnostic.code} · Fase: {state.diagnostic.phase} · {state.diagnostic.description} No hay datos vigentes para esta fuente.</p>}{state.status === "ready" && (state.result.completeness === "partial" || state.result.diagnostics.length > 0) && <p>Diagnóstico: {state.result.completeness === "partial" ? "incomplete_data · Resultado parcial" : "Incidencias de fuente"} · {state.result.diagnostics.length} incidencia(s); requiere revisión.</p>}{state.status === "ready" && state.result.diagnostics.map((_, index) => <p key={index}>Incidencia de fuente {index + 1} · Categoría no identificada · Pendiente de revisión.</p>)}</section>;
}
type Props = { purchaseT1Repository?: PurchaseT1Repository; salesSource?: SalesDemoSource; purchasesSource?: PurchasesDemoSource; sales?: WarehouseT2SalesOrderQaProjection; purchases?: readonly DemoPurchase[]; headers?: readonly SalesSourceRecord[]; details?: readonly SalesSourceRecord[] };
export function WarehouseT2DemoSourcesView({salesSource, purchasesSource, sales, purchases, headers, details, purchaseT1Repository: repository = purchaseT1Repository}: Props = {}) {
  const auth = useContext(AuthContext);
  const authorized = !!auth && !auth.loading && auth.status === "authenticated" && auth.mode === "supabase" && !!auth.session && auth.profile?.isActive === true && canViewPurchaseOrderLogistics(auth.user);
  const [t1Active, setT1Active] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const t1Source = useMemo(() => createPurchaseT1Source(repository), [repository]);
  const realActive = t1Active && authorized;
  useEffect(() => { if (t1Active && !authorized) { setT1Active(false); setBlocked(true); } }, [t1Active, authorized]);
  // Each domain resolves independently: injected source, explicit legacy data, then QA.
  const legacySales = sales !== undefined || headers !== undefined || details !== undefined;
  const legacySalesSource = useMemo<SalesDemoSource>(() => ({provenance:"QA", system:"Ventas legacy", read:async () => ({data:{headers:headers ?? [], details:details ?? []}, completeness:"complete", diagnostics:[]})}), [headers, details]);
  const legacyPurchasesSource = useMemo<PurchasesDemoSource>(() => ({provenance:"QA", system:"Compras legacy", read:async () => ({data:purchases ?? [], completeness:"complete", diagnostics:[]})}), [purchases]);
  const effectiveSales = salesSource ?? (legacySales ? legacySalesSource : qaSales);
  const effectivePurchases = realActive ? t1Source : purchasesSource ?? (purchases !== undefined ? legacyPurchasesSource : qaPurchases);
  const salesState = useSource<SalesSourceData>(effectiveSales, "Ventas");
  const purchasesState = useSource<readonly DemoPurchase[]>(effectivePurchases, "Compras");
  const salesData = salesState.status === "ready" ? salesState.result.data : {headers:[],details:[]};
  const purchaseData = purchasesState.status === "ready" ? purchasesState.result.data : [];
  return <><section aria-label="Consulta Compras T1"><p>{realActive ? "Consulta Compras T1 activada" : "Consulta Compras T1 no iniciada · QA sintético predeterminado"}</p><button type="button" onClick={() => { if (!authorized) { setBlocked(true); setT1Active(false); return; } setBlocked(false); setT1Active(true); }}>Consultar Compras T1</button>{realActive && <button type="button" onClick={() => setT1Active(false)}>Volver a QA</button>}{blocked && <p role="alert">Consulta bloqueada: se requiere sesión activa y autorización operacional de Compras T1.</p>}<p>La consulta de Compras T1 requiere una respuesta válida completa. Si el origen rechaza un registro, el listado puede no estar disponible.</p></section><Status label="Ventas" source={effectiveSales} state={salesState} empty={x=>x.headers.length===0 && x.details.length===0 && (!(!salesSource && legacySales && sales) || sales.orders.length===0)} issues={x=>demoHeaderIncidents(x.headers).length > 0 || projectDemoSalesLines(x.headers,x.details).some(line=>line.incidents.length > 0)}/><Status label="Compras" source={effectivePurchases} state={purchasesState} empty={x=>x.length===0}/>{effectivePurchases.provenance === "QA" && effectiveSales.provenance === "QA" ? <WarehouseT2MulticrateQa /> : <p>Simulación multijaba QA deshabilitada mientras se muestran fuentes reales.</p>}{effectivePurchases.provenance === "QA" && effectiveSales.provenance === "QA" && <WarehouseT2BalanceQa />}<WarehouseT2DemoSourcesContent sales={!salesSource && legacySales ? sales : undefined} headers={salesData.headers} details={salesData.details} purchases={purchaseData} showSales={salesState.status === "ready"} showPurchases={purchasesState.status === "ready"} synthetic={effectiveSales.provenance === "QA" && effectivePurchases.provenance === "QA"} salesSynthetic={realActive ? effectiveSales.provenance === "QA" : undefined} purchaseDetail={realActive ? repository.detail : undefined} /></>;
}
