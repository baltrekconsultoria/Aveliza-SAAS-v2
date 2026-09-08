import { createClient } from "npm:@supabase/supabase-js@2.110.8";
import { createPresignedGetUrl, EXPECTED_BUCKET_NAME, getR2Client } from "../_shared/r2Client.ts";

// Checkpoint 4C.1. Short-lived read access to a file_assets row in R2.
// Deliberately does NOT use service_role anywhere: the SELECT against
// file_assets runs with the caller's own client (anon key + JWT), so RLS
// (file_assets_select_scoped, delegating to file_asset_can_view) is the
// entire authorization decision. No parallel role-string check is
// implemented here. Only status='ready' rows are ever eligible. See
// docs/R2_INTEGRATION.md.

type AccessInput = { file_id: string };

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ACCESS_ALLOWED_KEYS = ["file_id"];

const json = (body: Record<string, unknown>, status: number, headers: HeadersInit = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store", ...headers },
  });

function logEvent(correlationId: string, category: string, httpStatus: number | null, latencyMs: number) {
  console.log(JSON.stringify({
    fn: "r2-access",
    correlation_id: correlationId,
    category,
    http_status: httpStatus,
    latency_ms: Math.round(latencyMs),
  }));
}

// Strict: exactly one key, file_id, a well-formed UUID. Never accepts
// object_key/entity_id/entity_type/purpose/bucket/expiry/filename from the
// browser - those are read from the DB row only, after RLS has authorized it.
function parseAccessInput(value: unknown): AccessInput | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const body = value as Record<string, unknown>;
  const keys = Object.keys(body);
  if (keys.length !== ACCESS_ALLOWED_KEYS.length || !keys.every((key) => ACCESS_ALLOWED_KEYS.includes(key))) {
    return null;
  }
  if (typeof body.file_id !== "string" || !UUID_PATTERN.test(body.file_id)) return null;
  return { file_id: body.file_id };
}

// object_key always comes from the DB row, never from request input - this
// is still a defensive re-check, not the primary trust boundary. Assets are
// always created as assets/<file_id>/<uuid>.<ext> by
// file_asset_create_pending_internal.
function isValidObjectKeyForFile(fileId: string, objectKey: unknown): objectKey is string {
  if (typeof objectKey !== "string" || objectKey.length === 0) return false;
  if (objectKey.startsWith("/")) return false;
  if (objectKey.includes("\\")) return false;
  if (objectKey.includes("..")) return false;
  if (objectKey.includes("://")) return false;
  return objectKey.startsWith(`assets/${fileId}/`);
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
  if (request.method !== "POST") return json({ ok: false, status: "invalid_payload" }, 405, cors);

  const authorization = request.headers.get("Authorization");
  if (!authorization?.startsWith("Bearer ")) return json({ ok: false, status: "unauthenticated" }, 401, cors);

  const url = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  if (!url || !anonKey) return json({ ok: false, status: "internal_error" }, 500, cors);

  let input: AccessInput | null;
  try {
    input = parseAccessInput(await request.json());
  } catch {
    input = null;
  }
  if (!input) return json({ ok: false, status: "invalid_payload", correlation_id: correlationId }, 400, cors);

  // Caller client (anon key + real user JWT). This is the ONLY client used
  // anywhere in this function - never service_role. RLS on file_assets
  // (file_assets_select_scoped -> file_asset_can_view) is the entire
  // authorization decision below.
  const caller = createClient(url, anonKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const jwt = authorization.slice("Bearer ".length);
  const { data: userData, error: userError } = await caller.auth.getUser(jwt);
  if (userError || !userData.user) {
    logEvent(correlationId, "unauthenticated", 401, performance.now() - startedAt);
    return json({ ok: false, status: "unauthenticated", correlation_id: correlationId }, 401, cors);
  }

  // Scoped SELECT: RLS decides visibility. A nonexistent file_id, a file_id
  // the caller cannot view, and a file_id that is not yet 'ready' are all
  // deliberately indistinguishable here - single query, single not-found
  // branch, no second lookup that could leak which case occurred.
  const { data: row, error: rowError } = await caller
    .from("file_assets")
    .select("id, object_key, mime_type, original_filename, status, entity_type, entity_id, purpose")
    .eq("id", input.file_id)
    .eq("status", "ready")
    .maybeSingle();

  if (rowError) {
    logEvent(correlationId, "internal_error", 500, performance.now() - startedAt);
    return json({ ok: false, status: "internal_error", correlation_id: correlationId }, 500, cors);
  }
  if (!row) {
    logEvent(correlationId, "evidence_not_found", 404, performance.now() - startedAt);
    return json({ ok: false, status: "evidence_not_found", correlation_id: correlationId }, 404, cors);
  }

  if (!isValidObjectKeyForFile(row.id, row.object_key)) {
    logEvent(correlationId, "storage_pointer_invalid", 500, performance.now() - startedAt);
    return json({ ok: false, status: "storage_pointer_invalid", correlation_id: correlationId }, 500, cors);
  }

  try {
    const r2 = getR2Client();
    if (r2.bucketName !== EXPECTED_BUCKET_NAME) {
      logEvent(correlationId, "storage_unavailable", 503, performance.now() - startedAt);
      return json({ ok: false, status: "storage_unavailable", correlation_id: correlationId }, 503, cors);
    }

    const presigned = await createPresignedGetUrl(r2.client, r2.bucketUrl, row.object_key);

    logEvent(correlationId, "ready", 200, performance.now() - startedAt);
    return json({
      ok: true,
      file_id: row.id,
      access_url: presigned.url,
      expires_in: presigned.expiresIn,
      mime_type: row.mime_type,
      original_filename: row.original_filename,
    }, 200, cors);
  } catch {
    logEvent(correlationId, "storage_unavailable", 503, performance.now() - startedAt);
    return json({ ok: false, status: "storage_unavailable", correlation_id: correlationId }, 503, cors);
  }
});
