import type { WarehouseT2PreviewCapture } from "./types";

export interface WarehouseT2QaDestination {
  id: "qa-destination-a" | "qa-destination-b" | "qa-destination-c";
  label: "Destino QA A" | "Destino QA B" | "Destino QA C";
}

/** Demonstration-only labels. They do not model operational destinations. */
export const warehouseT2QaDestinations: readonly WarehouseT2QaDestination[] = [
  { id: "qa-destination-a", label: "Destino QA A" },
  { id: "qa-destination-b", label: "Destino QA B" },
  { id: "qa-destination-c", label: "Destino QA C" },
];

export interface WarehouseT2QaRegistration {
  id: string;
  captureId: string;
  capturedSnapshot: Readonly<WarehouseT2PreviewCapture>;
  syntheticDestinationId: WarehouseT2QaDestination["id"];
  registeredAt: string;
  source: "qa_simulation";
}

export interface WarehouseT2QaRegistrationRequest {
  captures: readonly WarehouseT2PreviewCapture[];
  registrations: readonly WarehouseT2QaRegistration[];
  captureId: string | null;
  syntheticDestinationId: string | null;
  registeredAt: string;
}

const cloneCapture = (capture: WarehouseT2PreviewCapture): Readonly<WarehouseT2PreviewCapture> => ({ ...capture });

export const isWarehouseT2QaDestinationId = (value: string | null): value is WarehouseT2QaDestination["id"] =>
  warehouseT2QaDestinations.some((destination) => destination.id === value);

export const isWarehouseT2QaCaptureRegistered = (
  registrations: readonly WarehouseT2QaRegistration[],
  captureId: string,
): boolean => registrations.some((registration) => registration.captureId === captureId);

export const pendingWarehouseT2QaRegistrationCount = (
  captures: readonly WarehouseT2PreviewCapture[],
  registrations: readonly WarehouseT2QaRegistration[],
): number => captures.filter((capture) => !isWarehouseT2QaCaptureRegistered(registrations, capture.id)).length;

/**
 * Appends one QA-only registration when the input is valid. Invalid, cancelled,
 * or duplicate attempts return the original collection unchanged.
 */
export const registerWarehouseT2QaCapture = ({
  captures,
  registrations,
  captureId,
  syntheticDestinationId,
  registeredAt,
}: WarehouseT2QaRegistrationRequest): readonly WarehouseT2QaRegistration[] => {
  if (captureId === null || !isWarehouseT2QaDestinationId(syntheticDestinationId)) return registrations;
  const capture = captures.find((candidate) => candidate.id === captureId);
  if (!capture || isWarehouseT2QaCaptureRegistered(registrations, captureId)) return registrations;
  return [{
    id: `qa-registration-${captureId}`,
    captureId,
    capturedSnapshot: cloneCapture(capture),
    syntheticDestinationId,
    registeredAt,
    source: "qa_simulation",
  }, ...registrations];
};
