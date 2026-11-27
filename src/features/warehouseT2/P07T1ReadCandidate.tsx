import {useEffect,useMemo,useState} from 'react';
import {supabase} from '../../lib/supabase';
import {getOperationalPurchaseOrder} from '../purchaseOrders/purchaseOrdersRepository';
import {getRouteDetail,listRoutesOperational} from '../routes/routesRepository';
import {createT1RouteBrowser} from './intF035RouteBrowser';
import {P07T1ReadPanel} from './P07T1ReadPanel';
export function P07T1ReadCandidate({actor,role}:{actor:string;role:string}) {
 const [epoch,setEpoch]=useState(0);
 useEffect(()=>{const {data}=supabase.auth.onAuthStateChange(()=>setEpoch(n=>n+1));return ()=>data.subscription.unsubscribe();},[]);
 const source=useMemo(()=>createT1RouteBrowser({actor,ports:{
  session:async()=>{const {data,error}=await supabase.auth.getSession();const s=data.session;if(error||!s||s.user.id!==actor||s.user.is_anonymous===true||s.user.role!=='authenticated'||!s.access_token)return null;return {actor,role,sessionKey:s.access_token};},
  order:getOperationalPurchaseOrder,list:(date,offset)=>listRoutesOperational({routeDateFrom:date,routeDateTo:date,limit:20,offset}),route:getRouteDetail
 }}),[actor,role,epoch]);
 return <P07T1ReadPanel source={source}/>;
}
