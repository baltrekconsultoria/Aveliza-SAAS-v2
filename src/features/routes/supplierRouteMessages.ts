import { sortByProductPriority } from "../products/productPriorityOrder";

/** A route enriched only in memory for the supplier-message workflow. */
export interface SupplierOrdinalRoute {
  supabaseId: string;
  supplierId: string;
  supplierName: string;
  departureOrder: number;
  fleetUnitPlate: string | null;
  farmName: string;
  supplierOrdinal: number;
}

export interface SupplierRouteMessageLine {
  productName: string;
  assignedCrates: number;
  birdsPerCrate: number;
}

export interface SupplierRouteMessageData {
  routeId: string;
  supplierOrdinal: number;
  supplierName: string | null;
  origin: string | null;
  destination: string | null;
  assignedCratesTotal: number | null;
  fleetUnitPlate: string | null;
  trailerPlate: string | null;
  carrierName: string | null;
  driverName: string | null;
  farmName: string | null;
  farmZone: string | null;
  purchasingCompanyName: string | null;
  lines: readonly SupplierRouteMessageLine[];
}

export interface SupplierRouteMessageValidation {
  valid: boolean;
  missing: string[];
}

export interface SupplierRouteGroup {
  supplierId: string;
  supplierName: string;
  routes: SupplierOrdinalRoute[];
}

type OrdinalInput = Omit<SupplierOrdinalRoute, "supplierOrdinal">;

/**
 * Assigns the provider-facing ordinal before any user selection is applied.
 * It intentionally creates new objects and uses original position as a
 * defensive stable tie-breaker for malformed duplicate departure orders.
 */
export function assignSupplierOrdinals<T extends OrdinalInput>(
  routes: readonly T[],
): Array<T & { supplierOrdinal: number }> {
  const positionsBySupplier = new Map<string, number>();
  return routes
    .map((route, index) => ({ route, index }))
    .sort(
      (left, right) =>
        left.route.departureOrder - right.route.departureOrder ||
        left.index - right.index,
    )
    .map(({ route }) => {
      const supplierOrdinal = (positionsBySupplier.get(route.supplierId) ?? 0) + 1;
      positionsBySupplier.set(route.supplierId, supplierOrdinal);
      return { ...route, supplierOrdinal };
    });
}

/** Groups already ordinalized routes without changing their order or input. */
export function groupRoutesBySupplier(
  routes: readonly SupplierOrdinalRoute[],
): SupplierRouteGroup[] {
  const groups = new Map<string, SupplierRouteGroup>();
  for (const route of routes) {
    const current = groups.get(route.supplierId);
    if (current) current.routes.push(route);
    else {
      groups.set(route.supplierId, {
        supplierId: route.supplierId,
        supplierName: route.supplierName,
        routes: [route],
      });
    }
  }
  return [...groups.values()];
}

function hasText(value: string | null): boolean {
  return Boolean(value?.trim());
}

function isValidPositiveNumber(value: number): boolean {
  return Number.isFinite(value) && value > 0;
}

function isValidNonNegativeNumber(value: number): boolean {
  return Number.isFinite(value) && value >= 0;
}

/** Reports every required field so an incomplete message is never generated. */
export function validateSupplierRouteMessageData(
  data: SupplierRouteMessageData,
): SupplierRouteMessageValidation {
  const missing: string[] = [];
  const requiredText: Array<[string, string | null]> = [
    ["Proveedor", data.supplierName],
    ["Origen", data.origin],
    ["Destino", data.destination],
    ["Unidad", data.fleetUnitPlate],
    ["Transportista", data.carrierName],
    ["Chofer", data.driverName],
    ["Granja", data.farmName],
    ["Zona", data.farmZone],
    ["Empresa compradora", data.purchasingCompanyName],
  ];
  for (const [label, value] of requiredText) {
    if (!hasText(value)) missing.push(label);
  }
  if (!isValidPositiveNumber(data.assignedCratesTotal ?? Number.NaN)) {
    missing.push("Total de jabas");
  }
  if (data.lines.length === 0) missing.push("Productos");
  data.lines.forEach((line, index) => {
    const label = `Producto ${index + 1}`;
    if (!line.productName.trim()) missing.push(`${label}: nombre`);
    if (!isValidNonNegativeNumber(line.assignedCrates)) {
      missing.push(`${label}: jabas`);
    }
    if (!isValidPositiveNumber(line.birdsPerCrate)) {
      missing.push(`${label}: aves por jaba`);
    }
  });
  return { valid: missing.length === 0, missing };
}

/** Formats one route with the approved provider-facing Word structure. */
function formatRouteBody(data: SupplierRouteMessageData): string {
  const validation = validateSupplierRouteMessageData(data);
  if (!validation.valid) {
    throw new Error(`No se puede generar el mensaje. Falta: ${validation.missing.join(", ")}.`);
  }
  const lines = sortByProductPriority(data.lines, (line) => line.productName)
    .map(
      (line) =>
        `${line.productName.trim()} - ${line.assignedCrates}*${line.birdsPerCrate} = ${line.assignedCrates * line.birdsPerCrate}`,
    )
    .join("\n");
  return [
    `${data.origin!.trim()} - ${data.destination!.trim()}`,
    "",
    `${String(data.supplierOrdinal).padStart(2, "0")} - ${data.assignedCratesTotal} - ${data.fleetUnitPlate!.trim()}`,
    `/// ${hasText(data.trailerPlate) ? data.trailerPlate.trim() : "NA"}`,
    `(${data.carrierName!.trim()})`,
    `- ${data.driverName!.trim()}`,
    `- ${data.farmName!.trim()}`,
    `-- ${data.farmZone!.trim()}`,
    `- ${data.purchasingCompanyName!.trim()}`,
    "",
    lines,
  ].join("\n");
}

export function formatSupplierRouteMessage(data: SupplierRouteMessageData): string {
  return `${data.supplierName?.trim() ?? ""}\n\n${formatRouteBody(data)}`;
}

export function formatSupplierRouteMessages(
  routes: readonly SupplierRouteMessageData[],
): string {
  const sorted = [...routes].sort(
    (left, right) => left.supplierOrdinal - right.supplierOrdinal,
  );
  if (sorted.length === 0) return "";
  return [
    sorted[0].supplierName?.trim() ?? "",
    "",
    sorted.map(formatRouteBody).join("\n\n────────────────────\n\n"),
  ].join("\n");
}
