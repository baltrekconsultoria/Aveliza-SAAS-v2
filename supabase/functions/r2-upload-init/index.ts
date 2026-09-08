import { createClient } from "npm:@supabase/supabase-js@2.110.8";
import { createPresignedPutUrl, EXPECTED_BUCKET_NAME, getR2Client, R2ConfigurationError } from "../_shared/r2Client.ts";

// Fase 2 incremento 2 (checkpoint 2D). V1 (entity_type=farm, admin-only) es
// preservada exactamente. Se agrega entity_type=mileage_fuel_log
// (purpose=odometer|fuel_receipt, Driver dueno del log) sin tocar el
// contrato/comportamiento de farm: mismo patron de autorizacion (caller
// client, nunca service_role, para decidir), misma creacion de fila
// 'pending' via RPC interna, mismo presigned PUT write-once. Ver
// docs/R2_INTEGRATION.md.

type MimeType = "image/jpeg" | "image/png" | "image/webp";
type MileageFuelPurpose = "odometer" | "fuel_receipt";

type FarmInitInput = {
  entity_type: "farm";
  entity_id: string;
  mime_type: MimeType;
  declared_size_bytes: number;
  original_filename: string | null;
};

type MileageFuelLogInitInput = {
  entity_type: "mileage_fuel_log";
  entity_id: string;
  purpose: MileageFuelPurpose;
  mime_type: MimeType;
  declared_size_bytes: number;
  original_filename: string | null;
};

type InitInput = FarmInitInput | MileageFuelLogInitInput;

const ALLOWED_MIME_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
const ALLOWED_MILEAGE_FUEL_PURPOSES = ["odometer", "fuel_receipt"] as const;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_DECLARED_SIZE_BYTES = 10485760;
const CONTROL_CHAR_PATTERN = /[\x00-\x1F\x7F]/;

const FARM_ALLOWED_KEYS = ["entity_type", "entity_id", "mime_type", "declared_size_bytes", "original_filename"];
const MILEAGE_FUEL_LOG_ALLOWED_KEYS = [
  "entity_type", "entity_id", "purpose", "mime_type", "declared_size_bytes", "original_filename",
];

const json = (body: Record<string, unknown>, status: number, headers: HeadersInit = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", ...headers } });

function logEvent(correlationId: string, category: string, httpStatus: number | null, latencyMs: number) {
  console.log(JSON.stringify({
    fn: "r2-upload-init",
    correlation_id: correlationId,
    category,
    http_status: httpStatus,
    latency_ms: Math.round(latencyMs),
  }));
}

// Shared field validation for both branches - identical rules regardless of
// entity_type: strict UUID, jpeg/png/webp mime, integer size 1..10MiB,
// filename <=255 chars without control characters.
type SharedFields = {
  entityId: string;
  mimeType: MimeType;
  declaredSizeBytes: number;
  originalFilename: string | null;
};

function parseSharedFields(body: Record<string, unknown>): SharedFields | null {
  if (typeof body.entity_id !== "string" || !UUID_PATTERN.test(body.entity_id)) return null;

  if (typeof body.mime_type !== "string" || !(ALLOWED_MIME_TYPES as readonly string[]).includes(body.mime_type)) {
    return null;
  }

  if (typeof body.declared_size_bytes !== "number" || !Number.isInteger(body.declared_size_bytes)) return null;
  if (body.declared_size_bytes <= 0 || body.declared_size_bytes > MAX_DECLARED_SIZE_BYTES) return null;

  let originalFilename: string | null = null;
  if (body.original_filename !== null) {
    if (typeof body.original_filename !== "string") return null;
    if (body.original_filename.length > 255) return null;
    if (CONTROL_CHAR_PATTERN.test(body.original_filename)) return null;
    originalFilename = body.original_filename;
  }

  return {
    entityId: body.entity_id,
    mimeType: body.mime_type as MimeType,
    declaredSizeBytes: body.declared_size_bytes,
    originalFilename,
  };
}

// Discriminated, strict parse: exactly the keys the entity_type expects, no
// more, no less. farm never accepts a purpose key (not even null) -
// mileage_fuel_log always requires a valid, non-null purpose.
function parseInitInput(value: unknown): InitInput | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const body = value as Record<string, unknown>;

  if (body.entity_type === "farm") {
    const keys = Object.keys(body);
    if (keys.length !== FARM_ALLOWED_KEYS.length || !keys.every((key) => FARM_ALLOWED_KEYS.includes(key))) {
      return null;
    }
    const shared = parseSharedFields(body);
    if (!shared) return null;
    return {
      entity_type: "farm",
      entity_id: shared.entityId,
      mime_type: shared.mimeType,
      declared_size_bytes: shared.declaredSizeBytes,
      original_filename: shared.originalFilename,
    };
  }

  if (body.entity_type === "mileage_fuel_log") {
    const keys = Object.keys(body);
    if (
      keys.length !== MILEAGE_FUEL_LOG_ALLOWED_KEYS.length ||
      !keys.every((key) => MILEAGE_FUEL_LOG_ALLOWED_KEYS.includes(key))
    ) {
      return null;
    }
    if (
      typeof body.purpose !== "string" ||
      !(ALLOWED_MILEAGE_FUEL_PURPOSES as readonly string[]).includes(body.purpose)
    ) {
      return null;
    }
    const shared = parseSharedFields(body);
    if (!shared) return null;
    return {
      entity_type: "mileage_fuel_log",
      entity_id: shared.entityId,
      purpose: body.purpose as MileageFuelPurpose,
      mime_type: shared.mimeType,
      declared_size_bytes: shared.declaredSizeBytes,
      original_filename: shared.originalFilename,
    };
  }

  return null;
}

