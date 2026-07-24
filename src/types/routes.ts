export type PriceCategory = 0 | 1 | 2 | 3 | 4;

export interface RouteLoadLine {
  productId?: string;
  productName: string;
  category: string;
  requestedJabas: number;
  alreadyAssignedBeforeRoute: number;
  pendingBeforeRoute: number;
  programmedJabas: number;
  realJabas: number;
  unit: string;
  density: number;
  priceKg: number;
  selectedWeight?: number;
  selectedWeightMin?: number;
  selectedWeightMax?: number;
  observation?: string;
}

export interface Route {
  id: string;
  orderId: string;
  driverId?: string;
  driverName: string;
  truckPlate: string;
  trailerPlate: string;
  origin: string;
  loadPoint: string;
  destination: string;
  status: "Programada" | "En Movimiento" | "En Granja" | "En Carga" | "Retraso" | "Completada" | "Cancelada";
  eta: string;
  departureDate: string;
  departureTime: string;
  distanceKm: number;
  percentComplete: number;
  priceCategory: PriceCategory;
  loadLines: RouteLoadLine[];
  locked?: boolean;
  cargo?: string;
  observations?: string;
}
