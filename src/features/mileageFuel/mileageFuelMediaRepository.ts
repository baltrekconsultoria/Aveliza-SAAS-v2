import { isMileageFuelSupabaseMode, MileageFuelRepositoryError, normalizeMileageFuelRepositoryError } from "./mileageFuelRepositorySupport";

type SupabaseClient = typeof import("../../lib/supabase").supabase;

export const MILEAGE_FUEL_EVIDENCE_BUCKET = "mileage-fuel-evidence";
export const MILEAGE_FUEL_EVIDENCE_MAX_BYTES = 10 * 1024 * 1024;
export const MILEAGE_FUEL_EVIDENCE_ALLOWED_MIME_TYPES: readonly string[] = [
  "image/jpeg",
  "image/png",
  "image/webp",
];

const SIGNED_URL_EXPIRES_IN_SECONDS = 15 * 60;
const MIME_EXTENSIONS: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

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

export function isAllowedOdometerPhotoFile(file: File): boolean {
  return (
    MILEAGE_FUEL_EVIDENCE_ALLOWED_MIME_TYPES.includes(file.type) &&
    file.size > 0 &&
    file.size <= MILEAGE_FUEL_EVIDENCE_MAX_BYTES
  );
}

// Flow (section 46): the log row already exists (created by
// driver_create_mileage_fuel_log) before this runs. 1. upload to Storage
// (RLS-protected via mileage_log_photo_path_authorized); 2. associate the
// path on the row (column-scoped UPDATE grant + RLS, also via the same
// helper). If the association update fails, best-effort remove the
// just-uploaded object so it never becomes orphaned.
export async function uploadOdometerPhoto(logId: string, fleetUnitId: string, file: File): Promise<void> {
  try {
    if (!MILEAGE_FUEL_EVIDENCE_ALLOWED_MIME_TYPES.includes(file.type)) {
      throw new MileageFuelRepositoryError("invalid_payload", "El formato de la imagen no está permitido. Usa JPEG, PNG o WEBP.");
    }
    if (file.size <= 0 || file.size > MILEAGE_FUEL_EVIDENCE_MAX_BYTES) {
      throw new MileageFuelRepositoryError("invalid_payload", "La imagen supera el tamaño máximo permitido (10 MB).");
    }

    const supabase = await getSupabaseClient();
    const extension = MIME_EXTENSIONS[file.type] ?? "bin";
    const storagePath = `mileage-fuel/${fleetUnitId}/${logId}/odometer.${extension}`;

    const { error: uploadError } = await supabase.storage
      .from(MILEAGE_FUEL_EVIDENCE_BUCKET)
      .upload(storagePath, file, { contentType: file.type, upsert: false });
    if (uploadError) throw uploadError;

    const { error: updateError } = await supabase
      .from("vehicle_mileage_fuel_logs")
      .update({ odometer_photo_bucket: MILEAGE_FUEL_EVIDENCE_BUCKET, odometer_photo_path: storagePath })
      .eq("id", logId);

    if (updateError) {
      await supabase.storage.from(MILEAGE_FUEL_EVIDENCE_BUCKET).remove([storagePath]).catch(() => {
        // Best-effort cleanup only; the update error below is authoritative.
      });
      throw updateError;
    }
  } catch (error) {
    throw normalizeMileageFuelRepositoryError(error);
  }
}

// Signed URLs are always resolved on demand and never persisted.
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
