export interface Supplier {
  id_proveedor: string;
  nombre: string;
  granja: string;
  zona: string;
  estado: "Activo" | "Inactivo";
}

/** Modelo Cloud; Supplier mantiene temporalmente el contrato legacy plano. */
export interface SupplierMaster {
  supabaseId: string;
  id_proveedor: string;
  nombre: string;
  activo: boolean;
}

export interface CreateSupplierInput {
  nombre: string;
  activo: boolean;
}

export interface UpdateSupplierInput {
  nombre: string;
  activo: boolean;
}
