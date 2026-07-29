export interface FarmMaster {
  supabaseId: string;
  supplierSupabaseId: string;
  id_granja: string;
  nombre: string;
  zona: string;
  activo: boolean;
}

export interface CreateFarmInput {
  supplierSupabaseId: string;
  nombre: string;
  zona: string;
  activo: boolean;
}

export interface UpdateFarmInput {
  nombre: string;
  zona: string;
  activo: boolean;
}
