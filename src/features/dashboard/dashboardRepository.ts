import type { AppRole } from "../../types";
import type { PurchaseOrderOperationalStatus } from "../../types/purchaseOrdersCloud";
import type { RouteOperationalListItem, RouteOperationalStatus } from "../../types/routesCloud";
import { listOperationalPurchaseOrders } from "../purchaseOrders/purchaseOrdersRepository";
import { listRoutesOperational } from "../routes/routesRepository";
import { listDrivers } from "../drivers/driversRepository";
import { listFleetUnits } from "../fleetUnits/fleetUnitsRepository";
import { getMonthlyMileageFuelReport, isMileageFuelSupabaseMode } from "../mileageFuel/mileageFuelRepository";
import { currentMonthRange } from "./dashboardUiAdapters";

// "Active" = still operationally in play (not yet completed, and not
// cancelled/annulled) - the exact status set already used throughout the
// Routes/Mi Carga modules, never a new invented state.
const ACTIVE_ROUTE_STATUSES: readonly RouteOperationalStatus[] = ["scheduled", "moving", "at_farm", "loading"];

// The canonical "still has pending operational work" bucket already computed
// server-side by recompute_purchase_order_operational_status - reused as-is
// rather than re-deriving pending coverage per item.
const PENDING_ORDER_STATUSES: readonly PurchaseOrderOperationalStatus[] = ["unrouted", "scheduled", "partial"];

const MAX_DASHBOARD_ROUTES = 8;
// Real data only, no live pagination UI on the Dashboard - comfortably above
// current volumes, matching the existing RPC's own hard cap.
const ROUTE_FETCH_LIMIT = 200;

export interface DashboardRouteRow {
  supabaseId: string;
  code: string;
  routeDate: string;
  departureOrder: number;
  purchaseOrderCode: string;
  farmName: string;
  driverName: string | null;
  fleetUnitPlate: string | null;
  status: RouteOperationalStatus;
}

export interface DashboardMileageSummary {
  distanceTotalKm: number;
  fuelTotalLiters: number;
}

export interface DashboardSnapshot {
  pendingPurchaseOrders: number;
  activeRoutes: number;
  completedRoutesThisMonth: number;
  activeDrivers: number;
  activeFleetUnits: number;
  routes: DashboardRouteRow[];
  /** null when the caller isn't administrator, the report failed, or mileage tracking isn't available - card is simply omitted. */
  mileage: DashboardMileageSummary | null;
}

function toRouteRow(item: RouteOperationalListItem): DashboardRouteRow {
  return {
    supabaseId: item.supabaseId,
    code: item.code,
    routeDate: item.routeDate,
    departureOrder: item.departureOrder,
    purchaseOrderCode: item.purchaseOrderCode,
    farmName: item.farmName,
    driverName: item.driverName,
    fleetUnitPlate: item.fleetUnitPlate,
    status: item.status,
  };
}

// Priority: active/upcoming routes first (soonest route_date/departure_order
// first), backfilled with the most recent non-active ones only if there
// aren't enough active routes to fill the table (section 4's "prioridad a
// rutas próximas/programadas; y/o recientes").
function selectDashboardRoutes(items: RouteOperationalListItem[]): DashboardRouteRow[] {
  const active = items
    .filter((route) => ACTIVE_ROUTE_STATUSES.includes(route.status))
    .sort(
      (a, b) =>
        a.routeDate.localeCompare(b.routeDate) || a.departureOrder - b.departureOrder,
    );
  if (active.length >= MAX_DASHBOARD_ROUTES) {
    return active.slice(0, MAX_DASHBOARD_ROUTES).map(toRouteRow);
  }

  const recentOthers = items
    .filter((route) => !ACTIVE_ROUTE_STATUSES.includes(route.status))
    .sort(
      (a, b) =>
        b.routeDate.localeCompare(a.routeDate) || b.departureOrder - a.departureOrder,
    );

  return [...active, ...recentOthers].slice(0, MAX_DASHBOARD_ROUTES).map(toRouteRow);
}

// Mileage/fuel is administrator-only server-side (admin_monthly_mileage_fuel_
// report rejects t1_programmer) - fetched only for that role, and any
// failure degrades to "card omitted" rather than failing the whole
// Dashboard load.
async function loadMileageSummary(role: AppRole, year: number, month: number): Promise<DashboardMileageSummary | null> {
  if (role !== "administrator" || !isMileageFuelSupabaseMode()) return null;
  try {
    const report = await getMonthlyMileageFuelReport({ year, month });
    return {
      distanceTotalKm: report.summary.distanceTotalKm,
      fuelTotalLiters: report.summary.fuelTotalLiters,
    };
  } catch {
    return null;
  }
}

export async function loadDashboardSnapshot(role: AppRole): Promise<DashboardSnapshot> {
  const monthRange = currentMonthRange();
  const [orders, routesResult, drivers, fleetUnits, mileage] = await Promise.all([
    listOperationalPurchaseOrders(),
    listRoutesOperational({ limit: ROUTE_FETCH_LIMIT }),
    listDrivers(),
    listFleetUnits(),
    loadMileageSummary(role, monthRange.year, monthRange.month),
  ]);

  const routeItems = routesResult.items;
  const completedRoutesThisMonth = routeItems.filter(
    (route) =>
      route.status === "completed" &&
      route.routeDate >= monthRange.startIso &&
      route.routeDate <= monthRange.endIso,
  ).length;

  return {
    pendingPurchaseOrders: orders.filter((order) => PENDING_ORDER_STATUSES.includes(order.operationalStatus)).length,
    activeRoutes: routeItems.filter((route) => ACTIVE_ROUTE_STATUSES.includes(route.status)).length,
    completedRoutesThisMonth,
    activeDrivers: drivers.filter((driver) => driver.estado === "active").length,
    activeFleetUnits: fleetUnits.filter((unit) => unit.estado === "active").length,
    routes: selectDashboardRoutes(routeItems),
    mileage,
  };
}
