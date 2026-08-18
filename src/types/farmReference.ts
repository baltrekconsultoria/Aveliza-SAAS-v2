// Shared by RouteDetail (administrator/t1_programmer, no notes) and
// DriverRouteDetail (Driver, with notes) - both are built from the same
// backend helper, public.farm_reference_summary(). Never financial.
export interface FarmDriverNote {
  id: string;
  driverName: string;
  note: string;
  createdAt: string;
}

export type FarmMediaType = "access" | "destination";

// storagePath is the only durable pointer - a signed URL is always resolved
// on demand client-side (never persisted) via farmMediaRepository.
export interface FarmReferenceMediaItem {
  id: string;
  mediaType: FarmMediaType;
  storageBucket: string;
  storagePath: string;
  caption: string | null;
  uploadedByName: string | null;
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
  media: FarmReferenceMediaItem[];
}
