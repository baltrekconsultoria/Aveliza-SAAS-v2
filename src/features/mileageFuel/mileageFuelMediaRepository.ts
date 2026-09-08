import { FunctionsHttpError } from "@supabase/supabase-js";
import {
  isMileageFuelSupabaseMode,
  MileageFuelRepositoryError,
  normalizeMileageFuelRepositoryError,
  type MileageFuelRepositoryErrorCode,
} from "./mileageFuelRepositorySupport";

type SupabaseClient = typeof import("../../lib/supabase").supabase;

// Legacy Storage bucket, read-only from this point on: still needed to
// resolve signed URLs for historical odometer photos shown in
// AdminMileageFuelReportPage. New evidence never writes to Storage again -
// see uploadMileageFuelEvidence, which uses the R2 write-once flow instead.
export const MILEAGE_FUEL_EVIDENCE_BUCKET = "mileage-fuel-evidence";
export const MILEAGE_FUEL_EVIDENCE_MAX_BYTES = 10 * 1024 * 1024;
export const MILEAGE_FUEL_EVIDENCE_ALLOWED_MIME_TYPES: readonly string[] = [
  "image/jpeg",
  "image/png",
  "image/webp",
];

const SIGNED_URL_EXPIRES_IN_SECONDS = 15 * 60;

export type MileageFuelEvidencePurpose = "odometer" | "fuel_receipt";

let clientPromise: Promise<SupabaseClient> | null = null;

async function getSupabaseClient(): Promise<SupabaseClient> {
  if (!isMileageFuelSupabaseMode()) {
    throw new MileageFuelRepositoryError(
      "unavailable",
      "Kilometraje y combustible solo está disponible en modo Supabase.",
    );
  }
  if (!clientPromise) {
    clientPromise = import("../../lib/supabase")
      .then(({ supabase }) => supabase)
      .catch((error: unknown) => {
        clientPromise = null;
        throw error;
      });
  }
  return clientPromise;
}

export function isAllowedMileageFuelEvidenceFile(file: File): boolean {
  return (
    MILEAGE_FUEL_EVIDENCE_ALLOWED_MIME_TYPES.includes(file.type) &&
    file.size > 0 &&
    file.size <= MILEAGE_FUEL_EVIDENCE_MAX_BYTES
  );
}

