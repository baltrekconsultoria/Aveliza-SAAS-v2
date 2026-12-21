// Estado comercial del pedido (columna Estado_venta de SharePoint). Es información de referencia: la asignación logística T2 no exige que el
// vendedor lo haya confirmado. Solo los pedidos anulados o cancelados quedan fuera. No se confunde con la verificación técnica de p07
// (pedido completo y autorizado) ni con la confirmación logística del camión.

export type CommercialKind = 'confirmed' | 'presale' | 'pending' | 'voided' | 'other' | 'unknown';

const plain = (value: string) => value.normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase();

export function commercialKind(status: string | null | undefined): CommercialKind {
  const text = typeof status === 'string' ? plain(status) : '';
  if (!text) return 'unknown';
  if (/anul|cancel/.test(text)) return 'voided';
  if (text === 'confirmado') return 'confirmed';
  if (/pre-?\s?venta/.test(text)) return 'presale';
  if (/pendiente|por confirmar|sin confirmar|no confirmado/.test(text)) return 'pending';
  return 'other';
}

/** Se puede asignar todo pedido salvo los anulados o cancelados. */
export const isAssignableStatus = (status: string | null | undefined) => commercialKind(status) !== 'voided';
/** Pedido que aún no tiene la confirmación comercial del vendedor (se asigna igual; se muestra como referencia). */
export const isUnconfirmedStatus = (status: string | null | undefined) => commercialKind(status) !== 'confirmed' && commercialKind(status) !== 'voided';
export const statusLabel = (status: string | null | undefined) => (typeof status === 'string' && status.trim() ? status.trim().slice(0, 30) : 'no informado');
