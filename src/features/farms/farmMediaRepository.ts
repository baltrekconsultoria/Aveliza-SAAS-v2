import type { Database } from "../../types/database";
import type { FarmMediaType, FarmReferenceMediaItem } from "../../types/farmReference";
import {
  assertTechnicalUuid,
  CatalogRepositoryError,
  isCatalogSupabaseMode,
  normalizeCatalogRepositoryError,
} from "../catalog/catalogRepositorySupport";

type FarmReferenceMediaTable = Database["public"]["Tables"]["farm_reference_media"];
type FarmReferenceMediaRow = FarmReferenceMediaTable["Row"];
type SupabaseClient = typeof import("../../lib/supabase").supabase;

export const FARM_REFERENCE_MEDIA_BUCKET = "farm-reference-media";
export const FARM_REFERENCE_MEDIA_MAX_BYTES = 10 * 1024 * 1024;
export const FARM_REFERENCE_MEDIA_ALLOWED_MIME_TYPES: readonly string[] = [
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
  if (!isCatalogSupabaseMode()) {
    throw new CatalogRepositoryError("unavailable", "El catálogo remoto solo está disponible en modo Supabase.");
  }
  if (!clientPromise) clientPromise = import("../../lib/supabase").then(({ supabase }) => supabase);
  return clientPromise;
}

function mapRowToDomain(row: FarmReferenceMediaRow): FarmReferenceMediaItem {
  const mediaType = row.media_type;
  if (mediaType !== "access" && mediaType !== "destination") {
    throw new CatalogRepositoryError("unknown", "La fotografía tiene un tipo de referencia no reconocido.");
  }
  return {
    id: row.id,
    mediaType,
    storageBucket: row.storage_bucket,
    storagePath: row.storage_path,
    caption: row.caption,
    uploadedByName: null,
    createdAt: row.created_at,
  };
}

function normalizeStorageError(error: unknown): CatalogRepositoryError {
  const message = error instanceof Error ? error.message : String(error);
  if (/mime type|not supported|invalid file type/i.test(message)) {
    return new CatalogRepositoryError("media_invalid_type", "El formato de la imagen no está permitido. Usa JPEG, PNG o WEBP.");
  }
  if (/exceeded the maximum allowed size|payload too large|too large/i.test(message)) {
    return new CatalogRepositoryError("media_too_large", "La imagen supera el tamaño máximo permitido (10 MB).");
  }
  if (/row-level security|permission|not authorized|forbidden/i.test(message)) {
    return new CatalogRepositoryError("forbidden", "No tienes permisos para subir fotografías de esta granja.");
  }
  return new CatalogRepositoryError("media_upload_failed", "No fue posible subir la fotografía. Intenta nuevamente.");
}

function extensionForMimeType(mimeType: string): string {
  return MIME_EXTENSIONS[mimeType] ?? "bin";
}

export function isAllowedFarmMediaFile(file: File): boolean {
  return (
    FARM_REFERENCE_MEDIA_ALLOWED_MIME_TYPES.includes(file.type) &&
    file.size > 0 &&
    file.size <= FARM_REFERENCE_MEDIA_MAX_BYTES
  );
}

export interface UploadFarmReferenceMediaInput {
  farmId: string;
  routeId?: string | null;
  mediaType: FarmMediaType;
  file: File;
  caption?: string | null;
}

