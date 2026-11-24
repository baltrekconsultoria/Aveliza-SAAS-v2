// INT-04 A2 Canary: read-only inventory *metadata*, NEVER inventory mutations.
// Source only. Do not deploy until A1, owner approval and protected QA origin.
// No request body can set actor or ask for a write. Feature gate defaults OFF.
import { createClient } from "npm:@supabase/supabase-js@2.110.8";
import postgres from "npm:postgres@3.4.7";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const enabled = Deno.env.get("T2_INVENTORY_PILOT_PREFLIGHT_ENABLED") === "true";
const allowedActors = new Set(
  (Deno.env.get("T2_INVENTORY_PILOT_ADMIN_IDS") ?? "")
    .split(",").map(x => x.trim().toLowerCase()).filter(x => UUID.test(x)),
);
const allowedOrigins = new Set(
  (Deno.env.get("T2_INVENTORY_PILOT_QA_ORIGINS") ?? "")
    .split(",").map(x => x.trim()).filter(Boolean),
);
const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
const publishable = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
const dbUrl = Deno.env.get("T2_INVENTORY_PILOT_DB_URL") ?? "";
const auth = supabaseUrl && publishable ? createClient(supabaseUrl, publishable, {
  auth: { persistSession: false, autoRefreshToken: false },
}) : null;
const sql = dbUrl ? postgres(dbUrl, {
  max: 1, prepare: false, idle_timeout: 5, connect_timeout: 8,
}) : null;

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

Deno.serve(async (request: Request): Promise<Response> => {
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
  if (!auth || !sql || allowedActors.size === 0) return response("SERVER_NOT_CONFIGURED", 503, cors);

  const authorization = request.headers.get("Authorization") ?? "";
  if (!/^Bearer [^ ]+$/.test(authorization)) return response("UNAUTHORIZED", 401, cors);
  const jwt = authorization.slice(7);
  const { data, error } = await auth.auth.getUser(jwt);
  if (error || !data.user || !UUID.test(data.user.id)) return response("UNAUTHORIZED", 401, cors);
  if (!allowedActors.has(data.user.id.toLowerCase())) return response("FORBIDDEN", 403, cors);

  // Only one strict command exists, irrespective of supplied JSON fields.
  const length = Number(request.headers.get("content-length") ?? "0");
  if (!Number.isFinite(length) || length > 1024) return response("PAYLOAD_TOO_LARGE", 413, cors);
  let body: unknown;
  try {
    const raw = await request.text();
    if (raw.length > 1024) return response("PAYLOAD_TOO_LARGE", 413, cors);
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
    return await sql.begin("read only", async tx => {
    await tx`SET LOCAL statement_timeout = '5s'`;
    const profiles = await tx`SELECT 1 AS eligible FROM public.profiles
      WHERE id=${data.user.id}::uuid AND is_active=true AND role::text='administrator' LIMIT 1`;
    if (profiles.length !== 1) return response("FORBIDDEN", 403, cors);

    // Catalog-only checks: no inventory rows, customer records, or Graph data.
    const rows = await tx`
      WITH required(name) AS (
        VALUES ('inventory_buckets'),('inventory_demands'),('inventory_arrivals'),
          ('inventory_receipts'),('inventory_reservations'),('inventory_reservation_lines'),
          ('inventory_returns'),('inventory_operation_receipts'),('inventory_audit_events')
      ), present AS (
        SELECT r.name, c.oid, c.relrowsecurity, c.relforcerowsecurity
        FROM required r
        LEFT JOIN pg_catalog.pg_namespace n ON n.nspname='t2'
        LEFT JOIN pg_catalog.pg_class c ON c.relnamespace=n.oid AND c.relname=r.name AND c.relkind='r'
      )
      SELECT
        count(*) FILTER (WHERE oid IS NOT NULL)=9 AS schema_present,
        count(*) FILTER (WHERE oid IS NOT NULL AND relrowsecurity AND relforcerowsecurity)=9 AS rls_forced,
        count(*) FILTER (WHERE oid IS NOT NULL)=9 AND count(*) FILTER (WHERE oid IS NOT NULL AND (
          has_table_privilege('anon',oid,'SELECT') OR
          has_table_privilege('authenticated',oid,'SELECT') OR
          has_table_privilege('service_role',oid,'SELECT')
        ))=0 AS client_select_grants_denied,
        to_regprocedure('t2.private_inventory_command(uuid,text,jsonb,uuid)') IS NOT NULL AS command_present
      FROM present`;
    const v = rows[0] ?? {};
    return response("PREFLIGHT_ONLY", 200, cors, {
      schema_present: v.schema_present === true,
      rls_forced: v.rls_forced === true,
      client_select_grants_denied: v.client_select_grants_denied === true,
      command_present: v.command_present === true,
      write_enabled: false,
      request_id,
    });
    });
  } catch (e) {
    const pgCode = (e as { code?: unknown }).code;
    console.error("t2_inventory_pilot_preflight_failed", request_id, typeof pgCode === "string" && /^[0-9A-Z]{5}$/.test(pgCode) ? pgCode : "unknown");
    return response("INTERNAL_ERROR", 500, cors, { request_id });
  }
});
