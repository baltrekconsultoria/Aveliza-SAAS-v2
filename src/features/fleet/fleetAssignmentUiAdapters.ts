import type {
  DriverFleetAssignment,
  FleetAssignmentEndReason,
} from "../../types/fleetCloud";

export type FleetAssignmentStatus = "activa" | "temporal" | "vencida";

const STATUS_LABELS: Record<FleetAssignmentStatus, string> = {
  activa: "Activa",
  temporal: "Temporal",
  vencida: "Vencida",
};

const STATUS_CLASSES: Record<FleetAssignmentStatus, string> = {
  activa: "border-emerald-500/20 bg-emerald-500/15 text-emerald-400",
  temporal: "border-blue-500/20 bg-blue-500/15 text-blue-400",
  vencida: "border-rose-500/20 bg-rose-500/15 text-rose-400",
};

function todayIsoDate(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

// end_date === null: open-ended, ongoing. end_date in the future: still
// valid but with a defined end (Temporal). end_date today or in the past:
// Vencida — this also covers "Finalizar asignación" (which sets end_date to
// today), so the row reflects the termination immediately.
export function fleetAssignmentStatus(
  assignment: DriverFleetAssignment,
): FleetAssignmentStatus {
  if (assignment.endDate === null) return "activa";
  return assignment.endDate > todayIsoDate() ? "temporal" : "vencida";
}

export function fleetAssignmentStatusLabel(status: FleetAssignmentStatus): string {
  return STATUS_LABELS[status];
}

export function fleetAssignmentStatusClasses(status: FleetAssignmentStatus): string {
  return STATUS_CLASSES[status];
}

export function isFleetAssignmentActive(assignment: DriverFleetAssignment): boolean {
  return assignment.endDate === null;
}

export function formatAssignmentDate(value: string | null): string {
  if (!value) return "Indefinido";
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return value;
  return `${match[3]}/${match[2]}/${match[1]}`;
}

const END_REASON_LABELS: Record<FleetAssignmentEndReason, string> = {
  vacation: "Vacaciones / ausencia temporal",
  unit_change: "Cambio de unidad",
  temporary_replacement: "Reemplazo temporal",
  assignment_ended: "Fin de vínculo",
  other: "Otro",
};

export function fleetAssignmentEndReasonLabel(
  reason: FleetAssignmentEndReason | null | undefined,
): string | null {
  if (!reason) return null;
  return END_REASON_LABELS[reason] ?? null;
}

export { END_REASON_LABELS as fleetAssignmentEndReasonLabels };
export { todayIsoDate as fleetAssignmentTodayIsoDate };
