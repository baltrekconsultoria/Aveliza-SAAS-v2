// Referential master data: set once on the Granja, independent of any single
// Route. Never copied automatically onto a Route's own estimated_to_farm_
// minutes/distance_km — see docs/CLIENT_OBSERVATIONS_DECISIONS.md-style
// checkpoint notes for FARM-GEOLOCATION.
export interface FarmTravelReference {
  latitude: number | null;
  longitude: number | null;
  estimatedOutboundMinutes: number | null;
  estimatedReturnMinutes: number | null;
  outboundDistanceKm: number | null;
  returnDistanceKm: number | null;
}

export interface FarmMaster extends FarmTravelReference {
  supabaseId: string;
  supplierSupabaseId: string;
  id_granja: string;
  nombre: string;
  zona: string;
  activo: boolean;
}

export interface CreateFarmInput extends Partial<FarmTravelReference> {
  supplierSupabaseId: string;
  nombre: string;
  zona: string;
  activo: boolean;
}

export interface UpdateFarmInput extends FarmTravelReference {
  nombre: string;
  zona: string;
  activo: boolean;
}
