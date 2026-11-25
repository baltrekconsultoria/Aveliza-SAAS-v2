const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
function response(code: string, status: number, cors: Record<string, string>, data: Record<string, unknown> = {}) {
  return new Response(JSON.stringify({ ok: status === 200, code, ...data }), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      ...cors,
    },
  });
}

export function createHandler(deps: {
  enabled: boolean; allowedActors: Set<string>; allowedOrigins: Set<string>;
  authenticate: ((jwt: string) => Promise<string | null>) | null;
  preflight: ((actor: string) => Promise<Record<string, unknown> | null>) | null;
}) {
const { enabled, allowedActors, allowedOrigins, authenticate, preflight } = deps;
return async (request: Request): Promise<Response> => {
  const origin = request.headers.get("Origin");
  const cors: Record<string, string> = {};
  // An Origin from the browser must be explicitly approved; bearer auth is
  // mandatory even from callers without an Origin header.
  if (origin && !allowedOrigins.has(origin)) return response("ORIGIN_NOT_ALLOWED", 403, {});
  if (origin) {
    cors["Access-Control-Allow-Origin"] = origin;
    cors["Access-Control-Allow-Methods"] = "POST, OPTIONS";
    cors["Access-Control-Allow-Headers"] = "authorization, apikey, content-type";
    cors["Vary"] = "Origin";
  }
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (!enabled) return response("PILOT_DISABLED", 404, cors);
  if (request.method !== "POST") return response("METHOD_NOT_ALLOWED", 405, cors);
  if (!authenticate || !preflight || allowedActors.size === 0 || allowedOrigins.size === 0) return response("SERVER_NOT_CONFIGURED", 503, cors);

  const authorization = request.headers.get("Authorization") ?? "";
  if (!/^Bearer [^ ]+$/.test(authorization)) return response("UNAUTHORIZED", 401, cors);
  const jwt = authorization.slice(7);
  let actor: string | null;
  try { actor = await authenticate(jwt); } catch { return response("AUTH_UNAVAILABLE", 503, cors); }
  if (!actor || !UUID.test(actor)) return response("UNAUTHORIZED", 401, cors);
  if (!allowedActors.has(actor.toLowerCase())) return response("FORBIDDEN", 403, cors);

  // Only one strict command exists, irrespective of supplied JSON fields.
  const length = Number(request.headers.get("content-length") ?? "0");
  if (!Number.isFinite(length) || length > 1024) return response("PAYLOAD_TOO_LARGE", 413, cors);
  let body: unknown;
  try {
    const raw = await request.text();
    if (new TextEncoder().encode(raw).length > 1024) return response("PAYLOAD_TOO_LARGE", 413, cors);
    body = JSON.parse(raw);
  } catch {
    return response("INVALID_BODY", 400, cors);
  }
  if (!body || typeof body !== "object" || Array.isArray(body) ||
      Object.keys(body).length !== 1 ||
      (body as Record<string, unknown>).operation !== "preflight") {
    return response("READ_ONLY_PREFLIGHT_ONLY", 403, cors);
  }
  const request_id = crypto.randomUUID();
  try {
    const v = await preflight(actor);
    if (!v) return response("FORBIDDEN", 403, cors, { request_id });
    if (["schema_present", "rls_forced", "client_select_grants_denied", "command_present"].some(k => typeof v[k] !== "boolean")) {
      return response("INVALID_PREFLIGHT_RESULT", 503, cors, { request_id });
    }
    const healthy = v.schema_present === true && v.rls_forced === true &&
      v.client_select_grants_denied === true && v.command_present === false;
    return response(healthy ? "PREFLIGHT_ONLY" : "PREFLIGHT_DRIFT", healthy ? 200 : 503, cors, {
      schema_present: v.schema_present === true,
      rls_forced: v.rls_forced === true,
      client_select_grants_denied: v.client_select_grants_denied === true,
      command_present: v.command_present === true,
      write_enabled: false,
      request_id,
    });
  } catch (e) {
    const pgCode = (e as { code?: unknown }).code;
    console.error("t2_inventory_pilot_preflight_failed", request_id, typeof pgCode === "string" && /^[0-9A-Z]{5}$/.test(pgCode) ? pgCode : "unknown");
    return response("INTERNAL_ERROR", 500, cors, { request_id });
  }
};
}
