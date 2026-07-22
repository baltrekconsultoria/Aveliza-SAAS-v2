import { DriverAssignment, Unidad } from "../types";
import { extractTruckPlate } from "./formatters";

export function normalizeDriverAssignments(rawDrivers: any[], unidades: Unidad[]): DriverAssignment[] {
  if (!Array.isArray(rawDrivers)) return [];
  return rawDrivers.map((d) => {
    let truck = d.truck || "Sin unidad";
    let trailer = d.trailer || "Sin carreta";

    if (truck && truck !== "Sin unidad") {
      const truckPlate = extractTruckPlate(truck).toLowerCase().trim();
      const matchedUnit = unidades.find((u) => extractTruckPlate(u.id).toLowerCase().trim() === truckPlate);
      if (matchedUnit) {
        truck = matchedUnit.id;
        if (matchedUnit.trailer) {
          trailer = matchedUnit.trailer;
        }
      }
    }

    return {
      id: d.id || `DRV-${String(Math.random()).slice(2, 5)}`,
      driverId: d.driverId || d.id || "",
      name: d.name || "Chofer Sin Nombre",
      license: d.license || "A-I",
      dni: d.dni || "00000000",
      carrier: d.carrier || "TransAveliza",
      truck: truck,
      trailer: trailer,
      status: d.status || "Activa",
      validFrom: d.validFrom || "2026-01-01",
      validTo: d.validTo || "Indefinido",
      isDefault: d.isDefault !== undefined ? d.isDefault : false,
      avatar: d.avatar || "",
    };
  });
}
