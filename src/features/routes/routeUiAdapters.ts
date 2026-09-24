import type {
  RouteAllocationWarning,
  RouteOperationalStatus,
  RouteVehicleType,
} from "../../types/routesCloud";

const VEHICLE_TYPE_LABELS: Record<RouteVehicleType, string> = {
  truck: "Camión",
  tractor: "Tracto",
};

export function routeVehicleTypeLabel(
  vehicleType: RouteVehicleType | string | null,
): string {
  if (!vehicleType) return "—";
  return (
    VEHICLE_TYPE_LABELS[vehicleType as RouteVehicleType] ?? vehicleType
  );
}

const STATUS_LABELS: Record<RouteOperationalStatus, string> = {
  scheduled: "Programada",
  moving: "En traslado",
  at_farm: "En granja",
  loading: "Cargando",
  completed: "Completada",
  cancelled: "Cancelada",
  annulled: "Anulada",
};

const EVENT_TYPE_LABELS: Record<string, string> = {
  created: "Creación",
  updated: "Actualización",
  started: "Salida de origen",
  arrived_at_farm: "Llegada a granja",
  loading_started: "Inicio de carga",
  loading_finished_and_departed: "Salida de granja",
  completed: "Llegada a destino",
  cancelled: "Cancelación",
  annulled: "Anulación",
};

export function routeStatusLabel(status: RouteOperationalStatus): string {
  return STATUS_LABELS[status];
}

export function driverRouteStatusLabel(
  status: RouteOperationalStatus,
  departedFarmAt: string | null,
): string {
  if (status === "moving") {
    return departedFarmAt ? "En ruta a destino" : "En ruta a granja";
  }
  return routeStatusLabel(status);
}

export function routeEventTypeLabel(eventType: string): string {
  return EVENT_TYPE_LABELS[eventType] ?? eventType;
}

export function formatRouteDate(value: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return value;
  return `${match[3]}/${match[2]}/${match[1]}`;
}

export function formatRouteTimestamp(value: string | null): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("es-PE", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatCrateCapacity(
  assignedTotal: number,
  capacity: number | null,
): string {
  if (capacity === null) return `${assignedTotal} jabas`;
  return `${assignedTotal} / ${capacity} jabas`;
}

export function formatWeightKg(value: number | null): string {
  if (value === null) return "—";
  return `${value.toFixed(3)} kg`;
}

export function formatPricePerKg(value: number): string {
  return `S/ ${value.toFixed(4)}`;
}

export function formatDistanceKm(value: number | null): string {
  if (value === null) return "—";
  return `${value.toFixed(2)} km`;
}

export function formatMinutes(value: number | null): string {
  if (value === null) return "—";
  return `${value} min`;
}

export function displayOrDash(value: string | null): string {
  return value && value.trim().length > 0 ? value : "—";
}

export const PRICE_CATEGORIES = [0, 1, 2, 3, 4, 5] as const;
export type PriceCategory = (typeof PRICE_CATEGORIES)[number];

export function isPriceCategory(value: unknown): value is PriceCategory {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 5;
}

export function priceCategoryLabel(value: number): string {
  if (!isPriceCategory(value)) return "Categoría no válida";
  return value === 5 ? "Categoría B" : `Categoría ${value}`;
}

export function formatMaxPayloadKg(value: number): string {
  return `${value.toLocaleString("es-PE")} kg`;
}

export function allocationWarningMessage(
  warning: RouteAllocationWarning,
): string {
  if (warning.code === "route.overallocation") {
    const excess = warning.excess_crates;
    return `Una línea supera lo pedido en ${typeof excess === "number" ? excess : "?"} jabas.`;
  }
  if (warning.code === "route.trailer_capacity_exceeded") {
    const excess = warning.excess_crates;
    return `Las jabas asignadas superan la capacidad del trailer en ${typeof excess === "number" ? excess : "?"} jabas.`;
  }
  if (warning.code === "route.crate_capacity_exceeded") {
    const excess = warning.excess_crates;
    return `Las jabas asignadas superan la capacidad efectiva del vehículo en ${typeof excess === "number" ? excess : "?"} jabas.`;
  }
  if (warning.code === "route.weight_capacity_exceeded") {
    const excess = warning.excess_kg;
    return `El peso planificado supera la capacidad efectiva del vehículo en ${typeof excess === "number" ? excess.toFixed(2) : "?"} kg.`;
  }
  return warning.code;
}
