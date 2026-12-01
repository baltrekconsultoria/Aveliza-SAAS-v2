import {useEffect,useMemo,useRef,useState} from 'react';
import {supabase} from '../../lib/supabase';
import {getOperationalPurchaseOrder} from '../purchaseOrders/purchaseOrdersRepository';
import {getRouteDetail,listRoutesOperational} from '../routes/routesRepository';
import {createT1RouteBrowser} from './intF035RouteBrowser';
import {P07T1ReadPanel} from './P07T1ReadPanel';
import type {PurchaseRow} from './intF035PurchaseTypes';
export function P07T1ReadCandidate({actor,role,onSelectionChange}:{actor:string;role:string;onSelectionChange?:(rows:PurchaseRow[])=>void}) {
 const [epoch,setEpoch]=useState(0);const sessionKey=useRef<string|null|undefined>(undefined);
 useEffect(()=>{const {data:{subscription}}=supabase.auth.onAuthStateChange((_event,session)=>{const next=session?.access_token ?? null;const previous=sessionKey.current;sessionKey.current=next;if(previous!==undefined && previous!==next){onSelectionChange?.([]);setEpoch(n=>n+1);}});return()=>subscription.unsubscribe();},[onSelectionChange]);
 const source=useMemo(()=>createT1RouteBrowser({actor,ports:{
  session:async()=>{const {data,error}=await supabase.auth.getSession();const s=data.session;if(error||!s||s.user.id!==actor||s.user.is_anonymous===true||s.user.role!=='authenticated'||!s.access_token)return null;return {actor,role,sessionKey:s.access_token};},
  order:getOperationalPurchaseOrder,list:(date,offset)=>listRoutesOperational({routeDateFrom:date,routeDateTo:date,limit:20,offset}),route:getRouteDetail
 }}),[actor,role,epoch]);
 return <P07T1ReadPanel source={source} onSelectionChange={onSelectionChange}/>;
}
