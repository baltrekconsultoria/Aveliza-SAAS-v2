// Server-side adapter candidate. The RPC must enforce the JWT session, profile,
// object and day; the client-supplied actor is never sent as authority.
export function createScopeProvider(supabaseUrl: string, publishableKey: string, requestFetch: typeof fetch = fetch) {
  const endpoint = new URL('/rest/v1/rpc/p07_verified_order_scope_v1', supabaseUrl);
  if (endpoint.protocol !== 'https:' || !publishableKey) throw new Error('invalid_scope_configuration');
  return async (input: { actor: string; authorization: string; module: 'sales'; day: string; headerId: string | null }): Promise<boolean> => {
    // Until scoped candidate listing exists, a null object is always denied.
    if (input.module !== 'sales' || !input.headerId) return false;
    const response = await requestFetch(endpoint, { method:'POST', redirect:'error', cache:'no-store',
      headers: { Authorization: input.authorization, apikey: publishableKey, 'Content-Type':'application/json' },
      body: JSON.stringify({ p_delivery_date:input.day, p_header_id:input.headerId }) });
    if (!response.ok) return false;
    try { return await response.json() === true; } catch { return false; }
  };
}

export function createGrantedIdsProvider(supabaseUrl:string,publishableKey:string,requestFetch:typeof fetch=fetch) {
  const endpoint=new URL('/rest/v1/rpc/p07_verified_order_granted_ids_v1',supabaseUrl);
  if(endpoint.protocol!=='https:'||!publishableKey)throw new Error('invalid_scope_configuration');
  return async (input:{authorization:string;day:string}):Promise<{ids:string[];has_more:boolean}>=>{
    const response=await requestFetch(endpoint,{method:'POST',redirect:'error',cache:'no-store',headers:{Authorization:input.authorization,apikey:publishableKey,'Content-Type':'application/json'},body:JSON.stringify({p_delivery_date:input.day})});
    if(!response.ok)throw new Error('scope_unavailable');
    const value=await response.json();
    if(!value||!Array.isArray(value.ids)||value.ids.length>100||typeof value.has_more!=='boolean'||value.ids.some((x:unknown)=>typeof x!=='string'||! /^[1-9]\d{0,9}$/.test(x))||new Set(value.ids).size!==value.ids.length)throw new Error('scope_unavailable');
    return value;
  };
}
