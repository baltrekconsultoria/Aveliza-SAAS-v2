// Lectura de las densidades de compra de la jornada, sin dependencias de React ni de Supabase para poder probarla con respuestas simuladas.
// Un pedido se registra una sola vez por carga; solo los que el servidor devuelve en `failed` se reintentan, una vez y respetando Retry-After.

export type DensityRow = { orderId: string; lineId: string; densities: readonly number[] };
export type RecordReply = { failed: readonly string[]; retryAfterS?: number | null };
export type DensityPorts = {
  /** Pide al servidor que registre los pedidos. Debe devolver en `failed` los que no pudo leer; ante error de red o respuesta ilegible, todos. */
  record: (day: string, ids: readonly string[]) => Promise<RecordReply>;
  /** Lee las densidades ya registradas. null = no se pudo consultar. */
  read: (day: string, ids: readonly string[]) => Promise<readonly DensityRow[] | null>;
  sleep: (ms: number) => Promise<void>;
  /** false cuando la jornada o la sesión cambió: la respuesta ya no debe aplicarse. */
  current: () => boolean;
};
export type DensityOutcome = { rows: readonly DensityRow[]; failed: readonly string[]; retried: readonly string[] };

export const DENSITY_BATCH = 40;
export const DENSITY_RETRY_BASE_MS = 3000;
export const DENSITY_RETRY_MAX_WAIT_MS = 60000;

/**
 * Estado de una línea de unidades que necesita densidad:
 * - valid: una sola densidad en las compras de la jornada.
 * - ambiguous: varias densidades; no se asigna hasta resolverlo.
 * - unavailable: se consultó y la compra no la informa.
 * - failed / pending: la consulta falló o aún no terminó; NO es ausencia de densidad y la línea sigue bloqueada.
 */
export type DensityStatus = 'valid' | 'ambiguous' | 'unavailable' | 'pending' | 'failed';
export function densityStatus(found: readonly number[] | undefined, orderFailed: boolean): DensityStatus {
  if (found) return found.length === 1 ? 'valid' : found.length === 0 ? 'unavailable' : 'ambiguous';
  return orderFailed ? 'failed' : 'pending';
}

const chunks = <T,>(items: readonly T[]) => Array.from({ length: Math.ceil(items.length / DENSITY_BATCH) }, (_, i) => items.slice(i * DENSITY_BATCH, (i + 1) * DENSITY_BATCH));

async function recordAll(ports: DensityPorts, day: string, ids: readonly string[]): Promise<{ failed: string[]; wait: number | null } | null> {
  const failed: string[] = [];
  let wait: number | null = null;
  for (const batch of chunks(ids)) {
    const reply = await ports.record(day, batch).catch((): RecordReply => ({ failed: batch }));
    if (!ports.current()) return null;
    const bad = new Set(reply.failed.filter(id => batch.includes(id)));
    failed.push(...bad);
    if (bad.size && typeof reply.retryAfterS === 'number' && Number.isFinite(reply.retryAfterS) && reply.retryAfterS > 0) wait = Math.max(wait ?? 0, reply.retryAfterS * 1000);
  }
  return { failed, wait };
}

export type DensityProgress = { rows: readonly DensityRow[]; resolved: readonly string[]; failed: readonly string[]; final: boolean };

/** Una pasada: registra, y lee solo lo que se registró. Lo que no se pudo registrar ni leer queda en `failed`. */
async function pass(ports: DensityPorts, day: string, ids: readonly string[]): Promise<{ rows: readonly DensityRow[]; resolved: string[]; failed: string[]; wait: number | null } | null> {
  const recorded = await recordAll(ports, day, ids);
  if (!recorded) return null;
  const lost = new Set(recorded.failed);
  const readable = ids.filter(id => !lost.has(id));
  if (!readable.length) return { rows: [], resolved: [], failed: [...lost], wait: recorded.wait };
  const read = await ports.read(day, readable);
  if (!ports.current()) return null;
  if (read === null) return { rows: [], resolved: [], failed: [...ids], wait: recorded.wait };
  return { rows: read, resolved: readable, failed: [...lost], wait: recorded.wait };
}

/** Devuelve null si la jornada cambió durante la carga (nada debe aplicarse). `onProgress` entrega cada pasada en cuanto termina,
 *  de modo que los pedidos resueltos no esperan el reintento de los demás. */
export async function loadDensities(ports: DensityPorts, day: string, ids: readonly string[], onProgress?: (progress: DensityProgress) => void): Promise<DensityOutcome | null> {
  const unique = [...new Set(ids)];
  if (!unique.length) return { rows: [], failed: [], retried: [] };
  const first = await pass(ports, day, unique);
  if (!first) return null;
  // Un solo reintento, solo de los afectados. Si Microsoft pide esperar más de lo tolerable, se deja como fallo temporal.
  const wait = first.wait ?? DENSITY_RETRY_BASE_MS;
  const retry = first.failed.length > 0 && wait <= DENSITY_RETRY_MAX_WAIT_MS;
  onProgress?.({ rows: first.rows, resolved: first.resolved, failed: retry ? [] : first.failed, final: !retry });
  if (!retry) return { rows: first.rows, failed: first.failed, retried: [] };
  await ports.sleep(wait);
  if (!ports.current()) return null;
  const second = await pass(ports, day, first.failed);
  if (!second) return null;
  onProgress?.({ rows: second.rows, resolved: second.resolved, failed: second.failed, final: true });
  return { rows: [...first.rows, ...second.rows], failed: second.failed, retried: first.failed };
}