function isRecordLike(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

type MileageFuelEvidenceInitResult = {
  fileId: string;
  uploadUrl: string;
  requiredHeaders: Record<string, string>;
};

function parseMileageFuelEvidenceInitResult(value: unknown): MileageFuelEvidenceInitResult {
  if (!isRecordLike(value) || value.ok !== true) {
    throw new MileageFuelRepositoryError("invalid_response", "No fue posible iniciar la carga de la evidencia.");
  }
  const { file_id: fileId, upload_url: uploadUrl, required_headers: requiredHeaders, expires_in: expiresIn } = value;
  if (typeof fileId !== "string" || fileId.length === 0) {
    throw new MileageFuelRepositoryError("invalid_response", "No fue posible iniciar la carga de la evidencia.");
  }
  if (typeof uploadUrl !== "string" || !uploadUrl.startsWith("https://")) {
    throw new MileageFuelRepositoryError("invalid_response", "No fue posible iniciar la carga de la evidencia.");
  }
  if (!isRecordLike(requiredHeaders)) {
    throw new MileageFuelRepositoryError("invalid_response", "No fue posible iniciar la carga de la evidencia.");
  }
  if (typeof expiresIn !== "number" || !Number.isFinite(expiresIn)) {
    throw new MileageFuelRepositoryError("invalid_response", "No fue posible iniciar la carga de la evidencia.");
  }
  const headers: Record<string, string> = {};
  for (const [key, headerValue] of Object.entries(requiredHeaders)) {
    if (typeof headerValue !== "string") {
      throw new MileageFuelRepositoryError("invalid_response", "No fue posible iniciar la carga de la evidencia.");
    }
    headers[key] = headerValue;
  }
  return { fileId, uploadUrl, requiredHeaders: headers };
}

// Friendly messages for the Edge Function error statuses documented in
// docs/R2_INTEGRATION.md. Never surfaces Postgres message/details/hint,
// stack traces, object_key, or upload_url — those stay server-side only.
const EDGE_ERROR_DETAILS: Record<string, { code: MileageFuelRepositoryErrorCode; message: string }> = {
  evidence_already_exists: {
    code: "invalid_payload",
    message: "Ya existe una evidencia válida de este tipo para el registro.",
  },
  content_signature_mismatch: {
    code: "invalid_payload",
    message: "El contenido del archivo no coincide con el formato de imagen declarado.",
  },
  forbidden: {
    code: "forbidden",
    message: "No tienes permisos para registrar esta evidencia.",
  },
  upload_not_found: {
    code: "unavailable",
    message: "La evidencia no fue encontrada después de la carga. Vuelve a intentar.",
  },
  signature_check_unavailable: {
    code: "unavailable",
    message: "No fue posible verificar la evidencia en este momento. Vuelve a intentar.",
  },
  already_resolved: {
    code: "invalid_payload",
    message: "Esta evidencia ya fue procesada.",
  },
  // r2-access (checkpoint 4C.1) status vocabulary.
  evidence_not_found: {
    code: "invalid_payload",
    message: "La evidencia ya no está disponible.",
  },
  unauthenticated: {
    code: "unauthenticated",
    message: "Tu sesión no es válida o ha expirado.",
  },
  storage_unavailable: {
    code: "unavailable",
    message: "No fue posible abrir la evidencia en este momento.",
  },
};

function lookupEdgeErrorDetails(payload: unknown): { code: MileageFuelRepositoryErrorCode; message: string } | null {
  if (!isRecordLike(payload)) return null;
  const failureReason = typeof payload.failure_reason === "string" ? payload.failure_reason : null;
  const reason = typeof payload.reason === "string" ? payload.reason : null;
  const status = typeof payload.status === "string" ? payload.status : null;
  for (const candidate of [failureReason, reason, status]) {
    if (candidate && EDGE_ERROR_DETAILS[candidate]) return EDGE_ERROR_DETAILS[candidate];
  }
  return null;
}

// Normalizes both r2-upload-init and r2-upload-finalize failures. The
// response body is parsed exactly once via error.context.json(). Falls back
// to normalizeMileageFuelRepositoryError for relay/fetch-level failures
// (no HTTP response to read a status from).
async function normalizeEdgeInvokeError(error: unknown): Promise<MileageFuelRepositoryError> {
  if (error instanceof MileageFuelRepositoryError) return error;
  if (error instanceof FunctionsHttpError) {
    let payload: unknown = null;
    const response = error.context;
    if (response instanceof Response) {
      try {
        payload = await response.json();
      } catch {
        payload = null;
      }
    }
    const details = lookupEdgeErrorDetails(payload);
    if (details) return new MileageFuelRepositoryError(details.code, details.message);
    return new MileageFuelRepositoryError("unknown", "No fue posible completar la carga de la evidencia.");
  }
  return normalizeMileageFuelRepositoryError(error);
}

// Flow (docs/R2_INTEGRATION.md): 1. r2-upload-init creates a 'pending'
// file_assets row and signs a write-once PUT url; 2. the browser PUTs
// directly to R2 with the required_headers returned verbatim (never
// reconstructed, never given Authorization/apikey); 3. r2-upload-finalize
// verifies magic bytes server-side and flips the row to ready/failed. The
// upload_url/required_headers are never persisted, logged, or reused.
export async function uploadMileageFuelEvidence(
  logId: string,
  purpose: MileageFuelEvidencePurpose,
  file: File,
): Promise<void> {
  if (!isAllowedMileageFuelEvidenceFile(file)) {
    if (file.size > MILEAGE_FUEL_EVIDENCE_MAX_BYTES) {
      throw new MileageFuelRepositoryError("invalid_payload", "La imagen supera el tamaño máximo permitido (10 MB).");
    }
    throw new MileageFuelRepositoryError("invalid_payload", "Formato no permitido. Usa JPEG, PNG o WEBP.");
  }

  const supabase = await getSupabaseClient();

  let initResult: MileageFuelEvidenceInitResult;
  try {
    const { data, error } = await supabase.functions.invoke("r2-upload-init", {
      body: {
        entity_type: "mileage_fuel_log",
        entity_id: logId,
        purpose,
        mime_type: file.type,
        declared_size_bytes: file.size,
        original_filename: file.name || null,
      },
    });
    if (error) throw error;
    initResult = parseMileageFuelEvidenceInitResult(data);
  } catch (error) {
    throw error instanceof MileageFuelRepositoryError ? error : await normalizeEdgeInvokeError(error);
  }

  let putResponse: Response;
  try {
    putResponse = await fetch(initResult.uploadUrl, {
      method: "PUT",
      headers: initResult.requiredHeaders,
      body: file,
    });
  } catch {
    throw new MileageFuelRepositoryError("connection", "No fue posible cargar la evidencia.");
  }

  if (!putResponse.ok) {
    if (putResponse.status === 412) {
      throw new MileageFuelRepositoryError("unavailable", "La URL de carga ya fue utilizada. Vuelve a intentar.");
    }
    throw new MileageFuelRepositoryError("unknown", "No fue posible cargar la evidencia.");
  }

  try {
    const { data, error } = await supabase.functions.invoke("r2-upload-finalize", {
      body: { file_id: initResult.fileId },
    });
    if (error) throw error;
    const ok = isRecordLike(data) && data.ok === true && data.status === "ready";
    if (!ok) {
      throw new MileageFuelRepositoryError("invalid_response", "No fue posible confirmar la evidencia cargada.");
    }
  } catch (error) {
    throw error instanceof MileageFuelRepositoryError ? error : await normalizeEdgeInvokeError(error);
  }
}

// Checkpoint 4C.2. Resolves a short-lived (60s) R2 read URL for a
// file_assets row via the r2-access Edge Function -- never generated
// client-side, never persisted, never logged. The Edge Function itself
// decides authorization via RLS (see r2-access/index.ts); this call never
// supplies Authorization/apikey manually, never reads localStorage, and
// never touches R2 credentials -- supabase.functions.invoke resolves the
// caller's session automatically.
export async function resolveMileageFuelEvidenceAccessUrl(fileId: string): Promise<string> {
  const supabase = await getSupabaseClient();
  try {
    const { data, error } = await supabase.functions.invoke("r2-access", {
      body: { file_id: fileId },
    });
    if (error) throw error;
    if (
      !isRecordLike(data) ||
      data.ok !== true ||
      data.file_id !== fileId ||
      typeof data.access_url !== "string" ||
      !data.access_url.startsWith("https://") ||
      data.expires_in !== 60 ||
      typeof data.mime_type !== "string" ||
      !MILEAGE_FUEL_EVIDENCE_ALLOWED_MIME_TYPES.includes(data.mime_type)
    ) {
      throw new MileageFuelRepositoryError("invalid_response", "No fue posible abrir la evidencia en este momento.");
    }
    return data.access_url;
  } catch (error) {
    throw error instanceof MileageFuelRepositoryError ? error : await normalizeEdgeInvokeError(error);
  }
}

// Signed URLs are always resolved on demand and never persisted. Read-only
// legacy path for historical rows uploaded before the R2 migration
// (odometer_photo_bucket/odometer_photo_path columns), until
// AdminMileageFuelReportPage is migrated to file_assets in a future
// checkpoint.
export async function resolveOdometerPhotoSignedUrl(bucket: string, path: string): Promise<string | null> {
  try {
    const supabase = await getSupabaseClient();
    const { data, error } = await supabase.storage.from(bucket).createSignedUrl(path, SIGNED_URL_EXPIRES_IN_SECONDS);
    if (error) throw error;
    return data?.signedUrl ?? null;
  } catch (error) {
    throw normalizeMileageFuelRepositoryError(error);
  }
}
