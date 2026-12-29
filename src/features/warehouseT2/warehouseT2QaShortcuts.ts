/** Ephemeral QA-only product shortcut catalog. It is deliberately unrelated to crate types or tare. */
export interface WarehouseT2QaProduct {
  code: string;
  description: string;
}

export interface WarehouseT2QaShortcut {
  id: string;
  code: string;
  product: WarehouseT2QaProduct;
  birdsPerCrate: number;
  active: boolean;
}

export interface WarehouseT2QaShortcutDraft {
  code: string;
  product: WarehouseT2QaProduct;
  birdsPerCrate: number;
}

const initialShortcut = (id: string, productCode: string, description: string, birdsPerCrate: number): WarehouseT2QaShortcut => Object.freeze({ id: `qa-shortcut-${id}`, code: `${productCode}${birdsPerCrate}`, product: Object.freeze({ code: productCode, description }), birdsPerCrate, active: true });
export const initialWarehouseT2QaShortcuts: readonly WarehouseT2QaShortcut[] = Object.freeze([
  initialShortcut("m6", "M", "Macho", 6), initialShortcut("m7", "M", "Macho", 7), initialShortcut("m8", "M", "Macho", 8),
  initialShortcut("h7", "H", "Hembra", 7), initialShortcut("h8", "H", "Hembra", 8), initialShortcut("h9", "H", "Hembra", 9),
  initialShortcut("r10", "R", "Gallina Roja", 10), initialShortcut("d6", "D", "Gallina Doble", 6),
]);

const normalized = (value: string) => value.trim().toLocaleUpperCase();

export function findWarehouseT2QaShortcutDuplicate(catalog: readonly WarehouseT2QaShortcut[], code: string, excludingId?: string): WarehouseT2QaShortcut | undefined {
  const expected = normalized(code);
  return catalog.find((shortcut) => shortcut.id !== excludingId && normalized(shortcut.code) === expected);
}

export function validateWarehouseT2QaShortcut(draft: WarehouseT2QaShortcutDraft, catalog: readonly WarehouseT2QaShortcut[], excludingId?: string): string[] {
  const errors: string[] = [];
  if (!draft.code.trim()) errors.push("El código es obligatorio.");
  if (draft.code.trim() && findWarehouseT2QaShortcutDuplicate(catalog, draft.code, excludingId)) errors.push("El código ya existe.");
  if (!Number.isFinite(draft.birdsPerCrate) || !Number.isInteger(draft.birdsPerCrate) || draft.birdsPerCrate <= 0) errors.push("Aves/jaba debe ser un entero positivo y finito.");
  if (!draft.product.code.trim() || !draft.product.description.trim()) errors.push("El producto requiere código y descripción.");
  return errors;
}

function result(catalog: readonly WarehouseT2QaShortcut[], draft: WarehouseT2QaShortcutDraft, id: string, active: boolean, excludingId?: string) {
  const errors = validateWarehouseT2QaShortcut(draft, catalog, excludingId);
  if (errors.length) return { catalog, errors };
  const shortcut: WarehouseT2QaShortcut = { id, code: draft.code.trim(), product: { code: draft.product.code.trim(), description: draft.product.description.trim() }, birdsPerCrate: draft.birdsPerCrate, active };
  return { catalog: excludingId ? catalog.map((item) => item.id === excludingId ? shortcut : item) : [...catalog, shortcut], errors };
}

export function createWarehouseT2QaShortcut(catalog: readonly WarehouseT2QaShortcut[], draft: WarehouseT2QaShortcutDraft, id: string) { return result(catalog, draft, id, true); }
export function editWarehouseT2QaShortcut(catalog: readonly WarehouseT2QaShortcut[], id: string, draft: WarehouseT2QaShortcutDraft) {
  const existing = catalog.find((item) => item.id === id);
  return existing ? result(catalog, draft, id, existing.active, id) : { catalog, errors: ["Atajo no encontrado."] };
}
export function setWarehouseT2QaShortcutActive(catalog: readonly WarehouseT2QaShortcut[], id: string, active: boolean): readonly WarehouseT2QaShortcut[] { return catalog.map((item) => item.id === id ? { ...item, active } : item); }
export const listActiveWarehouseT2QaShortcuts = (catalog: readonly WarehouseT2QaShortcut[]) => catalog.filter((item) => item.active);
export function applyWarehouseT2QaShortcut(shortcut: WarehouseT2QaShortcut, crateCount: number) { return { birdsPerCrate: shortcut.birdsPerCrate, actualBirds: crateCount * shortcut.birdsPerCrate }; }
