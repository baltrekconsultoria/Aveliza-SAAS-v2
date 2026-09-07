import { createClient } from "npm:@supabase/supabase-js@2.110.8";
import { getR2Client, R2ConfigurationError } from "../_shared/r2Client.ts";

// Foundation health/connectivity check for Cloudflare R2. Confirms the
// configured bucket is reachable via a signed S3 HeadBucket request. Does
// NOT list or read any object. See docs/R2_INTEGRATION.md for scope and the
// planned evolution (upload, view, download, delete, signed URLs, metadata).

type HealthStatus =
  | "connected"
  | "unauthorized_r2_credentials"
  | "bucket_not_found"
  | "unreachable"
  | "configuration_error"
  | "unexpected";

const R2_HEAD_TIMEOUT_MS = 5000;

const json = (body: Record<string, unknown>, status: number, headers: HeadersInit = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", ...headers } });

// Logs only non-sensitive fields. Never pass: Authorization/JWT values,
// R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, signed requests/headers,
// presigned URLs, or any other secret content.
function logR2Event(correlationId: string, category: HealthStatus, httpStatus: number | null, latencyMs: number) {
  console.log(JSON.stringify({
    fn: "r2-health",
    correlation_id: correlationId,
    category,
    http_status: httpStatus,
    latency_ms: Math.round(latencyMs),
  }));
}

Deno.serve(async (request) => {
  const allowedOrigins = (Deno.env.get("AVELIZA_ALLOWED_ORIGINS") ?? "http://localhost:3000")
    .split(",").map((origin) => origin.trim()).filter(Boolean);
  const origin = request.headers.get("Origin");
  const cors = origin && allowedOrigins.includes(origin)
    ? { "Access-Control-Allow-Origin": origin, "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "GET, OPTIONS", Vary: "Origin" }
    : {};

  if (request.method === "OPTIONS") return origin && !allowedOrigins.includes(origin) ? json({ ok: false, status: "forbidden" }, 403) : new Response(null, { status: 204, headers: cors });
  if (origin && !allowedOrigins.includes(origin)) return json({ ok: false, status: "forbidden" }, 403);
  if (request.method !== "GET") return json({ ok: false, status: "invalid_input" }, 405, cors);

  const authorization = request.headers.get("Authorization");
  if (!authorization?.startsWith("Bearer ")) return json({ ok: false, status: "unauthorized" }, 401, cors);

  const url = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  if (!url || !anonKey) return json({ ok: false, status: "unexpected" }, 500, cors);

  const caller = createClient(url, anonKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const jwt = authorization.slice("Bearer ".length);
  const { data: userData, error: userError } = await caller.auth.getUser(jwt);
  if (userError || !userData.user) return json({ ok: false, status: "unauthorized" }, 401, cors);

  const { data: callerProfile, error: callerProfileError } = await caller
    .from("profiles").select("role, is_active").eq("id", userData.user.id).maybeSingle();
  if (callerProfileError || !callerProfile || callerProfile.role !== "administrator" || callerProfile.is_active !== true) {
    return json({ ok: false, status: "forbidden" }, 403, cors);
  }

  const correlationId = crypto.randomUUID();
  const startedAt = performance.now();

  try {
    const { client, bucketUrl } = getR2Client();
    const response = await client.fetch(bucketUrl, {
      method: "HEAD",
      signal: AbortSignal.timeout(R2_HEAD_TIMEOUT_MS),
    });
    const latencyMs = performance.now() - startedAt;

    let status: HealthStatus;
    let httpStatusForClient: number;
    if (response.ok) {
      status = "connected";
      httpStatusForClient = 200;
    } else if (response.status === 401 || response.status === 403) {
      status = "unauthorized_r2_credentials";
      httpStatusForClient = 502;
    } else if (response.status === 404) {
      status = "bucket_not_found";
      httpStatusForClient = 502;
    } else {
      status = "unreachable";
      httpStatusForClient = 503;
    }

    logR2Event(correlationId, status, response.status, latencyMs);
    return json({ ok: status === "connected", status, correlation_id: correlationId, latency_ms: Math.round(latencyMs) }, httpStatusForClient, cors);
  } catch (error) {
    const latencyMs = performance.now() - startedAt;
    const status: HealthStatus = error instanceof R2ConfigurationError
      ? "configuration_error"
      : error instanceof DOMException && error.name === "TimeoutError"
      ? "unreachable"
      : "unexpected";

    logR2Event(correlationId, status, null, latencyMs);
    const httpStatusForClient = status === "unreachable" ? 503 : 500;
    return json({ ok: false, status, correlation_id: correlationId, latency_ms: Math.round(latencyMs) }, httpStatusForClient, cors);
  }
});
