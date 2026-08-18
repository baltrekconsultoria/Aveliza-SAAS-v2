// Shared by RouteDetail (administrator/t1_programmer, no notes) and
// DriverRouteDetail (Driver, with notes) - both are built from the same
// backend helper, public.farm_reference_summary(). Never financial.
export interface FarmDriverNote {
  id: string;
  driverName: string;
  note: string;
  createdAt: string;
}

export interface FarmReference {
  latitude: number | null;
  longitude: number | null;
  estimatedOutboundMinutes: number | null;
  estimatedReturnMinutes: number | null;
  outboundDistanceKm: number | null;
  returnDistanceKm: number | null;
  notes: FarmDriverNote[];
}
