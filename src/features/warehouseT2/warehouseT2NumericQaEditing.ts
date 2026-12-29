export type WarehouseT2NumericQaField = "cantidadJabas" | "taraUnitaria" | "avesPorJaba" | "avesReales";

export const warehouseT2NumericQaFields: ReadonlyArray<{ id: WarehouseT2NumericQaField; label: string; allowsDecimal: boolean }> = [
  { id: "cantidadJabas", label: "Jabas", allowsDecimal: false },
  { id: "taraUnitaria", label: "Tara kg", allowsDecimal: true },
  { id: "avesPorJaba", label: "Aves/jaba", allowsDecimal: false },
  { id: "avesReales", label: "Aves reales", allowsDecimal: false },
];

/** Keeps the touch keypad's transient buffer local until explicit confirmation. */
export function appendWarehouseT2NumericQaBuffer(buffer: string, key: string, replaceCurrentValue: boolean): string {
  return `${replaceCurrentValue ? "" : buffer}${key === "," ? "." : key}`;
}

export function eraseWarehouseT2NumericQaBuffer(buffer: string): string {
  return buffer.slice(0, -1);
}

/** Validates the local touch-editor buffer before it reaches a QA session callback. */
export function validateWarehouseT2NumericQaInput(field: WarehouseT2NumericQaField, buffer: string): string | null {
  if (buffer.length === 0) return "Ingrese un valor antes de confirmar.";
  const descriptor = warehouseT2NumericQaFields.find((candidate) => candidate.id === field);
  const format = descriptor?.allowsDecimal ? /^\d+(?:\.\d+)?$/ : /^\d+$/;
  if (!format.test(buffer)) return descriptor?.allowsDecimal ? "Use un decimal no negativo completo." : "Use un entero no negativo.";
  const value = Number(buffer);
  if (field === "cantidadJabas" && (!Number.isInteger(value) || value < 1 || value > 10)) return "Máximo provisional QA: 10 jabas";
  return Number.isFinite(value) && value >= 0 ? null : "Ingrese un número finito no negativo.";
}

/**
 * Small, framework-free contract for the HMI numeric editor.  Values remain
 * outside this session until an explicit, valid confirmation is requested.
 */
export type WarehouseT2NumericQaEditSession = Readonly<{ field: WarehouseT2NumericQaField | null; buffer: string }>;

export const idleWarehouseT2NumericQaEditSession = (): WarehouseT2NumericQaEditSession => ({ field: null, buffer: "" });

export function beginWarehouseT2NumericQaEdit(field: WarehouseT2NumericQaField, currentValue: number): WarehouseT2NumericQaEditSession {
  return { field, buffer: String(currentValue) };
}

export function cancelWarehouseT2NumericQaEdit(): WarehouseT2NumericQaEditSession {
  return idleWarehouseT2NumericQaEditSession();
}

export function confirmWarehouseT2NumericQaEdit(session: WarehouseT2NumericQaEditSession):
  | { ok: true; field: WarehouseT2NumericQaField; value: string }
  | { ok: false; error: string } {
  if (!session.field) return { ok: false, error: "Seleccione un campo antes de confirmar." };
  const error = validateWarehouseT2NumericQaInput(session.field, session.buffer);
  return error ? { ok: false, error } : { ok: true, field: session.field, value: session.buffer };
}
