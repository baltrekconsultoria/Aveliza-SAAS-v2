import { createClient } from "npm:@supabase/supabase-js@2.110.8";
import { EXPECTED_BUCKET_NAME, getR2Client, type R2Client } from "../_shared/r2Client.ts";

// Fase 2 incremento 2 (checkpoint 2D). V1 (entity_type=farm, admin-only) es
// preservada exactamente: sigue llamando la firma LEGACY de 5 argumentos de
// file_asset_finalize_internal (sin p_content_signature_valid), por lo que
// nunca puede clasificar content_signature_mismatch. Se agrega
// entity_type=mileage_fuel_log (Driver dueno del log), que ADEMAS del HEAD
// verifica los magic bytes reales del objeto via un Range GET server-side
// (nunca una URL presignada) antes de invocar el overload nuevo de 6
// argumentos con p_content_signature_valid explicito. Reautoriza el rol
// ACTUAL del caller (nunca confia en uploaded_by solo - ver
// file_asset_can_finalize), hace un HEAD real contra R2, y solo entonces
// llama a la RPC interna correspondiente con los valores observados. Ver
// docs/R2_INTEGRATION.md.

type FinalizeInput = { file_id: string };

type MimeType = "image/jpeg" | "image/png" | "image/webp";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const HEAD_TIMEOUT_MS = 5000;
const SIGNATURE_CHECK_TIMEOUT_MS = 5000;

const json = (body: Record<string, unknown>, status: number, headers: HeadersInit = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", ...headers } });

function logEvent(correlationId: string, category: string, httpStatus: number | null, latencyMs: number) {
  console.log(JSON.stringify({
    fn: "r2-upload-finalize",
    correlation_id: correlationId,
    category,
    http_status: httpStatus,
    latency_ms: Math.round(latencyMs),
  }));
}

function parseFinalizeInput(value: unknown): FinalizeInput | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const body = value as Record<string, unknown>;
  const keys = Object.keys(body);
  if (keys.length !== 1 || keys[0] !== "file_id") return null;
  if (typeof body.file_id !== "string" || !UUID_PATTERN.test(body.file_id)) return null;
  return { file_id: body.file_id };
}

// -----------------------------------------------------------------------------
// Magic-byte verification (mileage_fuel_log only). Small, deterministic,
// dependency-free helpers - no new library. The expected signature depends
// on the DECLARED mime_type of the row (what the object is supposed to be),
// never on the observed Content-Type header (that is a separate check the
// RPC already does).
// -----------------------------------------------------------------------------
type SignatureRequirement = { length: number; matches: (bytes: Uint8Array) => boolean };

const SIGNATURE_REQUIREMENTS: Record<MimeType, SignatureRequirement> = {
  // FF D8 FF
  "image/jpeg": {
    length: 3,
    matches: (bytes) => bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff,
  },
  // 89 50 4E 47 0D 0A 1A 0A
  "image/png": {
    length: 8,
    matches: (bytes) =>
      bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 &&
      bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a,
  },
  // bytes 0..3 "RIFF", bytes 8..11 "WEBP"
  "image/webp": {
    length: 12,
    matches: (bytes) =>
      bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
      bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50,
  },
};

const CONTENT_RANGE_PATTERN = /^bytes 0-(\d+)\/(\d+)$/;

function parseContentRange(value: string | null): { end: number; total: number } | null {
  if (!value) return null;
  const match = CONTENT_RANGE_PATTERN.exec(value);
  if (!match) return null;
  const end = Number(match[1]);
  const total = Number(match[2]);
  if (!Number.isSafeInteger(end) || !Number.isSafeInteger(total)) return null;
  return { end, total };
}

async function cancelBodySafely(response: Response): Promise<void> {
  try {
    await response.body?.cancel();
  } catch {
    // Best-effort only - never let a cancellation failure mask the real
    // outcome already decided by the caller.
  }
}

type SignatureCheckOutcome = { signatureValid: boolean } | Response;