// Upload flow (documented per the checkpoint's own consistency requirement):
// 1. client-side mime/size validation (defense in depth only - the bucket
//    config and Storage RLS below are the real enforcement);
// 2. generate media id + a predictable, non-collidable storage_path, never
//    derived from the original filename;
// 3. upload the object to Storage (protected by Storage RLS - see the
//    farm_reference_media migration);
// 4. insert the metadata row (protected by table RLS, mirroring the same
//    admin/driver-after-arrival gate);
// 5. if the metadata insert fails, best-effort remove the just-uploaded
//    object so it never becomes orphaned - the insert error is still what
//    the caller sees.
export async function uploadFarmReferenceMedia(
  input: UploadFarmReferenceMediaInput,
): Promise<FarmReferenceMediaItem> {
  try {
    assertTechnicalUuid(input.farmId, "granja");
    if (input.routeId) assertTechnicalUuid(input.routeId, "ruta");
    if (!FARM_REFERENCE_MEDIA_ALLOWED_MIME_TYPES.includes(input.file.type)) {
      throw new CatalogRepositoryError("media_invalid_type", "El formato de la imagen no está permitido. Usa JPEG, PNG o WEBP.");
    }
    if (input.file.size <= 0 || input.file.size > FARM_REFERENCE_MEDIA_MAX_BYTES) {
      throw new CatalogRepositoryError("media_too_large", "La imagen supera el tamaño máximo permitido (10 MB).");
    }
    const trimmedCaption = input.caption?.trim() || null;
    if (trimmedCaption && trimmedCaption.length > 500) {
      throw new CatalogRepositoryError("media_invalid_caption", "La descripción no puede superar los 500 caracteres.");
    }

    const supabase = await getSupabaseClient();
    const { data: userData, error: userError } = await supabase.auth.getUser();
    if (userError || !userData.user) {
      throw new CatalogRepositoryError("unauthenticated", "Tu sesión no es válida o ha expirado.");
    }

    const mediaId = crypto.randomUUID();
    const storagePath = `farms/${input.farmId}/references/${mediaId}.${extensionForMimeType(input.file.type)}`;

    const { error: uploadError } = await supabase.storage
      .from(FARM_REFERENCE_MEDIA_BUCKET)
      .upload(storagePath, input.file, { contentType: input.file.type, upsert: false });
    if (uploadError) throw normalizeStorageError(uploadError);

    const { data, error: insertError } = await supabase
      .from("farm_reference_media")
      .insert({
        id: mediaId,
        farm_id: input.farmId,
        route_id: input.routeId ?? null,
        uploaded_by_profile_id: userData.user.id,
        media_type: input.mediaType,
        storage_bucket: FARM_REFERENCE_MEDIA_BUCKET,
        storage_path: storagePath,
        original_filename: input.file.name || null,
        mime_type: input.file.type,
        size_bytes: input.file.size,
        caption: trimmedCaption,
      })
      .select()
      .single();

    if (insertError || !data) {
      await supabase.storage.from(FARM_REFERENCE_MEDIA_BUCKET).remove([storagePath]).catch(() => {
        // Best-effort cleanup only; the insert error below is authoritative.
      });
      throw insertError ?? new CatalogRepositoryError("media_upload_failed", "No fue posible registrar la fotografía.");
    }

    return mapRowToDomain(data);
  } catch (error) {
    throw normalizeCatalogRepositoryError(error);
  }
}

export async function listFarmReferenceMedia(farmId: string): Promise<FarmReferenceMediaItem[]> {
  try {
    assertTechnicalUuid(farmId, "granja");
    const supabase = await getSupabaseClient();
    const { data, error } = await supabase
      .from("farm_reference_media")
      .select()
      .eq("farm_id", farmId)
      .eq("is_active", true)
      .order("created_at", { ascending: false });
    if (error) throw error;
    return (data ?? []).map(mapRowToDomain);
  } catch (error) {
    throw normalizeCatalogRepositoryError(error);
  }
}

export async function deactivateFarmReferenceMedia(id: string): Promise<void> {
  try {
    assertTechnicalUuid(id, "fotografía");
    const supabase = await getSupabaseClient();
    const { error } = await supabase.from("farm_reference_media").update({ is_active: false }).eq("id", id);
    if (error) throw error;
  } catch (error) {
    throw normalizeCatalogRepositoryError(error);
  }
}

// Signed URLs are always resolved on demand and never persisted - see
// FarmReferenceMediaItem.storagePath, the only durable pointer.
export async function resolveFarmReferenceMediaSignedUrls(
  storagePaths: string[],
): Promise<Map<string, string>> {
  const result = new Map<string, string>();
  if (storagePaths.length === 0) return result;
  try {
    const supabase = await getSupabaseClient();
    const { data, error } = await supabase.storage
      .from(FARM_REFERENCE_MEDIA_BUCKET)
      .createSignedUrls(storagePaths, SIGNED_URL_EXPIRES_IN_SECONDS);
    if (error) throw error;
    for (const entry of data ?? []) {
      if (entry.signedUrl && !entry.error) result.set(entry.path ?? "", entry.signedUrl);
    }
    return result;
  } catch (error) {
    throw normalizeCatalogRepositoryError(error);
  }
}

export { isCatalogSupabaseMode as isFarmMediaSupabaseMode };
