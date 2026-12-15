// Read-only delivery zone lookup for orders the caller is already allowed to read.
// Reads only `cliente` from the order header and the name/zone columns of TBM_CLIENTE.
// Returns zones keyed by order id; customer names never leave this function.
export type Env = (name: string) => string | undefined;
export type ZoneStatus = 'available' | 'empty' | 'no_customer' | 'not_found' | 'ambiguous';
type Json = Record<string, unknown>;

const GRAPH = 'https://graph.microsoft.com';
const SITE = 'baltrek.sharepoint.com,98f47bfa-d1d6-41d1-8a79-fe8289f7b6c9,84397a7c-45fd-49e7-92d8-baa51abf699f';
const HEADER_LIST = 'aad2d504-bf05-4cef-a14b-17dc69068aa5';
const CUSTOMER_LIST = 'TBM_CLIENTE';
const UUID = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const ITEM_ID = /^[1-9]\d{0,9}$/;
const BUDGET_MS = 25_000;

class Failure extends Error { constructor(readonly status: number, readonly code: string) { super(code); } }
const record = (v: unknown): Json | null => v && typeof v === 'object' && !Array.isArray(v) ? v as Json : null;
const norm = (v: string) => v.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[_\s]+/g, ' ').trim().toLowerCase();

async function inBatches<T, R>(items: readonly T[], size: number, run: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = [];
  for (let i = 0; i < items.length; i += size) out.push(...await Promise.all(items.slice(i, i + size).map(run)));
  return out;
}

