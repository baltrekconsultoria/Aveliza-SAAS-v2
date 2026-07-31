import type { CarrierMaster } from "../../types/carriers";
import type { FarmMaster } from "../../types/farms";
import type {
  OperationalPurchaseOrder,
  UpdatePurchaseOrderLogisticsInput,
} from "../../types/purchaseOrdersCloud";

export interface PurchaseOrderLogisticsDraft {
  farmId: string | null;
  carrierId: string | null;
  destination: string;
}

export interface PurchaseOrderLogisticsBase {
  purchaseOrderId: string;
  expectedCommercialVersion: number;
  supplierId: string;
  operationalStatus: OperationalPurchaseOrder["operationalStatus"];
  originalFarm: { id: string; code: string | null; name: string | null; zone: string | null } | null;
  originalCarrier: { id: string; code: string | null; name: string | null } | null;
}

export interface PurchaseOrderLogisticsFormState {
  draft: PurchaseOrderLogisticsDraft;
  base: PurchaseOrderLogisticsBase;
}

export interface PurchaseOrderLogisticsFormErrors {
  farmId?: string;
  carrierId?: string;
  destination?: string;
  form?: string;
}

export type PurchaseOrderLogisticsBuildResult =
  | { ok: true; input: UpdatePurchaseOrderLogisticsInput }
  | { ok: false; errors: PurchaseOrderLogisticsFormErrors };

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function hasTechnicalUuid(value: string | null): value is string {
  return value !== null && UUID_PATTERN.test(value);
}

function trimmedOrNull(value: string): string | null {
  const trimmed = value.trim();
  return trimmed === "" ? null : trimmed;
}

export function countUnicodeCharacters(value: string): number {
  return Array.from(value).length;
}

export function getLogisticsOrderBlockingMessage(
  status: OperationalPurchaseOrder["operationalStatus"],
): string | null {
  if (status === "completed") {
    return "Este pedido está completado y su información logística ya no puede modificarse.";
  }
  if (status === "cancelled") {
    return "Este pedido está cancelado y su información logística ya no puede modificarse.";
  }
  return null;
}

export function createPurchaseOrderLogisticsFormState(
  order: OperationalPurchaseOrder,
): PurchaseOrderLogisticsFormState {
  return {
    draft: {
      farmId: order.farmId,
      carrierId: order.carrierId,
      destination: order.destination ?? "",
    },
    base: {
      purchaseOrderId: order.supabaseId,
      expectedCommercialVersion: order.commercialVersion,
      supplierId: order.supplierId,
      operationalStatus: order.operationalStatus,
      originalFarm: order.farmId === null ? null : {
        id: order.farmId,
        code: order.farmCode,
        name: order.farmName,
        zone: order.farmZone,
      },
      originalCarrier: order.carrierId === null ? null : {
        id: order.carrierId,
        code: order.carrierCode,
        name: order.carrierName,
      },
    },
  };
}

export function isHistoricalPurchaseOrderFarm(
  farmId: string | null,
  base: PurchaseOrderLogisticsBase,
): boolean {
  return farmId !== null && farmId === base.originalFarm?.id;
}

export function isHistoricalPurchaseOrderCarrier(
  carrierId: string | null,
  base: PurchaseOrderLogisticsBase,
): boolean {
  return carrierId !== null && carrierId === base.originalCarrier?.id;
}

function isBlockedStatus(status: OperationalPurchaseOrder["operationalStatus"]): boolean {
  return status === "completed" || status === "cancelled";
}

export function validatePurchaseOrderLogisticsDraft(
  draft: PurchaseOrderLogisticsDraft,
  base: PurchaseOrderLogisticsBase,
  farms: readonly FarmMaster[],
  carriers: readonly CarrierMaster[],
): PurchaseOrderLogisticsFormErrors {
  const errors: PurchaseOrderLogisticsFormErrors = {};
  if (!hasTechnicalUuid(base.purchaseOrderId)) {
    errors.form = "El pedido no tiene una identidad Cloud válida.";
  } else if (!Number.isSafeInteger(base.expectedCommercialVersion) || base.expectedCommercialVersion < 1) {
    errors.form = "La versión logística base del pedido no es válida.";
  } else if (isBlockedStatus(base.operationalStatus)) {
    errors.form = base.operationalStatus === "completed"
      ? "Un pedido completado no permite cambios logísticos."
      : "Un pedido cancelado no permite cambios logísticos.";
  }

  if (draft.farmId !== null && !isHistoricalPurchaseOrderFarm(draft.farmId, base)) {
    const farm = farms.find((candidate) => candidate.supabaseId === draft.farmId);
    if (!farm || !farm.activo) {
      errors.farmId = "Seleccione una granja activa disponible.";
    } else if (farm.supplierSupabaseId !== base.supplierId) {
      errors.farmId = "La granja debe pertenecer al proveedor del pedido.";
    }
  }

  if (draft.carrierId !== null && !isHistoricalPurchaseOrderCarrier(draft.carrierId, base)) {
    const carrier = carriers.find((candidate) => candidate.supabaseId === draft.carrierId);
    if (!carrier || !carrier.activo) {
      errors.carrierId = "Seleccione un transportista activo disponible.";
    }
  }

  const destination = trimmedOrNull(draft.destination);
  if (destination !== null && countUnicodeCharacters(destination) > 240) {
    errors.destination = "El destino no puede superar los 240 caracteres.";
  }
  return errors;
}

export function buildUpdatePurchaseOrderLogisticsInput(
  draft: PurchaseOrderLogisticsDraft,
  base: PurchaseOrderLogisticsBase,
  farms: readonly FarmMaster[],
  carriers: readonly CarrierMaster[],
): PurchaseOrderLogisticsBuildResult {
  const errors = validatePurchaseOrderLogisticsDraft(draft, base, farms, carriers);
  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return {
    ok: true,
    input: {
      purchaseOrderId: base.purchaseOrderId,
      expectedCommercialVersion: base.expectedCommercialVersion,
      farmId: draft.farmId,
      carrierId: draft.carrierId,
      destination: trimmedOrNull(draft.destination),
    },
  };
}
