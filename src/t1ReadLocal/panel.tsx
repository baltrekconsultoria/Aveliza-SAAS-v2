import {useEffect,useRef,useState} from 'react';
import {supabase} from '../lib/supabase';
import {useAuth} from '../features/auth';
import {Net09ReadCandidate} from './Net09ReadCandidate';
export function T1IsolatedPanel({actor,role}:{actor:string;role:string}){
 const [epoch,setEpoch]=useState(0);const {signOut}=useAuth();
 const sessionKey=useRef<string|null|undefined>(undefined);
 useEffect(()=>{const {data:{subscription}}=supabase.auth.onAuthStateChange((_event,session)=>{const next=session?.access_token ?? null;const previous=sessionKey.current;sessionKey.current=next;if(previous!==undefined && previous!==next)setEpoch(n=>n+1);});return()=>subscription.unsubscribe()},[]);
 return <main className="mx-auto max-w-6xl space-y-4 p-4"><header><h1>Lectura T1 local · solo consulta</h1><p>Sin operaciones de recepción ni Balance.</p><button type="button" onClick={()=>void signOut()}>Cerrar sesión</button></header><div key={actor+':'+role+':'+epoch}><Net09ReadCandidate actor={actor} role={role}/></div></main>;
}
