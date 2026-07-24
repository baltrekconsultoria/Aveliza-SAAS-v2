export interface ProductLine {
  productId: string;
  name: string;
  category: string;
  requested: number;
  jabas: number;
  density: number;
  selectedWeight?: number;
  selectedWeightMin: number;
  selectedWeightMax: number;
  unit: string;
  price: number;
}

export interface PurchaseOrder {
  id: string;
  date: string;
  provider: string;
  carrier: string;
  destination: string;
  status: "Parcial" | "Sin ruta" | "Programado" | "Completa" | "Borrador";
  products: ProductLine[];
  routesAsigned: string[];
  supplierId?: string;
  supplierName?: string;
  farmName?: string;
  supplierZone?: string;
}
