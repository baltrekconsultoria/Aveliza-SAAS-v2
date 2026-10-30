import type { MileageFuelReportDetailRow } from "../../types/mileageFuel";

const CSV_DELIMITER = ";";
const FORMULA_PREFIX = /^\s*[=+\-@]/;

export const MILEAGE_FUEL_REPORT_CSV_HEADERS = [
  "Fecha",
  "Vehículo",
  "Código vehículo",
  "Chofer",
  "Rutas",
  "Tipo recorrido",
  "Odómetro actual km",
  "Odómetro anterior km",
  "Recorrido km",
  "Consumo",
  "Unidad",
  "Consumo litros",
  "Rendimiento km/L",
] as const;

const TRIP_DIRECTION_LABELS: Record<string, string> = {
  outbound: "Sólo ida",
  return: "Sólo vuelta",
  round_trip: "Ida y vuelta",
};

function decimal(value: number | null, fractionDigits: number): string {
  return value === null ? "" : value.toFixed(fractionDigits);
}

function escapeCsvCell(value: string, protectFormula = false): string {
  const safeValue = protectFormula && FORMULA_PREFIX.test(value) ? `'${value}` : value;
  return `"${safeValue.replaceAll('"', '""')}"`;
}

function detailToCsvCells(row: MileageFuelReportDetailRow): string[] {
  return [
    row.logDate,
    row.fleetUnitPlate,
    row.fleetUnitCode,
    row.driverName,
    row.routes.map((route) => route.routeCode).join(", "),
    row.tripDirection ? (TRIP_DIRECTION_LABELS[row.tripDirection] ?? row.tripDirection) : "",
    decimal(row.odometerKm, 1),
    decimal(row.previousOdometerKm, 1),
    decimal(row.distanceKm, 1),
    decimal(row.fuelQuantity, 2),
    row.fuelUnit === "gallon" ? "galón" : "litro",
    decimal(row.fuelQuantityLiters, 2),
    decimal(row.efficiencyKmPerLiter, 2),
  ];
}

export function buildMileageFuelReportCsv(details: MileageFuelReportDetailRow[]): string {
  const header = MILEAGE_FUEL_REPORT_CSV_HEADERS.map((headerCell) => escapeCsvCell(headerCell)).join(CSV_DELIMITER);
  const rows = details.map((row) =>
    detailToCsvCells(row)
      .map((cell, index) => escapeCsvCell(cell, index <= 5))
      .join(CSV_DELIMITER),
  );
  return `\uFEFF${[header, ...rows].join("\r\n")}\r\n`;
}

function filenamePart(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .toLowerCase()
    .slice(0, 48) || "todos";
}

export function mileageFuelReportCsvFilename({
  year,
  month,
  vehicle,
  driver,
}: {
  year: number;
  month: number | null;
  vehicle: string;
  driver: string;
}): string {
  const monthPart = month === null ? "todos-los-meses" : `mes-${String(month).padStart(2, "0")}`;
  return `reporte-kilometraje-combustible-${year}-${monthPart}-vehiculo-${filenamePart(vehicle)}-chofer-${filenamePart(driver)}.csv`;
}
