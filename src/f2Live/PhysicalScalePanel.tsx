import {useEffect,useMemo,useRef,useState} from 'react';
import {LocalTcpReadonlyScaleProvider} from '../features/warehouseT2/LocalTcpReadonlyScaleProvider';
import type {ScaleReading} from '../features/warehouseT2/types';
import type {ScaleProvider} from '../features/warehouseT2/scaleProvider';
import {useScaleReadings} from '../features/warehouseT2/useScaleReadings';
import {acknowledgeTrialState,advanceTrialState,attemptHardwareQaTrial,checkTrialObservation,emptyHardwareQaTrialState,type HardwareQaTrialState} from '../features/warehouseT2/hardwareQaTrial';
import {selectableCrateTypes,WAREHOUSE_T2_QA_NO_CRATE_CODE} from '../features/warehouseT2/warehouseT2QaCrateTypes';

/** Evidence kept with a physical capture. The connector never certifies stability. */
export type PhysicalEvidence={stability:'not_verified';operatorConfirmed:true;readingAt:string;samples:number;spreadKg:number};

const why={offline:'Sin lectura vigente de la balanza.',sin_peso:'Sin carga en la balanza.',muestras_insuficientes:'Observando la lectura; mantenga la carga quieta.',variacion:'El peso varía; espere a que se mantenga.',ya_ensayado:'Peso ya registrado: descargue la balanza antes de la siguiente pesada.'} as const;

// A scale holding a load already registered stays locked until it is seen unloaded. The lock is stored in the browser so
// another assignment, a reload or another tab cannot rearm it. Unreadable storage counts as locked.
const lockKey=(scaleId:string)=>'aveliza:f2:scale-unload:'+scaleId;
function isLocked(scaleId:string){try{return window.localStorage.getItem(lockKey(scaleId))!==null;}catch{return true;}}
function lock(scaleId:string){try{window.localStorage.setItem(lockKey(scaleId),new Date().toISOString());return true;}catch{return false;}}
function unlock(scaleId:string){try{window.localStorage.removeItem(lockKey(scaleId));}catch{/* The lock stays. */}}

/** Supervised capture from the read-only local connector. Mounted only when the physical build flag is on. */
export function PhysicalScalePanel({onCapture,initialCrate='',provider:providedProvider}:{initialCrate?:string;provider?:ScaleProvider;onCapture:(reading:ScaleReading,crates:number,evidence:PhysicalEvidence,crate:string)=>string|null}){
 const provider=useMemo(()=>providedProvider??new LocalTcpReadonlyScaleProvider(),[providedProvider]),{readings,getCurrentReadings}=useScaleReadings(provider);
 const states=useRef(new Map<string,HardwareQaTrialState>());
 const types=selectableCrateTypes.filter(t=>t.code!==WAREHOUSE_T2_QA_NO_CRATE_CODE);
 const [scale,setScale]=useState('BAL-01'),[crates,setCrates]=useState(''),[crate,setCrate]=useState(()=>types.some(t=>t.code===initialCrate)?initialCrate:''),[message,setMessage]=useState(''),[,setTick]=useState(0);
 useEffect(()=>{const now=Date.now();for(const reading of readings){
  let previous=states.current.get(reading.scaleId)??emptyHardwareQaTrialState();
  if(!previous.blockedUntilUnload&&isLocked(reading.scaleId))previous={...previous,blockedUntilUnload:true,acknowledgedWeightKg:null,consecutiveZero:0};
  const next=advanceTrialState(previous,reading,now);if(previous.blockedUntilUnload&&!next.blockedUntilUnload)unlock(reading.scaleId);
  states.current.set(reading.scaleId,next);
 }setTick(n=>n+1);},[readings]);
 const visible=readings.find(r=>r.scaleId===scale),state=states.current.get(scale)??emptyHardwareQaTrialState(),observation=checkTrialObservation(state,visible,Date.now()),confirmed=state.acknowledgedWeightKg!==null;
 function confirm(on:boolean){states.current.set(scale,on?acknowledgeTrialState(state,visible,Date.now()):{...state,acknowledgedWeightKg:null});setTick(n=>n+1);}
 function capture(){
  const n=Number(crates);if(!crates.trim()){setMessage('Ingrese las jabas.');return;}
  if(!types.some(t=>t.code===crate)){setMessage('Seleccione el envase real de la pesada.');return;}
  if(isLocked(scale)){setMessage(why.ya_ensayado);return;}
  const current=getCurrentReadings().find(r=>r.scaleId===scale),attempt=attemptHardwareQaTrial(state,visible,current,Date.now());
  if(attempt.ok===false){setMessage(attempt.error);return;}
  // Locked before registering: a reload in between must not leave the load unprotected.
  if(!lock(scale)){setMessage('No se pudo guardar el control de descarga en este navegador; la pesada no se registró.');return;}
  const error=onCapture(current!,n,{stability:'not_verified',operatorConfirmed:true,readingAt:attempt.receipt.measuredAt,samples:attempt.receipt.sampleCount,spreadKg:attempt.receipt.observedSpreadKg},crate);
  if(error){unlock(scale);setMessage(error);return;}
  states.current.set(scale,attempt.next);setCrates('');setMessage('Pesada física de evaluación registrada. Guarde la evaluación para conservarla.');
 }
 return <section aria-label="Balanza física" className="space-y-1 rounded border-2 border-amber-600 bg-amber-50 p-2 text-sm text-zinc-950">
  <p><b>BALANZA FÍSICA · prueba supervisada.</b> Lectura real de solo consulta; la estabilidad no está certificada y no genera movimientos.</p>
  <label>Balanza <select aria-label="Balanza física" value={scale} onChange={e=>{setScale(e.target.value);setMessage('');}}>{['BAL-01','BAL-02','BAL-03'].map(id=><option key={id}>{id}</option>)}</select></label>
  <label> Envase real <select aria-label="Envase de la pesada física" value={crate} onChange={e=>setCrate(e.target.value)}><option value="">Seleccione</option>{types.map(t=><option key={t.code} value={t.code}>{t.code} · tara {t.tareKg} kg</option>)}</select></label>
  <output aria-label="Peso físico" className="block text-2xl font-bold">{visible?.online?visible.weightKg.toFixed(1)+' kg':'— sin conexión'}</output>
  <p role="status">{observation.ready===false?why[observation.reason]:'Lectura consistente. Compare con el indicador y confirme.'}</p>
  <label className="block"><input type="checkbox" checked={confirmed} disabled={observation.ready===false} onChange={e=>confirm(e.target.checked)}/> Confirmo que el indicador físico muestra este peso</label>
  <label>Jabas <input aria-label="Jabas de la pesada física" type="number" min="1" value={crates} onChange={e=>setCrates(e.target.value)} className="w-20 border"/></label> <button type="button" className="min-h-11 rounded border border-amber-700 bg-white px-2 font-bold" disabled={!confirmed} onClick={capture}>Registrar pesada física</button>
  {message&&<p role="alert">{message}</p>}
 </section>;
}
