import { strict as assert } from "node:assert";
import type { MileageFuelReportDetailRow } from "../../types/mileageFuel";
import { buildMileageFuelReportCsv, mileageFuelReportCsvFilename } from "./mileageFuelReportCsv";

const row: MileageFuelReportDetailRow = {
  logId: "internal-log-id-must-not-export",
  logDate: "2026-10-30",
  recordedAt: "2026-10-30T12:00:00Z",
  driverId: "internal-driver-id-must-not-export",
  driverName: '=HYPERLINK("https://invalid.example","x")',
  fleetUnitId: "internal-unit-id-must-not-export",
  fleetUnitCode: "=UNSAFE",
  fleetUnitPlate: 'ABC;"123',
  tripDirection: "round_trip",
  odometerKm: 1234.5,
  previousOdometerKm: null,
  distanceKm: null,
  fuelQuantity: 10.25,
  fuelUnit: "gallon",
  fuelQuantityLiters: 38.8,
  efficiencyKmPerLiter: null,
  odometerPhotoBucket: null,
  odometerPhotoPath: null,
  odometerFileId: null,
  fuelReceiptFileId: null,
  routes: [{ routeId: "internal-route-id-must-not-export", routeCode: 'R;"\n01' }],
};

const csv = buildMileageFuelReportCsv([row]);
assert.ok(csv.startsWith("\uFEFF"), "CSV must begin with a UTF-8 BOM");
assert.ok(csv.includes('"\'=HYPERLINK(""https://invalid.example"",""x"")"'), "formula text must be neutralized");
assert.ok(csv.includes('"\'=UNSAFE"'), "formula-like vehicle code must be neutralized");
assert.ok(csv.includes('"ABC;""123"'), "quotes and delimiters must be escaped");
assert.ok(csv.includes('"R;""\n01"'), "line breaks must remain quoted");
assert.ok(!csv.includes("internal-log-id-must-not-export"), "internal log ids must not be exported");
assert.ok(!csv.includes("internal-driver-id-must-not-export"), "internal driver ids must not be exported");
assert.ok(!csv.includes("internal-unit-id-must-not-export"), "internal unit ids must not be exported");
assert.ok(!csv.includes("internal-route-id-must-not-export"), "internal route ids must not be exported");
assert.ok(csv.includes('"1234.5";"";"";"10.25"'), "null numeric cells must be empty");
assert.equal(buildMileageFuelReportCsv([]).split("\r\n").length, 2, "zero rows must produce only header plus terminator");
assert.equal(
  mileageFuelReportCsvFilename({ year: 2026, month: 10, vehicle: "ABC 123", driver: "José Pérez" }),
  "reporte-kilometraje-combustible-2026-mes-10-vehiculo-abc-123-chofer-jose-perez.csv",
);

console.log("MILEAGE_FUEL_CSV_QA_PASS");
