import {useMemo} from 'react';
import {supabase} from '../lib/supabase';
import {P07T1ReadPanel} from '../features/warehouseT2/P07T1ReadPanel';
import {createMinimalRouteCandidate} from '../features/warehouseT2/intF037MinimalRoute';
import {createProvisionalMinimalRouteTransport,MINIMAL_T1_RPC,type InjectedRpcClient} from '../features/warehouseT2/intF037MinimalRpcTransport';

// Único binding de la entrada aislada; no conecta RPC anteriores ni fuentes de QA.
export function Net09ReadCandidate({actor,role}:{actor:string;role:string}) {
 const source=useMemo(()=>{
  const client:InjectedRpcClient={rpc:async(name,params)=>{
   if(name!==MINIMAL_T1_RPC.list.name&&name!==MINIMAL_T1_RPC.detail.name)throw Error('RPC_DISABLED');
   const {data,error}=await supabase.rpc(name as never,params as never);return {data,error};
  }};
  const port=createProvisionalMinimalRouteTransport(client,async()=>{const {data,error}=await supabase.auth.getSession();const s=data.session;if(error||!s||s.user.id!==actor||s.user.is_anonymous===true||s.user.role!=='authenticated'||!s.access_token||role!=='net09_viewer')return null;return {actor,role,sessionKey:s.access_token};});
  return createMinimalRouteCandidate(actor,port);
 },[actor,role]);
 return <P07T1ReadPanel source={source}/>;
}
