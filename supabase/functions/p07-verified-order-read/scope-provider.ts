// Server-side adapter candidate. The RPC must enforce the JWT session, profile,
// object and day; the client-supplied actor is never sent as authority.
export function createScopeProvider(supabaseUrl: string, publishableKey: string, requestFetch: typeof fetch = fetch, timeoutMs=5000) {
  const endpoint = new URL('/rest/v1/rpc/p07_verified_order_scope_v1', supabaseUrl);
  if (endpoint.protocol !== 'https:' || !publishableKey) throw new Error('invalid_scope_configuration');
  return async (input: { actor: string; authorization: string; module: 'sales'; day: string; headerId: string | null; signal?:AbortSignal }): Promise<boolean> => {
    // Until scoped candidate listing exists, a null object is always denied.
    if (input.module !== 'sales' || !input.headerId) return false;
    const response = await requestFetch(endpoint, { method:'POST', redirect:'error', cache:'no-store',
      headers: { Authorization: input.authorization, apikey: publishableKey, 'Content-Type':'application/json' },
      body: JSON.stringify({ p_delivery_date:input.day, p_header_id:input.headerId }),signal:input.signal?AbortSignal.any([input.signal,AbortSignal.timeout(timeoutMs)]):AbortSignal.timeout(timeoutMs) });
    if (!response.ok) return false;
    try { return await response.json() === true; } catch { return false; }
  };
}

export function createDayListProvider(supabaseUrl:string,publishableKey:string,requestFetch:typeof fetch=fetch,timeoutMs=5000) {
  const endpoint=new URL('/rest/v1/rpc/f2_can_list_day',supabaseUrl);
  if(endpoint.protocol!=='https:'||!publishableKey)throw new Error('invalid_scope_configuration');
  return async (input:{authorization:string;day:string;signal?:AbortSignal}):Promise<boolean>=>{
    const response=await requestFetch(endpoint,{method:'POST',redirect:'error',cache:'no-store',headers:{Authorization:input.authorization,apikey:publishableKey,'Content-Type':'application/json'},body:JSON.stringify({p_day:input.day}),signal:input.signal?AbortSignal.any([input.signal,AbortSignal.timeout(timeoutMs)]):AbortSignal.timeout(timeoutMs)});
    if(!response.ok)return false;
    try{return await response.json()===true;}catch{return false;}
  };
}

export function createGrantedIdsProvider(supabaseUrl:string,publishableKey:string,requestFetch:typeof fetch=fetch,timeoutMs=5000) {
  const endpoint=new URL('/rest/v1/rpc/p07_verified_order_granted_ids_v1',supabaseUrl);
  if(endpoint.protocol!=='https:'||!publishableKey)throw new Error('invalid_scope_configuration');
  return async (input:{authorization:string;day:string;cursor:string|null;signal?:AbortSignal}):Promise<{ids:string[];has_more:boolean;next_cursor:string|null}>=>{
    const response=await requestFetch(endpoint,{method:'POST',redirect:'error',cache:'no-store',headers:{Authorization:input.authorization,apikey:publishableKey,'Content-Type':'application/json'},body:JSON.stringify({p_delivery_date:input.day,p_after_header_id:input.cursor}),signal:input.signal?AbortSignal.any([input.signal,AbortSignal.timeout(timeoutMs)]):AbortSignal.timeout(timeoutMs)});
    if(response.status===400||response.status===403)throw Object.assign(new Error('scope_forbidden'),{name:'ScopeForbidden'});
    if(!response.ok)throw new Error('scope_unavailable');
    const value=await response.json();
    if(!value||!Array.isArray(value.ids)||value.ids.length>100||typeof value.has_more!=='boolean'||value.ids.some((x:unknown)=>typeof x!=='string'||! /^[1-9]\d{0,9}$/.test(x))||new Set(value.ids).size!==value.ids.length||!(value.next_cursor===null||(value.has_more===true&&value.ids.length===100&&value.next_cursor===value.ids.at(-1))))throw new Error('scope_unavailable');
    if(value.has_more!==(value.next_cursor!==null)||value.ids.some((x:string,i:number)=>i>0&&value.ids[i-1]>=x)||(input.cursor!==null&&value.ids.some((x:string)=>x<=input.cursor)))throw new Error('scope_unavailable');
    return value;
  };
}

/** Scoped, read-only T2 commercial context. Null means unavailable or denied; never grants an order. */
export function createCommercialSiteScopeProvider(supabaseUrl:string,publishableKey:string,requestFetch:typeof fetch=fetch,timeoutMs=5000) {
 const endpoint=new URL('/rest/v1/rpc/f2_commercial_site_scope',supabaseUrl);
 if(endpoint.protocol!=='https:'||!publishableKey)throw new Error('invalid_scope_configuration');
 return async(input:{authorization:string;day:string;signal?:AbortSignal}):Promise<{day:string;siteId:string;zones:string[]}|null>=>{
  const response=await requestFetch(endpoint,{method:'POST',redirect:'error',cache:'no-store',headers:{Authorization:input.authorization,apikey:publishableKey,'Content-Type':'application/json'},body:JSON.stringify({p_day:input.day}),signal:input.signal?AbortSignal.any([input.signal,AbortSignal.timeout(timeoutMs)]):AbortSignal.timeout(timeoutMs)});
  if(!response.ok)return null;
  const value=await response.json().catch(()=>null);
  if(!value||value.day!==input.day||typeof value.siteId!=='string'||!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value.siteId)||!Array.isArray(value.zones)||value.zones.some((z:unknown)=>typeof z!=='string'||!z||z!==z.trim().toUpperCase())||new Set(value.zones).size!==value.zones.length)return null;
  return {day:value.day,siteId:value.siteId,zones:[...value.zones].sort()};
 };
}
