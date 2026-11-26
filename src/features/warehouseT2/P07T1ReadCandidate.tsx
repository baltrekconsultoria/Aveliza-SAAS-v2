import {useMemo} from 'react';
import {supabase} from '../../lib/supabase';
import {getOperationalPurchaseOrder} from '../purchaseOrders/purchaseOrdersRepository';
import {getRouteDetail,listRoutesOperational} from '../routes/routesRepository';
import {createT1ReadCandidate} from './intF035T1Read';
import {P07T1ReadPanel} from './P07T1ReadPanel';
export function P07T1ReadCandidate({actor,role}:{actor:string;role:string}) {
 const source=useMemo(()=>createT1ReadCandidate({enabled:true,actor,ports:{
  session:async()=>{const {data,error}=await supabase.auth.getSession();const s=data.session;if(error||!s||s.user.id!==actor||s.user.is_anonymous===true||s.user.role!=='authenticated'||!s.access_token)return null;return {actor,role,sessionKey:s.access_token};},
  order:getOperationalPurchaseOrder,routes:(purchaseOrderId,limit)=>listRoutesOperational({purchaseOrderId,limit,offset:0}),route:getRouteDetail
 }}),[actor,role]);
 return <P07T1ReadPanel read={source.read}/>;
}
