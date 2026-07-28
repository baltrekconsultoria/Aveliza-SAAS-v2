export interface ProductMaster {
  /** UUID técnico de Supabase; id_producto mantiene el código legacy visible. */
  supabaseId?: string;
  id_producto: string;
  producto: string;
  descripcion: string;
  pesoMin: number;
  pesoMax: number;
  activo: boolean;
}
