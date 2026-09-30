/** Normalizes product labels used exclusively for their visual priority. */
export function normalizeProductPriorityName(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ");
}

export function productPriority(productName: string): number {
  const normalizedName = normalizeProductPriorityName(productName);
  if (normalizedName === "pollo macho") return 0;
  if (normalizedName === "pollo hembra") return 1;
  if (normalizedName === "gallina roja") return 2;
  if (normalizedName.startsWith("gallina")) return 3;
  if (normalizedName.startsWith("pavo")) return 4;
  return 5;
}

/**
 * Returns a stable, priority-sorted copy. The received collection and its
 * members are never mutated, so callers can safely retain backend/state order.
 */
export function sortByProductPriority<T>(
  items: readonly T[],
  getProductName: (item: T) => string,
): T[] {
  return items
    .map((item, index) => ({ item, index, priority: productPriority(getProductName(item)) }))
    .sort((left, right) => left.priority - right.priority || left.index - right.index)
    .map(({ item }) => item);
}
