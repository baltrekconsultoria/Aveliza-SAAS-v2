export interface DriverAssignment {
  id: string;
  driverId?: string;
  name: string;
  license: string;
  dni: string;
  carrier: string;
  truck: string;
  trailer: string;
  status: "Activa" | "Vencida" | "Mantenimiento" | "Temporal" | "Inactiva";
  validFrom: string;
  validTo: string;
  isDefault: boolean;
  avatar: string;
}

export interface Driver {
  id: string;
  fullName: string;
  dni: string;
  licenseNumber: string;
  licenseCategory: string;
  phone?: string;
  email?: string;
  carrier: string;
  carrierId?: string;
  carrierName?: string;
  status: "Activo" | "Inactivo" | "Suspendido" | "Licencia vencida";
  validFrom: string;
  validUntil?: string;
  observations?: string;
}

export interface DriverVehicleAssignment {
  id: string;
  driverId: string;
  truckPlate: string;
  trailerPlate: string;
  status: string;
  isDefault: boolean;
  validFrom: string;
  validUntil?: string;
}
