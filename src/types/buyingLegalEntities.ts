/** Entidad legal Aveliza que compra/paga un Pedido; no es proveedor ni logística. */
export interface BuyingLegalEntity {
  supabaseId: string;
  code: string;
  name: string;
}
