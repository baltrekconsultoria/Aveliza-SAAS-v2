// INT-04 A2 Canary: read-only inventory *metadata*, NEVER inventory mutations.
// Source only. Do not deploy until A1, owner approval and protected QA origin.
// No request body can set actor or ask for a write. Feature gate defaults OFF.
import { createClient } from "npm:@supabase/supabase-js@2.110.8";
import postgres from "npm:postgres@3.4.7";

import { createHandler } from "./handler.ts";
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
const dbCa = (Deno.env.get("T2_INVENTORY_PILOT_DB_CA") ?? "").trim();
function validDbConfig(): boolean {
  try {
    const u = new URL(dbUrl);
    return u.protocol === "postgresql:" &&
      u.hostname === "aws-1-us-west-2.pooler.supabase.com" &&
      u.port === "5432" && u.pathname === "/postgres" &&
      u.username === "aveliza_t2_canary_ro.tvwjtuotawpamkgtiote" &&
      !!u.password && u.search === "?sslmode=verify-full" && !u.hash &&
      dbCa.startsWith("-----BEGIN CERTIFICATE-----") &&
      dbCa.endsWith("-----END CERTIFICATE-----");
  } catch { return false; }
}
// Explicit CA and hostname verification; no insecure fallback.
// Remove sslmode from URI so postgres.js cannot override explicit TLS options.
const sql = enabled && validDbConfig() ? postgres(dbUrl.split("?")[0], {
  ssl: { ca: dbCa, rejectUnauthorized: true, servername: "aws-1-us-west-2.pooler.supabase.com" },
  max: 1, prepare: false, idle_timeout: 5, connect_timeout: 8,
}) : null;

Deno.serve(createHandler({
  enabled, allowedActors, allowedOrigins,
  authenticate: auth ? async jwt => {
    const { data, error } = await auth.auth.getUser(jwt);
    if (error && error.status && error.status >= 500) throw error;
    return error || !data.user || data.user.is_anonymous ? null : data.user.id;
  } : null,
  preflight: sql ? async actor => {
    return await sql.begin("read only", async tx => {
    await tx`SET LOCAL statement_timeout = '5s'`;
    const role = await tx`SELECT current_user = 'aveliza_t2_canary_ro' AND session_user = current_user AS role_ok`;
    if (role[0]?.role_ok !== true) throw new Error('CANARY_ROLE_MISMATCH');
    await tx`SELECT pg_catalog.set_config('aveliza.canary_actor', ${actor}, true)`;
    const profiles = await tx`SELECT 1 AS eligible FROM public.profiles
      WHERE id=${actor}::uuid AND is_active=true AND role::text='administrator' LIMIT 1`;
    if (profiles.length !== 1) return null;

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
        EXISTS(SELECT 1 FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='t2' AND p.proname='private_inventory_command') AS command_present
      FROM present`;
    return rows[0] ?? null;
    });
  } : null,
}));
