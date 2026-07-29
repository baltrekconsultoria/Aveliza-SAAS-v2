export interface Carrier {
  id_transportista: string;
  nombre: string;
  estado: "Activo" | "Inactivo";
}

export interface CarrierMaster {
  supabaseId: string;
  id_transportista: string;
  nombre: string;
  activo: boolean;
}

export interface CreateCarrierInput {
  nombre: string;
  activo: boolean;
}

export interface UpdateCarrierInput {
  nombre: string;
  activo: boolean;
}
