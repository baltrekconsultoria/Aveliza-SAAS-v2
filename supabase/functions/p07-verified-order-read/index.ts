// Local candidate only; do not deploy until scope RPC and permissions are certified.
import {createQaReadHandler} from './handler.ts';
import {createScopeProvider,createGrantedIdsProvider,createCommercialSiteScopeProvider} from './scope-provider.ts';
const env=(name:string)=>Deno.env.get(name);
const url=env('SUPABASE_URL');
const key=env('SUPABASE_ANON_KEY');
if(!url||!key)throw new Error('scope_configuration_missing');
Deno.serve(createQaReadHandler(env,fetch,createScopeProvider(url,key,fetch),createGrantedIdsProvider(url,key,fetch),undefined,createCommercialSiteScopeProvider(url,key,fetch)));
