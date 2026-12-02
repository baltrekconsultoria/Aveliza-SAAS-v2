import {useEffect,useState} from 'react';
import {supabase} from '../lib/supabase';
import {parseStockReportPage,StockReportView,type StockReportState} from './StockReportView';

type Request={offset:number;limit:number;version?:string;epoch:number};
export function StockReportConnected({actor}:{actor:string}){
 const [state,setState]=useState<StockReportState>({status:'loading'});
 const [request,setRequest]=useState<Request>({offset:0,limit:50,epoch:0});
 useEffect(()=>{const {data:{subscription}}=supabase.auth.onAuthStateChange(event=>{if(event==='INITIAL_SESSION')return;setState({status:'loading'});setRequest(previous=>({offset:0,limit:50,epoch:previous.epoch+1}));});return()=>subscription.unsubscribe();},[]);
 useEffect(()=>{let active=true;setState({status:'loading'});void(async()=>{
  try{
   const before=await supabase.auth.getSession(),session=before.data.session;
   if(!active)return;
   if(before.error||!session||session.user.id!==actor||session.user.role!=='authenticated'||session.user.is_anonymous===true){setState({status:'denied'});return;}
   const body={offset:request.offset,limit:request.limit,...(request.version?{version:request.version}:{})};
   const response=await supabase.functions.invoke('p07-stock-report-read',{body});
   const after=await supabase.auth.getSession();if(!active)return;
   if(after.error||after.data.session?.access_token!==session.access_token||after.data.session.user.id!==actor){setState({status:'denied'});return;}
   if(response.error){const status=(response.error as {context?:{status?:number}}).context?.status;setState({status:status===401||status===403?'denied':status===409?'changed':'error'});return;}
   const page=parseStockReportPage(response.data);
   if(!page||page.offset!==request.offset||page.limit!==request.limit){setState({status:'error'});return;}
   if(request.version&&page.version!==request.version){setState({status:'changed'});return;}
   setState({status:'ready',page});
  }catch{if(active)setState({status:'error'});}
 })();return()=>{active=false;};},[actor,request]);
 return <StockReportView state={state} onRestart={()=>setRequest(previous=>({offset:0,limit:50,epoch:previous.epoch+1}))} onPage={(offset,limit,version)=>setRequest(previous=>({offset,limit,version,epoch:previous.epoch+1}))}/>;
}
