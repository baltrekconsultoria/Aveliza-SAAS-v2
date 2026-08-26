export interface OriginMaster {
  supabaseId: string;
  id_origen: string;
  nombre: string;
  activo: boolean;
}

export interface CreateOriginInput {
  nombre: string;
  activo: boolean;
}

export interface UpdateOriginInput {
  nombre: string;
  activo: boolean;
}