export function createZonesHandler(env: Env, requestFetch: typeof fetch = fetch) {
  return async (request: Request): Promise<Response> => {
    const allowed = new Set(['https://avelizafase2.vercel.app']);
    const origin = request.headers.get('Origin');
    const headers = new Headers({ 'Cache-Control': 'no-store', Vary: 'Origin' });
    if (origin && allowed.has(origin)) {
      headers.set('Access-Control-Allow-Origin', origin);
      headers.set('Access-Control-Allow-Headers', 'authorization, apikey, content-type, x-client-info');
      headers.set('Access-Control-Allow-Methods', 'POST, OPTIONS');
    }
    const reply = (status: number, body: Json) => new Response(JSON.stringify(body), {
      status, headers: { ...Object.fromEntries(headers), 'Content-Type': 'application/json' },
    });
    if (!origin || !allowed.has(origin)) return reply(403, { code: 'origin_forbidden' });
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
    if (request.method !== 'POST') return reply(405, { code: 'method_not_allowed' });
    const authorization = request.headers.get('Authorization');
    if (!authorization || !/^Bearer [^\s]+$/.test(authorization)) return reply(401, { code: 'unauthorized' });

    const signal = AbortSignal.any([request.signal, AbortSignal.timeout(BUDGET_MS)]);
    const call = (url: string | URL, init: RequestInit) => requestFetch(url, { ...init, redirect: 'error', cache: 'no-store', signal });
    const need = (name: string, pattern?: RegExp) => {
      const value = env(name)?.trim();
      if (!value || (pattern && !pattern.test(value))) throw new Failure(503, 'configuration_error');
      return value;
    };
    const json = async (response: Response, code: string) => {
      const body = record(await response.json().catch((): null => null));
      if (!body) throw new Failure(502, code);
      return body;
    };

    try {
      const supabase = need('SUPABASE_URL').replace(/\/+$/, '');
      const auth = { Authorization: authorization, apikey: need('SUPABASE_ANON_KEY') };
      const who = await call(supabase + '/auth/v1/user', { method: 'GET', headers: auth });
      if (!who.ok) throw new Failure(401, 'unauthorized');
      const user = await json(who, 'authorization_unavailable');
      if (typeof user.id !== 'string' || !UUID.test(user.id) || user.role !== 'authenticated' || user.is_anonymous === true) throw new Failure(401, 'unauthorized');

      const text = await request.text();
      if (text.length > 2048) throw new Failure(400, 'invalid_input');
      let input: Json | null = null;
      try { input = record(JSON.parse(text)); } catch { throw new Failure(400, 'invalid_input'); }
      const day = input?.delivery_date, ids = input?.header_ids;
      if (!input || Object.keys(input).some(k => k !== 'delivery_date' && k !== 'header_ids')
        || typeof day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(day)
        || !Array.isArray(ids) || ids.length < 1 || ids.length > 100
        || ids.some(id => typeof id !== 'string' || !ITEM_ID.test(id)) || new Set(ids).size !== ids.length) throw new Failure(400, 'invalid_input');
      const headerIds = ids as string[];

      // Every order must pass the same server scope that protects the order read itself.
      const checks = await inBatches(headerIds, 8, async id => {
        const response = await call(supabase + '/rest/v1/rpc/p07_verified_order_scope_v1', {
          method: 'POST', headers: { ...auth, 'Content-Type': 'application/json' },
          body: JSON.stringify({ p_delivery_date: day, p_header_id: id }),
        });
        return response.ok && await response.json().catch(() => false) === true;
      });
      if (checks.some(ok => !ok)) throw new Failure(403, 'forbidden');

      if (need('WAREHOUSE_T2_MS_SITE_ID') !== SITE) throw new Failure(503, 'configuration_error');
      const tokenResponse = await call('https://login.microsoftonline.com/' + need('WAREHOUSE_T2_MS_TENANT_ID', UUID) + '/oauth2/v2.0/token', {
        method: 'POST', // OAuth only; every Graph operation below is GET.
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ grant_type: 'client_credentials', scope: GRAPH + '/.default',
          client_id: need('WAREHOUSE_T2_MS_CLIENT_ID', UUID), client_secret: need('WAREHOUSE_T2_MS_CLIENT_SECRET') }),
      });
      if (!tokenResponse.ok) throw new Failure(503, 'microsoft_unauthorized');
      const token = (await json(tokenResponse, 'microsoft_unauthorized')).access_token;
      if (typeof token !== 'string' || !token) throw new Failure(502, 'microsoft_unauthorized');

      const graph = async (path: string, parameters: Record<string, string>, stage: string) => {
        const url = new URL('/v1.0/sites/' + encodeURIComponent(SITE) + path, GRAPH);
        url.search = new URLSearchParams(parameters).toString();
        const response = await call(url, { method: 'GET', headers: { Authorization: 'Bearer ' + token, Prefer: 'HonorNonIndexedQueriesWarningMayFailRandomly' } });
        if (!response.ok) throw new Failure(502, stage + '_' + response.status);
        return json(response, stage + '_unreadable');
      };

      const lists = await graph('/lists', { $filter: "displayName eq '" + CUSTOMER_LIST + "'", $select: 'id,displayName' }, 'customer_list');
      const list = Array.isArray(lists.value) && lists.value.length === 1 ? record(lists.value[0]) : null;
      if (!list || typeof list.id !== 'string' || !UUID.test(list.id)) throw new Failure(502, 'customer_list_not_found');
      const columnPage = await graph('/lists/' + list.id + '/columns', { $top: '200' }, 'customer_columns');
      const columns = (Array.isArray(columnPage.value) ? columnPage.value : []).map(record)
        .filter((c): c is Json => !!c && typeof c.name === 'string' && /^[A-Za-z0-9_]+$/.test(c.name) && typeof c.displayName === 'string');
      const zoneColumns = columns.filter(c => /^zona( de)? entrega$/.test(norm(c.displayName as string)));
      if (zoneColumns.length !== 1) throw new Failure(502, 'zone_column_unresolved');
      const zoneColumn = zoneColumns[0].name as string;
      const named = columns.filter(c => /^(nombre( del?)? )?(cliente|razon social)$|^nombre$/.test(norm(c.displayName as string))).map(c => c.name as string);
      const nameColumns = [...new Set([...named, 'Title'])].filter(name => name !== zoneColumn);

      const customers = await inBatches(headerIds, 8, async id => {
        const item = await graph('/lists/' + HEADER_LIST + '/items/' + id, { $select: 'id', $expand: 'fields($select=cliente)' }, 'order_header');
        const value = record(item.fields)?.cliente;
        return { id, customer: typeof value === 'string' ? value.trim() : '' };
      });

      const lookup = async (customer: string): Promise<{ zone: string | null; status: ZoneStatus }> => {
        for (const column of nameColumns) {
          const page = await graph('/lists/' + list.id + '/items', {
            $filter: 'fields/' + column + " eq '" + customer.replaceAll("'", "''") + "'",
            $select: 'id', $expand: 'fields($select=' + column + ',' + zoneColumn + ')', $top: '5',
          }, 'customer_query');
          const rows = Array.isArray(page.value) ? page.value : [];
          if (!rows.length) continue;
          if (page['@odata.nextLink']) return { zone: null, status: 'ambiguous' };
          const zones = new Set(rows.map(row => {
            const value = record(record(row)?.fields)?.[zoneColumn];
            return typeof value === 'string' ? value.trim() : '';
          }));
          if (zones.size > 1) return { zone: null, status: 'ambiguous' };
          const zone = [...zones][0];
          return zone && zone.length <= 80 ? { zone, status: 'available' } : { zone: null, status: 'empty' };
        }
        return { zone: null, status: 'not_found' };
      };
      const names = [...new Set(customers.map(c => c.customer).filter(Boolean))];
      const found = new Map((await inBatches(names, 8, async name => [name, await lookup(name)] as const)));
      return reply(200, {
        delivery_date: day,
        zones: customers.map(c => ({ header_id: c.id, ...(c.customer ? found.get(c.customer)! : { zone: null, status: 'no_customer' }) })),
      });
    } catch (error) {
      if (error instanceof Failure) return reply(error.status, { code: error.code });
      return reply(502, { code: signal.aborted ? 'timeout' : 'read_failed' });
    }
  };
}
