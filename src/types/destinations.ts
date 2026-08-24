export interface DestinationMaster {
  supabaseId: string;
  id_destino: string;
  nombre: string;
  activo: boolean;
}

export interface CreateDestinationInput {
  nombre: string;
  activo: boolean;
}

export interface UpdateDestinationInput {
  nombre: string;
  activo: boolean;
}
