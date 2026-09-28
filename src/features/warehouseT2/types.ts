export type ScaleSource = "simulator" | "hardware";

export interface ScaleReading {
  scaleId: string;
  weightKg: number;
  stable: boolean;
  online: boolean;
  unit: "kg";
  capturedAt: string;
  source: ScaleSource;
}

export interface WarehouseT2PreviewCapture {
  id: string;
  scaleId: string;
  pesoBruto: number;
  taraUnitaria: number;
  cantidadJabas: number;
  taraTotal: number;
  pesoNeto: number;
  avesPorJaba: number;
  avesTeoricas: number;
  avesReales: number;
  capturedAt: string;
  source: ScaleSource;
}
