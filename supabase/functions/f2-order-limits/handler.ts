// Records, for server-side validation, the commercial quantities of orders the caller can already read.
// It never trusts quantities from the browser: each order is read through p07-verified-order-read with the
// caller's own token, so every existing authorization applies. Returns order ids only, no commercial data.
export type Env = (name: string) => string | undefined;
type Json = Record<string, unknown>;

// Producción y el Preview de evaluación protegido por Vercel.
const ORIGINS = new Set(['https://avelizafase2.vercel.app', 'https://avelizafase2-evaluacion-alexiscasasrs-projects.vercel.app']);
const ITEM_ID = /^[1-9]\d{0,9}$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const MAX_ORDERS = 40;
const BUDGET_MS = 55_000;
const record = (v: unknown): Json | null => v && typeof v === 'object' && !Array.isArray(v) ? v as Json : null;

export function createOrderLimitsHandler(env: Env, requestFetch: typeof fetch = fetch) {
  return async (request: Request): Promise<Response> => {
    const origin = request.headers.get('Origin');
    const headers: Record<string, string> = { 'Cache-Control': 'no-store', Vary: 'Origin', 'Content-Type': 'application/json' };
    if (origin && ORIGINS.has(origin)) Object.assign(headers, { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info', 'Access-Control-Allow-Methods': 'POST, OPTIONS' });
    const reply = (status: number, body: Json) => new Response(JSON.stringify(body), { status, headers });
    if (!origin || !ORIGINS.has(origin)) return reply(403, { code: 'origin_forbidden' });
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
    if (request.method !== 'POST') return reply(405, { code: 'method_not_allowed' });
    const authorization = request.headers.get('Authorization');
    if (!authorization || !/^Bearer [^\s]+$/.test(authorization)) return reply(401, { code: 'unauthorized' });
    const url = env('SUPABASE_URL'), anon = env('SUPABASE_ANON_KEY'), service = env('SUPABASE_SERVICE_ROLE_KEY');
    if (!url || !anon || !service) return reply(503, { code: 'configuration_error' });
    const body = record(await request.json().catch((): null => null));
    const day = body?.delivery_date, ids = body?.header_ids;
    if (typeof day !== 'string' || !DAY.test(day) || !Array.isArray(ids) || !ids.length || ids.length > MAX_ORDERS || !ids.every(id => typeof id === 'string' && ITEM_ID.test(id))) return reply(400, { code: 'invalid_request' });
    const signal = AbortSignal.any([request.signal, AbortSignal.timeout(BUDGET_MS)]);
    const call = (path: string, init: RequestInit) => requestFetch(url + path, { ...init, redirect: 'error', cache: 'no-store', signal });
    try {
      const who = await call('/auth/v1/user', { headers: { Authorization: authorization, apikey: anon } });
      const actor = who.ok ? record(await who.json())?.id : null;
      if (typeof actor !== 'string') return reply(401, { code: 'unauthorized' });
      const rpc = (name: string, body: Json) => call('/rest/v1/rpc/' + name, { method: 'POST', headers: { Authorization: 'Bearer ' + service, apikey: service, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      // Orders with a still valid reference are not read again from SharePoint.
      const fresh = await rpc('f2_eval_fresh_order_limits', { p_actor: actor, p_day: day });
      const known = new Set(fresh.ok ? await fresh.json() as string[] : []);
      const lines: Json[] = [], recorded: string[] = [], failed: string[] = [];
      const requested = [...new Set(ids as string[])], cached = requested.filter(id => known.has(id)), unique = requested.filter(id => !known.has(id));
      for (let i = 0; i < unique.length; i += 4) {
        await Promise.all(unique.slice(i, i + 4).map(async id => {
          const read = async (extra: Record<string, string>) => {
            const response = await call('/functions/v1/p07-verified-order-read', { method: 'POST', headers: { Authorization: authorization, apikey: anon, Origin: origin, 'Content-Type': 'application/json' }, body: JSON.stringify({ header_id: id, delivery_date: day, ...extra }) }).catch((): null => null);
            return response?.ok ? record(await response.json().catch((): null => null)) : null;
          };
          // Site verification leaves the server proof. Without it only a read covered by an explicit order grant counts.
          let data = await read({ scope: 'site' });
          if (data?.logistics_proof !== 'recorded') data = await read({});
          const order = record(data?.order);
          if (data?.source !== 'sharepoint_live' || data.complete !== true || !order || order.id !== id || order.delivery_date !== day || !Array.isArray(order.lines)) { failed.push(id); return; }
          for (const raw of order.lines) {
            const line = record(raw);
            if (line && typeof line.id === 'string') lines.push({ orderId: id, lineId: line.id, unit: line.unit, quantity: line.quantity ?? null, male: line.male_quantity ?? null, female: line.female_quantity ?? null, product: line.product_name, birdType: line.bird_type,
              // Gallinas y pavos pueden identificarse solo por el proveedor; no se devuelve al navegador.
              supplier: line.supplier_name ?? null });
          }
          recorded.push(id);
        }));
      }
      if (recorded.length) {
        const saved = await rpc('f2_eval_record_order_limits', { p_actor: actor, p_day: day, p_orders: recorded, p_lines: lines });
        if (!saved.ok) return reply(saved.status === 403 ? 403 : 502, { code: 'record_failed' });
      }
      return reply(200, { recorded: [...cached, ...recorded], failed });
    } catch {
      return reply(502, { code: 'upstream_error' });
    }
  };
}
