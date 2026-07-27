import { Route, RouteLoadLine, ProductMaster, DriverAssignment, AppRole } from "../types";

export function getRouteTotalProgrammed(route: Route): number {
  if (!route.loadLines || !Array.isArray(route.loadLines)) return 0;
  return route.loadLines.reduce((sum, line) => sum + (line.programmedJabas || 0), 0);
}

export function getRouteTotalReal(route: Route): number {
  if (!route.loadLines || !Array.isArray(route.loadLines)) return 0;
  return route.loadLines.reduce((sum, line) => sum + (line.realJabas || 0), 0);
}

export function getRouteDifference(route: Route): number {
  return getRouteTotalReal(route) - getRouteTotalProgrammed(route);
}

export function isRouteLocked(route: Route): boolean {
  return !!route.locked || route.status === "Completada" || route.status === "Cancelada";
}

export function normalizeRoutes(rawRoutes: any[]): Route[] {
  if (!Array.isArray(rawRoutes)) return [];
  return rawRoutes.map((r) => {
    const status =
      r.status === "Programada" ||
      r.status === "En Movimiento" ||
      r.status === "En Granja" ||
      r.status === "En Carga" ||
      r.status === "Retraso" ||
      r.status === "Completada" ||
      r.status === "Cancelada"
        ? r.status
        : "Programada";

    const locked = r.locked !== undefined ? r.locked : status === "Completada" || status === "Cancelada";

    const loadLines: RouteLoadLine[] =
      Array.isArray(r.loadLines) && r.loadLines.length > 0
        ? r.loadLines
        : [
            {
              productName: "Pollo Hembra",
              category: "Pollo",
              requestedJabas: 40,
              alreadyAssignedBeforeRoute: 0,
              pendingBeforeRoute: 40,
              programmedJabas: 40,
              realJabas: 40,
              unit: "Jabas",
              density: 0.85,
              priceKg: 1.2,
            },
          ];

    const totalProgrammed = loadLines.reduce((sum, line) => sum + (line.programmedJabas || 0), 0);
    const cargo = r.cargo || `${loadLines.length} productos / ${totalProgrammed} Jabas`;

    return {
      id: r.id || "RT-NEW",
      orderId: r.orderId || "PED-UNKNOWN",
      driverId: r.driverId,
      driverName: r.driverName || "Sin asignar",
      truckPlate: r.truckPlate || "Sin placa",
      trailerPlate: r.trailerPlate || "Sin acoplado",
      origin: r.origin || "Planta Lurín",
      loadPoint: r.loadPoint || r.origin || "Granja Esperanza",
      destination: r.destination || "Planta Norte",
      status: status as Route["status"],
      eta: r.eta || "12:00 PM",
      departureDate: r.departureDate || "2026-07-15",
      departureTime: r.departureTime || "08:00",
      distanceKm: typeof r.distanceKm === "number" ? r.distanceKm : 100,
      percentComplete: typeof r.percentComplete === "number" ? r.percentComplete : 0,
      priceCategory:
        r.priceCategory === 0 || r.priceCategory === 1 || r.priceCategory === 2 || r.priceCategory === 3 || r.priceCategory === 4
          ? r.priceCategory
          : 0,
      loadLines,
      locked,
      cargo,
    };
  });
}

export function normalizeRouteDriverReferences(rawRoutes: any[], drivers: DriverAssignment[]): any[] {
  if (!Array.isArray(rawRoutes)) return [];
  return rawRoutes.map((r) => {
    let driverId = r.driverId;
    let driverName = r.driverName || "Sin asignar";
    let truckPlate = r.truckPlate || "Sin placa";
    let trailerPlate = r.trailerPlate || "Sin acoplado";

    if (!driverId && r.driverName) {
      const foundDrv = drivers.find((d) => d.name.toLowerCase().trim() === r.driverName.toLowerCase().trim());
      if (foundDrv) {
        driverId = foundDrv.id;
      }
    }

    if (r.status === "Programada" && driverId) {
      const foundDrv = drivers.find((d) => d.id === driverId);
      if (foundDrv) {
        driverName = foundDrv.name;
        if (!truckPlate || truckPlate === "Sin placa" || truckPlate === "Sin unidad") {
          truckPlate = foundDrv.truck;
        }
        if (!trailerPlate || trailerPlate === "Sin acoplado" || trailerPlate === "Sin carreta") {
          trailerPlate = foundDrv.trailer;
        }
      }
    }

    return {
      ...r,
      driverId,
      driverName,
      truckPlate,
      trailerPlate,
    };
  });
}

export function normalizeRouteProductReferences(rawRoutes: any[], productCatalog: ProductMaster[]): any[] {
  if (!Array.isArray(rawRoutes)) return [];
  return rawRoutes.map((r) => {
    const loadLines = Array.isArray(r.loadLines)
      ? r.loadLines.map((line: any) => {
          const name = line.productName || "Desconocido";
          const found = productCatalog.find((p) => p.producto.toLowerCase() === name.toLowerCase());

          let productId = line.productId || line.id_producto || "";
          if (!productId) {
            if (found) {
              productId = found.id_producto;
            } else {
              productId = `LEGACY-${String(Math.random()).slice(2, 5)}`;
            }
          }

          return {
            ...line,
            productId: productId,
            productName: name,
            category: line.category || (found ? "Vivo" : "Legacy"),
          };
        })
      : [];

    return {
      ...r,
      loadLines,
    };
  });
}

// TODO: La solución productiva utilizará drivers.profile_id,
//       routes.driver_id y RLS por auth.uid() — este filtrado
//       por nombre es temporal y exclusivo del entorno mock.
/**
 * Devuelve las rutas visibles para un chofer en el entorno mock (localStorage).
 * Comportamiento fail-closed: cualquier condición dudosa devuelve lista vacía.
 * No usa includes(); requiere coincidencia exacta (normalizada por espacios y
 * mayúsculas) entre el nombre del usuario y route.driverName.
 */
export function getVisibleRoutesForMockDriver(
  routes: Route[],
  driverName: string | null | undefined,
  role: AppRole | null | undefined,
): Route[] {
  if (role !== "driver") return [];
  if (!Array.isArray(routes)) return [];

  const normalizedName = (driverName ?? "").trim().toLowerCase();
  if (normalizedName === "") return [];

  return routes.filter((r) => {
    const routeDriverName = (r.driverName ?? "").trim().toLowerCase();
    return routeDriverName !== "" && routeDriverName === normalizedName;
  });
}
