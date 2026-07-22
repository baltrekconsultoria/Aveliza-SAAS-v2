/**
 * Claves de localStorage de Aveliza SaaS.
 * Estas son exactamente las claves usadas en la aplicación.
 * No renombrar ni inventar claves nuevas.
 */
export const STORAGE_KEYS = {
  CURRENT_USER: "aveliza_current_user",
  PRODUCTS: "aveliza_products_master",
  SUPPLIERS: "aveliza_suppliers_master",
  CARRIERS: "aveliza_carriers_master",
  DRIVERS_MASTER: "aveliza_drivers_master_official",
  ASSIGNMENTS: "aveliza_driver_vehicle_assignments_official",
  DRIVERS: "aveliza_drivers",
  VEHICLES: "aveliza_unidades",
  ORDERS: "aveliza_orders",
  ROUTES: "aveliza_routes",
} as const;

export type StorageKey = (typeof STORAGE_KEYS)[keyof typeof STORAGE_KEYS];