// Verifies the real object content against the magic bytes expected for
// declaredMimeType. Returns { signatureValid } only when the check was
// CONCLUSIVE (object read exactly as expected); returns a Response for
// every inconclusive/retryable case (network/timeout/non-206/bad
// Content-Range/short body) - those never mutate file_assets and always
// leave the row 'pending'. A network/R2/Range GET failure NEVER surfaces as
// signatureValid=false - false is reserved for a REAL, durable mismatch
// observed after reading the object correctly.
async function verifyContentSignature(
  r2: R2Client,
  objectKey: string,
  declaredMimeType: string,
  actualSizeBytes: number,
  fileId: string,
  correlationId: string,
  startedAt: number,
  cors: HeadersInit,
): Promise<SignatureCheckOutcome> {
  const requirement = (SIGNATURE_REQUIREMENTS as Record<string, SignatureRequirement | undefined>)[declaredMimeType];
  if (!requirement) {
    // Data-invariant violation: file_assets.mime_type is CHECK-constrained
    // to jpeg/png/webp - an unrecognized value here is a configuration
    // error, never a user input to reject as invalid_input.
    logEvent(correlationId, "configuration_error", 500, performance.now() - startedAt);
    return json({ ok: false, file_id: fileId, status: "pending", correlation_id: correlationId }, 500, cors);
  }

  // Object shorter than the minimal signature can never be a valid file of
  // that type - a durable mismatch, no Range GET needed.
  if (actualSizeBytes < requirement.length) {
    return { signatureValid: false };
  }

  const rangeEnd = requirement.length - 1;

  let rangeResponse: Response;
  try {
    rangeResponse = await r2.client.fetch(`${r2.bucketUrl}/${objectKey}`, {
      method: "GET",
      headers: { Range: `bytes=0-${rangeEnd}` },
      signal: AbortSignal.timeout(SIGNATURE_CHECK_TIMEOUT_MS),
    });
  } catch {
    logEvent(correlationId, "signature_check_unavailable", 503, performance.now() - startedAt);
    return json({
      ok: false, file_id: fileId, status: "pending", retryable: true,
      reason: "signature_check_unavailable", correlation_id: correlationId,
    }, 503, cors);
  }

  if (rangeResponse.status === 404) {
    await cancelBodySafely(rangeResponse);
    logEvent(correlationId, "upload_not_found", 409, performance.now() - startedAt);
    return json({
      ok: false, file_id: fileId, status: "pending", retryable: true,
      reason: "upload_not_found", correlation_id: correlationId,
    }, 409, cors);
  }

  // Never accept 200 silently: if R2 ignores Range and returns the whole
  // object, that is NOT the bounded read we asked for - treat as
  // inconclusive rather than risk reading (and never logging, but still
  // holding in memory) more of the object than intended.
  if (rangeResponse.status !== 206) {
    await cancelBodySafely(rangeResponse);
    logEvent(correlationId, "signature_check_unavailable", 503, performance.now() - startedAt);
    return json({
      ok: false, file_id: fileId, status: "pending", retryable: true,
      reason: "signature_check_unavailable", correlation_id: correlationId,
    }, 503, cors);
  }

  const contentRange = parseContentRange(rangeResponse.headers.get("content-range"));
  if (!contentRange || contentRange.end !== rangeEnd || contentRange.total !== actualSizeBytes) {
    await cancelBodySafely(rangeResponse);
    logEvent(correlationId, "signature_check_unavailable", 503, performance.now() - startedAt);
    return json({
      ok: false, file_id: fileId, status: "pending", retryable: true,
      reason: "signature_check_unavailable", correlation_id: correlationId,
    }, 503, cors);
  }

  let buffer: ArrayBuffer;
  try {
    buffer = await rangeResponse.arrayBuffer();
  } catch {
    logEvent(correlationId, "signature_check_unavailable", 503, performance.now() - startedAt);
    return json({
      ok: false, file_id: fileId, status: "pending", retryable: true,
      reason: "signature_check_unavailable", correlation_id: correlationId,
    }, 503, cors);
  }

  // The body must measure EXACTLY the requested length - anything else is
  // an inconclusive read, never a durable mismatch.
  if (buffer.byteLength !== requirement.length) {
    logEvent(correlationId, "signature_check_unavailable", 503, performance.now() - startedAt);
    return json({
      ok: false, file_id: fileId, status: "pending", retryable: true,
      reason: "signature_check_unavailable", correlation_id: correlationId,
    }, 503, cors);
  }

  // Only now, with a conclusive 206 + correct Content-Range + exact-length
  // body, compare magic bytes. Never log the bytes themselves.
  return { signatureValid: requirement.matches(new Uint8Array(buffer)) };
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

  let input: FinalizeInput | null;
  try {
    input = parseFinalizeInput(await request.json());
  } catch {
    input = null;
  }
  if (!input) return json({ ok: false, status: "invalid_input", correlation_id: correlationId }, 400, cors);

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

  // 1. Reauthorize the CURRENT role/authorization of this caller for this
  // specific file - never trust uploaded_by alone (admin-demoted case). No
  // extra existence query is done before this - the DB RPC already fails
  // closed for a Driver (foreign or nonexistent file both -> forbidden).
  const { data: finalizeAuthorization, error: finalizeAuthorizationError } = await caller.rpc("file_asset_can_finalize", {
    p_file_id: input.file_id,
  });

  if (finalizeAuthorizationError) {
    logEvent(correlationId, "unexpected", 500, performance.now() - startedAt);
    return json({ ok: false, status: "unexpected", correlation_id: correlationId }, 500, cors);
  }
  if (finalizeAuthorization === "forbidden") {
    logEvent(correlationId, "forbidden", 403, performance.now() - startedAt);
    return json({ ok: false, status: "forbidden", correlation_id: correlationId }, 403, cors);
  }
  if (finalizeAuthorization === "entity_not_found") {
    logEvent(correlationId, "entity_not_found", 404, performance.now() - startedAt);
    return json({ ok: false, status: "entity_not_found", correlation_id: correlationId }, 404, cors);
  }
  if (finalizeAuthorization !== "allowed") {
    logEvent(correlationId, "unexpected", 500, performance.now() - startedAt);
    return json({ ok: false, status: "unexpected", correlation_id: correlationId }, 500, cors);
  }

  // 2. Read only what is needed to perform the HEAD (+ entity_type, to
  // decide farm vs mileage_fuel_log below), via the caller client (RLS
  // already scoped this to admin-or-uploader).
  const { data: row, error: rowError } = await caller
    .from("file_assets")
    .select("object_key, status, mime_type, declared_size_bytes, storage_bucket, entity_type")
    .eq("id", input.file_id)
    .maybeSingle();

  // A DB error is not the same thing as "the row does not exist" - never
  // collapse the two into a single 404. rowError.message/details/hint/code
  // are never surfaced to the client nor logged; only a sanitized category.
  if (rowError) {
    logEvent(correlationId, "unexpected", 500, performance.now() - startedAt);
    return json({ ok: false, status: "unexpected", correlation_id: correlationId }, 500, cors);
  }
  if (!row) {
    logEvent(correlationId, "entity_not_found", 404, performance.now() - startedAt);
    return json({ ok: false, status: "entity_not_found", correlation_id: correlationId }, 404, cors);
  }

  if (row.status !== "pending") {
    logEvent(correlationId, "already_resolved", 409, performance.now() - startedAt);
    return json({ ok: false, file_id: input.file_id, status: "already_resolved", correlation_id: correlationId }, 409, cors);
  }

  if (row.storage_bucket !== EXPECTED_BUCKET_NAME) {
    logEvent(correlationId, "configuration_error", 500, performance.now() - startedAt);
    return json({ ok: false, file_id: input.file_id, status: "pending", correlation_id: correlationId }, 500, cors);
  }

  // Only farm/mileage_fuel_log are recognized entity_type values in this
  // checkpoint. Anything else reaching here is a DB-invariant violation
  // (the table CHECK already limits entity_type), never user input to
  // reject as invalid - treated as a configuration error, row left pending.
  if (row.entity_type !== "farm" && row.entity_type !== "mileage_fuel_log") {
    logEvent(correlationId, "configuration_error", 500, performance.now() - startedAt);
    return json({ ok: false, file_id: input.file_id, status: "pending", correlation_id: correlationId }, 500, cors);
  }

  // 3. R2 client + bucket consistency check. Failures here never mutate
  // file_assets - the row stays exactly 'pending'.
  try {
    const r2 = getR2Client();
    if (r2.bucketName !== EXPECTED_BUCKET_NAME) {
      logEvent(correlationId, "configuration_error", 500, performance.now() - startedAt);
      return json({ ok: false, file_id: input.file_id, status: "pending", correlation_id: correlationId }, 500, cors);
    }
    const bucketUrl = r2.bucketUrl;

    // 4. Real server-side HEAD - never a presigned URL.
    let headResponse: Response;
    try {
      headResponse = await r2.client.fetch(`${bucketUrl}/${row.object_key}`, {
        method: "HEAD",
        signal: AbortSignal.timeout(HEAD_TIMEOUT_MS),
      });
    } catch {
      logEvent(correlationId, "r2_unreachable", 503, performance.now() - startedAt);
      return json({
        ok: false, file_id: input.file_id, status: "pending", retryable: true,
        reason: "r2_unreachable", correlation_id: correlationId,
      }, 503, cors);
    }

    if (headResponse.status === 404) {
      logEvent(correlationId, "upload_not_found", 409, performance.now() - startedAt);
      return json({
        ok: false, file_id: input.file_id, status: "pending", retryable: true,
        reason: "upload_not_found", correlation_id: correlationId,
      }, 409, cors);
    }

    if (headResponse.status !== 200) {
      logEvent(correlationId, "r2_unreachable", 503, performance.now() - startedAt);
      return json({
        ok: false, file_id: input.file_id, status: "pending", retryable: true,
        reason: "r2_unreachable", correlation_id: correlationId,
      }, 503, cors);
    }

    const contentLengthHeader = headResponse.headers.get("content-length");
    if (!contentLengthHeader || !/^\d+$/.test(contentLengthHeader)) {
      logEvent(correlationId, "r2_unreachable", 503, performance.now() - startedAt);
      return json({
        ok: false, file_id: input.file_id, status: "pending", retryable: true,
        reason: "r2_unreachable", correlation_id: correlationId,
      }, 503, cors);
    }
    const actualSizeBytes = Number(contentLengthHeader);
    if (!Number.isSafeInteger(actualSizeBytes) || actualSizeBytes < 0) {
      logEvent(correlationId, "r2_unreachable", 503, performance.now() - startedAt);
      return json({
        ok: false, file_id: input.file_id, status: "pending", retryable: true,
        reason: "r2_unreachable", correlation_id: correlationId,
      }, 503, cors);
    }

    // Content-Type may legitimately be null - the internal RPC classifies
    // that as content_type_mismatch, it is never rejected here.
    const contentTypeObserved = headResponse.headers.get("content-type");
    const etagObserved = headResponse.headers.get("etag");

    // 5. mileage_fuel_log ONLY: verify the real magic bytes BEFORE creating
    // the service_role admin client / calling any finalize RPC. farm never
    // goes through this - it keeps calling the legacy 5-arg signature
    // below, unchanged, so it can never classify content_signature_mismatch.
    let contentSignatureValid: boolean | null = null;
    if (row.entity_type === "mileage_fuel_log") {
      const signatureOutcome = await verifyContentSignature(
        r2,
        row.object_key,
        row.mime_type,
        actualSizeBytes,
        input.file_id,
        correlationId,
        startedAt,
        cors,
      );
      if (signatureOutcome instanceof Response) {
        return signatureOutcome;
      }
      contentSignatureValid = signatureOutcome.signatureValid;
    }

    // 6. SOLO AHORA: service_role client, used exclusively for the internal
    // mutation, only reachable because HEAD really returned 200 (and, for
    // mileage_fuel_log, the signature check was conclusive).
    const admin = createClient(url, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    // farm: LEGACY 5-arg signature, unchanged - no p_content_signature_valid
    // at all, preserving the exact previous behavior. mileage_fuel_log: NEW
    // 6-arg overload, with the conclusive boolean from step 5.
    const { data: finalizeResult, error: finalizeError } = row.entity_type === "farm"
      ? await admin.rpc("file_asset_finalize_internal", {
        p_actor_user_id: userId,
        p_file_id: input.file_id,
        p_actual_size_bytes: actualSizeBytes,
        p_content_type_observed: contentTypeObserved,
        p_etag: etagObserved,
      })
      : await admin.rpc("file_asset_finalize_internal", {
        p_actor_user_id: userId,
        p_file_id: input.file_id,
        p_actual_size_bytes: actualSizeBytes,
        p_content_type_observed: contentTypeObserved,
        p_etag: etagObserved,
        p_content_signature_valid: contentSignatureValid,
      });

    if (finalizeError) {
      if (finalizeError.code === "P0001") {
        logEvent(correlationId, "already_resolved", 409, performance.now() - startedAt);
        return json({ ok: false, file_id: input.file_id, status: "already_resolved", correlation_id: correlationId }, 409, cors);
      }
      if (finalizeError.code === "42501") {
        logEvent(correlationId, "forbidden", 403, performance.now() - startedAt);
        return json({ ok: false, status: "forbidden", correlation_id: correlationId }, 403, cors);
      }
      if (finalizeError.code === "P0002") {
        logEvent(correlationId, "entity_not_found", 404, performance.now() - startedAt);
        return json({ ok: false, status: "entity_not_found", correlation_id: correlationId }, 404, cors);
      }
      // 23505: the UPDATE to status='ready' collided with the UNIQUE PARTIAL
      // INDEX guarding at most one READY row per (entity_id, purpose) - the
      // UPDATE itself is rolled back, so the row stays exactly 'pending'.
      if (finalizeError.code === "23505") {
        logEvent(correlationId, "evidence_already_exists", 409, performance.now() - startedAt);
        return json({
          ok: false, file_id: input.file_id, status: "pending", retryable: false,
          reason: "evidence_already_exists", correlation_id: correlationId,
        }, 409, cors);
      }
      logEvent(correlationId, "unexpected", 500, performance.now() - startedAt);
      return json({ ok: false, status: "unexpected", correlation_id: correlationId }, 500, cors);
    }

    const result = finalizeResult as { status?: string; failure_reason?: string | null; size_bytes?: number } | null;
    if (result?.status === "ready") {
      logEvent(correlationId, "ready", 200, performance.now() - startedAt);
      return json({
        ok: true, file_id: input.file_id, status: "ready",
        size_bytes: result.size_bytes, correlation_id: correlationId,
      }, 200, cors);
    }
    if (result?.status === "failed") {
      // failure_reason may now be content_signature_mismatch for
      // mileage_fuel_log - passed through verbatim, never transformed.
      logEvent(correlationId, "failed", 409, performance.now() - startedAt);
      return json({
        ok: false, file_id: input.file_id, status: "failed",
        failure_reason: result.failure_reason, correlation_id: correlationId,
      }, 409, cors);
    }

    logEvent(correlationId, "unexpected", 500, performance.now() - startedAt);
    return json({ ok: false, status: "unexpected", correlation_id: correlationId }, 500, cors);
  } catch {
    logEvent(correlationId, "unexpected", 500, performance.now() - startedAt);
    return json({ ok: false, file_id: input.file_id, status: "pending", correlation_id: correlationId }, 500, cors);
  }
});
