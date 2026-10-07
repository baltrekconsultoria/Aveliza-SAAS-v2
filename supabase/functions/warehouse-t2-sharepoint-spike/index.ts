import { createClient } from "npm:@supabase/supabase-js@2.110.8";
import {
  classifyMicrosoftHttpStatus,
  classifyMicrosoftRequestFailure,
  readWarehouseT2SharePointSpikeConfig,
  type WarehouseT2SharePointSpikeStatus,
  WarehouseT2SharePointSpikeConfigurationError,
} from "../_shared/warehouseT2SharePointSpike.ts";

const MICROSOFT_TIMEOUT_MS = 5000;

const json = (body: Record<string, unknown>, status: number, headers: HeadersInit = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", ...headers } });

// This event deliberately excludes Microsoft tokens, secrets, Authorization
// headers, URLs and response bodies. HTTP status is sufficient for diagnosis.
function logSpikeEvent(
  correlationId: string,
  category: WarehouseT2SharePointSpikeStatus,
  httpStatus: number | null,
  latencyMs: number,
) {
  console.log(JSON.stringify({
    fn: "warehouse-t2-sharepoint-spike",
    correlation_id: correlationId,
    category,
    http_status: httpStatus,
    latency_ms: Math.round(latencyMs),
  }));
}

function responseStatus(category: WarehouseT2SharePointSpikeStatus): number {
  if (category === "connected") return 200;
  if (category === "configuration_error" || category === "unexpected") return 500;
  if (category === "timeout") return 504;
  return 503;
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

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY");
  if (!supabaseUrl || !supabaseAnonKey) return json({ ok: false, status: "unexpected" }, 500, cors);

  const caller = createClient(supabaseUrl, supabaseAnonKey, {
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
    const config = readWarehouseT2SharePointSpikeConfig((name) => Deno.env.get(name));
    const tokenResponse = await fetch(
      `https://login.microsoftonline.com/${encodeURIComponent(config.tenantId)}/oauth2/v2.0/token`,
      {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          client_id: config.clientId,
          client_secret: config.clientSecret,
          grant_type: "client_credentials",
          scope: "https://graph.microsoft.com/.default",
        }),
        signal: AbortSignal.timeout(MICROSOFT_TIMEOUT_MS),
      },
    );

    if (!tokenResponse.ok) {
      const category = tokenResponse.status === 400 ? "configuration_error" : classifyMicrosoftHttpStatus(tokenResponse.status);
      logSpikeEvent(correlationId, category, tokenResponse.status, performance.now() - startedAt);
      return json({ ok: false, status: category, correlation_id: correlationId, latency_ms: Math.round(performance.now() - startedAt) }, responseStatus(category), cors);
    }

    const tokenPayload = await tokenResponse.json() as { access_token?: unknown };
    if (typeof tokenPayload.access_token !== "string" || tokenPayload.access_token.length === 0) {
      logSpikeEvent(correlationId, "unexpected", tokenResponse.status, performance.now() - startedAt);
      return json({ ok: false, status: "unexpected", correlation_id: correlationId, latency_ms: Math.round(performance.now() - startedAt) }, 500, cors);
    }

    // The spike makes exactly one Graph request. It is deliberately GET-only
    // and reads the Site resource only; it never reads list items or writes.
    const graphResponse = await fetch(
      `https://graph.microsoft.com/v1.0/sites/${encodeURIComponent(config.siteId)}`,
      {
        method: "GET",
        headers: { Authorization: `Bearer ${tokenPayload.access_token}` },
        signal: AbortSignal.timeout(MICROSOFT_TIMEOUT_MS),
      },
    );
    const latencyMs = performance.now() - startedAt;
    const category = graphResponse.ok ? "connected" : classifyMicrosoftHttpStatus(graphResponse.status);
    logSpikeEvent(correlationId, category, graphResponse.status, latencyMs);
    return json({ ok: category === "connected", status: category, correlation_id: correlationId, latency_ms: Math.round(latencyMs) }, responseStatus(category), cors);
  } catch (error) {
    const latencyMs = performance.now() - startedAt;
    const category = error instanceof WarehouseT2SharePointSpikeConfigurationError
      ? "configuration_error"
      : classifyMicrosoftRequestFailure(error);
    logSpikeEvent(correlationId, category, null, latencyMs);
    return json({ ok: false, status: category, correlation_id: correlationId, latency_ms: Math.round(latencyMs) }, responseStatus(category), cors);
  }
});