Deno.serve(async (request) => {
  const startedAt = performance.now();
  const correlationId = crypto.randomUUID();

  const allowedOrigins = (Deno.env.get("AVELIZA_ALLOWED_ORIGINS") ?? "http://localhost:3000")
    .split(",").map((origin) => origin.trim()).filter(Boolean);
  const origin = request.headers.get("Origin");
  const cors = origin && allowedOrigins.includes(origin)
    ? { "Access-Control-Allow-Origin": origin, "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS", Vary: "Origin" }
    : {};

  if (request.method === "OPTIONS") return origin && !allowedOrigins.includes(origin) ? json({ ok: false, status: "forbidden" }, 403) : new Response(null, { status: 204, headers: cors });
  if (origin && !allowedOrigins.includes(origin)) return json({ ok: false, status: "forbidden" }, 403);
  if (request.method !== "POST") return json({ ok: false, status: "invalid_input" }, 405, cors);

  const authorization = request.headers.get("Authorization");
  if (!authorization?.startsWith("Bearer ")) return json({ ok: false, status: "unauthorized" }, 401, cors);

  const url = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !anonKey || !serviceRoleKey) return json({ ok: false, status: "unexpected" }, 500, cors);

  let input: InitInput | null;
  try {
    input = parseInitInput(await request.json());
  } catch {
    input = null;
  }
  if (!input) return json({ ok: false, status: "invalid_input", correlation_id: correlationId }, 400, cors);

  // 1. Caller client (anon key + real user JWT). This is the ONLY client
  // ever used to decide whether the caller is authorized - never service_role.
  const caller = createClient(url, anonKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const jwt = authorization.slice("Bearer ".length);
  const { data: userData, error: userError } = await caller.auth.getUser(jwt);
  if (userError || !userData.user) {
    logEvent(correlationId, "unauthorized", 401, performance.now() - startedAt);
    return json({ ok: false, status: "unauthorized", correlation_id: correlationId }, 401, cors);
  }
  const userId = userData.user.id;

  // 2. Authorization decision, made with the caller client (auth.uid()
  // resolves to userId inside the RPC). The browser never supplies an
  // actor id. Same RPC/mapping for both entity_type branches - purpose is
  // never part of the authorization decision, only entity_type/entity_id.
  // For mileage_fuel_log, the DB RPC already fails closed for a Driver
  // (foreign or nonexistent log both -> forbidden) - no extra existence
  // probing is done here.
  const { data: authorizationResult, error: authorizationError } = await caller.rpc("file_asset_can_upload", {
    p_entity_type: input.entity_type,
    p_entity_id: input.entity_id,
  });

  if (authorizationError) {
    logEvent(correlationId, "unexpected", 500, performance.now() - startedAt);
    return json({ ok: false, status: "unexpected", correlation_id: correlationId }, 500, cors);
  }

  if (authorizationResult === "invalid_entity_type") {
    logEvent(correlationId, "invalid_input", 400, performance.now() - startedAt);
    return json({ ok: false, status: "invalid_input", correlation_id: correlationId }, 400, cors);
  }
  if (authorizationResult === "forbidden") {
    logEvent(correlationId, "forbidden", 403, performance.now() - startedAt);
    return json({ ok: false, status: "forbidden", correlation_id: correlationId }, 403, cors);
  }
  if (authorizationResult === "entity_not_found") {
    logEvent(correlationId, "entity_not_found", 404, performance.now() - startedAt);
    return json({ ok: false, status: "entity_not_found", correlation_id: correlationId }, 404, cors);
  }
  if (authorizationResult !== "allowed") {
    logEvent(correlationId, "unexpected", 500, performance.now() - startedAt);
    return json({ ok: false, status: "unexpected", correlation_id: correlationId }, 500, cors);
  }

  // 3. SOLO AHORA: service_role client, used exclusively for the internal
  // mutation - never to decide authorization (already decided above).
  const admin = createClient(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // farm keeps calling the LEGACY 6-argument signature (no purpose) to
  // minimize any regression risk to the deployed farm flow. mileage_fuel_log
  // calls exclusively the NEW 7-argument overload (with p_purpose) - named
  // args let Postgres resolve the correct overload deterministically.
  const { data: pendingResult, error: pendingError } = input.entity_type === "farm"
    ? await admin.rpc("file_asset_create_pending_internal", {
      p_actor_user_id: userId,
      p_entity_type: input.entity_type,
      p_entity_id: input.entity_id,
      p_mime_type: input.mime_type,
      p_declared_size_bytes: input.declared_size_bytes,
      p_original_filename: input.original_filename,
    })
    : await admin.rpc("file_asset_create_pending_internal", {
      p_actor_user_id: userId,
      p_entity_type: input.entity_type,
      p_entity_id: input.entity_id,
      p_purpose: input.purpose,
      p_mime_type: input.mime_type,
      p_declared_size_bytes: input.declared_size_bytes,
      p_original_filename: input.original_filename,
    });

  if (pendingError) {
    // 42501: the internal RPC's own re-check of current role/authorization
    // rejected the call (e.g. the actor's role changed concurrently).
    if (pendingError.code === "42501") {
      logEvent(correlationId, "forbidden", 403, performance.now() - startedAt);
      return json({ ok: false, status: "forbidden", correlation_id: correlationId }, 403, cors);
    }
    // 22023: the RPC's own defense-in-depth input revalidation rejected a
    // value (mime_type/declared_size_bytes/original_filename/purpose
    // pairing). Defense in depth: a JS-vs-Postgres validation mismatch must
    // map to 400, never surface as a 500. pendingError.message/details/
    // hint/code are never exposed to the client nor logged.
    if (pendingError.code === "22023") {
      logEvent(correlationId, "invalid_input", 400, performance.now() - startedAt);
      return json({ ok: false, status: "invalid_input", correlation_id: correlationId }, 400, cors);
    }
    // 23505 (evidence_already_exists) only ever comes from the
    // mileage_fuel_log branch of the internal RPC - the legacy 6-arg farm
    // overload has no such pre-check. Mapped only here, never for farm.
    if (input.entity_type === "mileage_fuel_log" && pendingError.code === "23505") {
      logEvent(correlationId, "evidence_already_exists", 409, performance.now() - startedAt);
      return json({ ok: false, status: "evidence_already_exists", correlation_id: correlationId }, 409, cors);
    }
    logEvent(correlationId, "unexpected", 500, performance.now() - startedAt);
    return json({ ok: false, status: "unexpected", correlation_id: correlationId }, 500, cors);
  }

  const fileId = (pendingResult as { id?: string } | null)?.id;
  const objectKey = (pendingResult as { object_key?: string } | null)?.object_key;
  if (!fileId || !objectKey) {
    logEvent(correlationId, "unexpected", 500, performance.now() - startedAt);
    return json({ ok: false, status: "unexpected", correlation_id: correlationId }, 500, cors);
  }

  // 4. R2 signing. The pending row already exists at this point - if
  // anything below fails, the row is left exactly as-is (status='pending')
  // for future reconciliation. No failure_reason is ever invented here;
  // only file_asset_finalize_internal ever writes failure_reason.
  try {
    const { client, bucketUrl, bucketName } = getR2Client();

    if (bucketName !== EXPECTED_BUCKET_NAME) {
      logEvent(correlationId, "configuration_error", 500, performance.now() - startedAt);
      return json({ ok: false, status: "unexpected", correlation_id: correlationId }, 500, cors);
    }

    const presigned = await createPresignedPutUrl(client, bucketUrl, objectKey, input.mime_type);

    logEvent(correlationId, "created", 201, performance.now() - startedAt);
    return json({
      ok: true,
      file_id: fileId,
      upload_url: presigned.url,
      required_headers: presigned.requiredHeaders,
      expires_in: presigned.expiresIn,
      correlation_id: correlationId,
    }, 201, cors);
  } catch (error) {
    const category = error instanceof R2ConfigurationError ? error.category : "unexpected";
    logEvent(correlationId, category, 500, performance.now() - startedAt);
    return json({ ok: false, status: "unexpected", correlation_id: correlationId }, 500, cors);
  }
});
