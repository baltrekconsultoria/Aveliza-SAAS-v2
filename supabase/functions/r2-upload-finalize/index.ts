import { createClient } from "npm:@supabase/supabase-js@2.110.8";
import { EXPECTED_BUCKET_NAME, getR2Client } from "../_shared/r2Client.ts";

// Fase 2 incremento 1 (admin-only, entity_type=farm). Finalizes a write-once
// upload: reauthorizes the caller's CURRENT role/authorization (never trusts
// uploaded_by alone - see file_asset_can_finalize), performs a real
// server-side HEAD against R2, and only then calls the internal finalize
// RPC with the observed values. 404/timeout/network/5xx never mutate
// anything - the row stays 'pending' for future reconciliation. See
// docs/R2_INTEGRATION.md.

type FinalizeInput = { file_id: string };

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const HEAD_TIMEOUT_MS = 5000;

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
  // specific file - never trust uploaded_by alone (admin-demoted case).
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

  // 2. Read only what is needed to perform the HEAD, via the caller client
  // (RLS already scoped this to admin-or-uploader).
  const { data: row, error: rowError } = await caller
    .from("file_assets")
    .select("object_key, status, mime_type, declared_size_bytes, storage_bucket")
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

  // 3. R2 client + bucket consistency check. Failures here never mutate
  // file_assets - the row stays exactly 'pending'.
  let bucketUrl: string;
  try {
    const r2 = getR2Client();
    if (r2.bucketName !== EXPECTED_BUCKET_NAME) {
      logEvent(correlationId, "configuration_error", 500, performance.now() - startedAt);
      return json({ ok: false, file_id: input.file_id, status: "pending", correlation_id: correlationId }, 500, cors);
    }
    bucketUrl = r2.bucketUrl;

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

    // 5. SOLO AHORA: service_role client, used exclusively for the internal
    // mutation, only reachable because HEAD really returned 200.
    const admin = createClient(url, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { data: finalizeResult, error: finalizeError } = await admin.rpc("file_asset_finalize_internal", {
      p_actor_user_id: userId,
      p_file_id: input.file_id,
      p_actual_size_bytes: actualSizeBytes,
      p_content_type_observed: contentTypeObserved,
      p_etag: etagObserved,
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
