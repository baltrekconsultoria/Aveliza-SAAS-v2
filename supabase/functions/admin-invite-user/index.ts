import { createClient } from "npm:@supabase/supabase-js@2";

type InviteInput = { email: string; displayName: string; role: "administrator" | "buyer" | "t1_programmer" | "driver" };

const json = (body: Record<string, unknown>, status: number, headers: HeadersInit = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", ...headers } });

function parseInput(value: unknown): InviteInput | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const body = value as Record<string, unknown>;
  if (Object.keys(body).length !== 3 || !Object.keys(body).every((key) => ["email", "displayName", "role"].includes(key))) return null;
  if (typeof body.email !== "string" || typeof body.displayName !== "string" || typeof body.role !== "string") return null;

  const email = body.email.trim().toLowerCase();
  const displayName = body.displayName.trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) return null;
  if (displayName.length < 2 || displayName.length > 60 || /[\x00-\x1F\x7F]/.test(displayName)) return null;
  if (body.role !== "administrator" && body.role !== "buyer" && body.role !== "t1_programmer" && body.role !== "driver") return null;
  return { email, displayName, role: body.role };
}

function isAlreadyExists(error: unknown) {
  const message = error && typeof error === "object" && typeof (error as { message?: unknown }).message === "string"
    ? (error as { message: string }).message.toLowerCase()
    : "";
  return message.includes("already") || message.includes("exists") || message.includes("registered");
}

function safeFailure(error: unknown, headers: HeadersInit = {}) {
  const message = error && typeof error === "object" && typeof (error as { message?: unknown }).message === "string"
    ? (error as { message: string }).message.toLowerCase()
    : "";
  if (message.includes("rate") || message.includes("too many") || message.includes("429")) return json({ ok: false, status: "rate_limited" }, 429, headers);
  return json({ ok: false, status: "unexpected" }, 500, headers);
}

Deno.serve(async (request) => {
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
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const appUrl = Deno.env.get("AVELIZA_APP_URL");
  if (!url || !serviceRoleKey || !anonKey || !appUrl) return json({ ok: false, status: "unexpected" }, 500, cors);

  let input: InviteInput | null;
  try { input = parseInput(await request.json()); } catch { input = null; }
  if (!input) return json({ ok: false, status: "invalid_input" }, 400, cors);

  const caller = createClient(url, anonKey, { global: { headers: { Authorization: authorization } }, auth: { persistSession: false, autoRefreshToken: false } });
  const admin = createClient(url, serviceRoleKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const jwt = authorization.slice("Bearer ".length);
  const { data: userData, error: userError } = await caller.auth.getUser(jwt);
  if (userError || !userData.user) return json({ ok: false, status: "unauthorized" }, 401, cors);

  const { data: callerProfile, error: callerProfileError } = await caller
    .from("profiles").select("role, is_active").eq("id", userData.user.id).maybeSingle();
  if (callerProfileError || !callerProfile || callerProfile.role !== "administrator" || callerProfile.is_active !== true) {
    return json({ ok: false, status: "forbidden" }, 403, cors);
  }

  const correlationId = crypto.randomUUID();
  let redirectTo: string;
  try { redirectTo = `${new URL(appUrl).origin}/accept-invite`; } catch { return json({ ok: false, status: "unexpected" }, 500, cors); }
  const { data: inviteData, error: inviteError } = await admin.auth.admin.inviteUserByEmail(input.email, {
    data: {
      display_name: input.displayName,
      role: input.role,
    },
    redirectTo,
  });
  if (inviteError) return isAlreadyExists(inviteError) ? json({ ok: false, status: "already_exists" }, 409, cors) : safeFailure(inviteError, cors);
  if (!inviteData.user) return json({ ok: false, status: "unexpected" }, 500, cors);

  const { error: roleError } = await caller.rpc("admin_set_user_role", {
    target_user_id: inviteData.user.id, new_role: input.role, correlation_id: correlationId,
  });
  if (roleError) return json({ ok: false, status: "profile_provisioning_failed", correlation_id: correlationId }, 500, cors);

  const { error: activeError } = await caller.rpc("admin_set_user_active", {
    target_user_id: inviteData.user.id, active: true, correlation_id: correlationId,
  });
  if (activeError) return json({ ok: false, status: "profile_provisioning_failed", correlation_id: correlationId }, 500, cors);

  return json({ ok: true, status: "invited", correlation_id: correlationId }, 201, cors);
});
