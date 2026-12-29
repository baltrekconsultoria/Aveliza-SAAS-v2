import type { WarehouseT2PreviewCapture } from "./types";

/**
 * Takes an independent, immutable copy for QA history. Only historical copies
 * are frozen; React's live form state remains mutable through its setters.
 */
export function cloneWarehouseT2QaCaptureSnapshot(capture: WarehouseT2PreviewCapture): Readonly<WarehouseT2PreviewCapture> {
  const product = capture.product ? Object.freeze({ ...capture.product }) : null;
  const container = Object.freeze({ ...capture.container });
  return Object.freeze({ ...capture, product, container });
}
