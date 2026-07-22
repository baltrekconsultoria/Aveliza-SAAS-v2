/**
 * Helpers genéricos y seguros para leer/escribir/eliminar datos de localStorage.
 * - Maneja JSON inválido sin lanzar errores.
 * - Acepta un fallback por tipo.
 * - Mantiene compatibilidad total con los datos existentes.
 * - No renombra ni migra claves.
 */

export function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function writeStorage<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (error) {
    console.error(`[Aveliza] Error al guardar en localStorage [${key}]:`, error);
  }
}

export function removeStorage(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch (error) {
    console.error(`[Aveliza] Error al eliminar localStorage [${key}]:`, error);
  }
}
