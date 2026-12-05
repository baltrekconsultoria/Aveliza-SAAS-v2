import {useMemo,useState} from 'react';
import {WarehouseT2WeighingHmi} from '../features/warehouseT2/WarehouseT2WeighingHmi';
import {SimulatorScaleProvider} from '../features/warehouseT2/SimulatorScaleProvider';
import {useScaleReadings} from '../features/warehouseT2/useScaleReadings';
import type {EvaluationCapture} from '../features/warehouseT2/WarehouseT2ConnectedSimulation';
import type {ScaleReading} from '../features/warehouseT2/types';
import {capture,demandForAssignment,distributionDTO,type DemoState,type Result} from './model';

export function DemoWeighing({state,apply}:{state:DemoState;apply:(result:Result)=>void}){
 const [selected,setSelected]=useState<string|null>(null),[origin,setOrigin]=useState('Proveedor y tráiler de ejemplo');
 const simulator=useMemo(()=>new SimulatorScaleProvider(),[]),{readings}=useScaleReadings(simulator);
 const dto=distributionDTO(state),active=dto.assignments.filter((a:{state:string})=>a.state!=='cancelled');
 const pendingCount=active.filter((a:{quantity:number;weighed:number})=>a.weighed<a.quantity).length,excessCount=active.filter((a:{quantity:number;weighed:number})=>a.weighed>a.quantity).length;
 const byTruck=new Map(state.sequences.trucks.map(t=>[t.truckId,t.position]));
 const source=(id:string)=>{const a=state.assignments.find(x=>x.id===id);return a?demandForAssignment(state,a):undefined;};
 const orderPosition=(a:{id:string;truck:string})=>state.sequences.orders.find(x=>x.truckId===a.truck&&x.orderId===source(a.id)?.orderId)?.position??999;
 const ordered=[...active].sort((a:{id:string;truck:string},b:{id:string;truck:string})=>(byTruck.get(a.truck)??999)-(byTruck.get(b.truck)??999)||orderPosition(a)-orderPosition(b));
 const assignments=ordered.map((a:{id:string;truck:string;quantity:number})=>{const d=source(a.id)!;return {id:a.id,orderId:d.orderId,lineId:d.sourceLineId,label:'Pedido ficticio '+d.orderId+' · '+d.product,trailer:a.truck,crates:a.quantity,crate:state.supplies[0].crateType||'No indicado'};});
 const captures:EvaluationCapture[]=state.weighings.map(w=>{const a=state.assignments.find(x=>x.id===w.assignmentId)!,d=demandForAssignment(state,a)!;return {id:w.id,assignmentId:w.assignmentId,orderId:d.orderId,lineId:d.sourceLineId,assignmentLabel:'Pedido ficticio '+d.orderId+' · '+d.product+' · '+w.origin,trailer:a.truck,crate:state.supplies[0].crateType||'No indicado',crates:w.quantity,tarePerCrate:w.tareKg/w.quantity,gross:w.grossKg,net:w.grossKg-w.tareKg,scaleId:w.scale,capturedAt:w.capturedAt,source:'simulator',incidence:w.incidence}});
 const blocks=assignments.map((a:{id:string;trailer:string;orderId:string},i:number)=>({key:a.id,customer:'Cliente ficticio',zone:'Zona de ejemplo',position:i+1,orderCodes:[a.orderId],orderIds:[a.orderId]}));
 function captureReading(id:string,reading:ScaleReading,crates:number,tare:number):string|null{
  const current=simulator.getSnapshot().find(x=>x.scaleId===reading.scaleId);
  if(!current||!current.online||!current.stable||current.source!=='simulator'||current.capturedAt!==reading.capturedAt||current.weightKg!==reading.weightKg)return 'Lectura simulada inestable o cambiada.';
  const result=capture(state,crypto.randomUUID(),id,crates,reading.weightKg,tare*crates,reading.scaleId,state.version,origin,reading.capturedAt);
  if(result.ok===false)return result.message;
  apply(result);simulator.advanceAfterAcceptedCapture();
  return result.state.weighings.at(-1)?.incidence?'Incidencia de evaluación: pesada superior a asignación; requiere revisión.':null;
 }
 return <section id="warehouse-t2-weighing-view" className="demo-hmi"><label>Origen de evaluación <select aria-label="Origen de evaluación" value={origin} onChange={e=>setOrigin(e.target.value)}><option>Proveedor y tráiler de ejemplo</option><option>Almacén de ejemplo</option></select></label><p>Origen y pedidos ficticios. Cambiar origen no acredita stock, recepción ni despacho.</p><details><summary>Comparación de jabas · {pendingCount} pendientes provisionales · {excessCount} excesos a revisar</summary><p>Una diferencia negativa es pendiente provisional mientras la lista no se cierre; el exceso requiere revisión. No representa cantidad física ni conciliada.</p>{active.map((a:{id:string;truck:string;quantity:number;weighed:number})=><p key={a.id}>{a.truck}: programadas {a.quantity}, lecturas originales {a.weighed}, diferencia {a.weighed-a.quantity} jabas · {a.weighed>a.quantity?'Exceso: revisar':a.weighed<a.quantity?'Pendiente provisional':'Sin diferencia observada'}</p>)}</details>
 <WarehouseT2WeighingHmi connectedSimulation={{assignments,captures,readings,capture:captureReading,allowDiscrepancy:true,selectedAssignmentId:selected,onSelectAssignment:setSelected}} evaluationReadOnly evaluationSimulatedReadings evaluationDetails={Object.fromEntries(assignments.map((a:{id:string;trailer:string;crates:number})=>[a.id,'Programado: '+a.crates+' jabas · camión '+a.trailer+' · origen ficticio']))} syntheticPanel syntheticRouteRows={[]} readings={readings} captures={[]} qaRegistrations={[]} onConfirmQaRegistration={()=>{}} tickets={[]} selectedTicketId={null} selectedTicket={null} onCreateTicket={()=>{}} onSelectTicket={()=>{}} onTicketsChange={()=>{}} pendingReweighingCaptureId={null} pendingReweighingTicketCode={null} onContinueReweighing={()=>{}} onStartReweighing={()=>'No disponible'} weighingMode="CRATED" onSelectWeighingMode={()=>{}} cantidadJabas={0} taraUnitaria={0} selectedCrateTypeCode={null} onSelectCrateType={()=>{}} avesPorJaba={0} avesReales={0} avesRealesManuallyCorrected={false} taraTotal={0} avesTeoricas={null} selectedProduct={null} onClearProduct={()=>{}} onCantidadJabas={()=>{}} onTaraUnitaria={()=>{}} onAvesPorJaba={()=>{}} onAvesReales={()=>{}} onCapture={()=>'No disponible'} shortcuts={[]} selectedShortcutId={null} onSelectShortcut={()=>{}} onShortcutsChange={()=>{}} contextOptions={[]} selectedContextId="" onSelectContext={()=>{}} receptionContext={null} contextsStatus="success" contextStatus="idle" contextError={null} dispatchCustomerBlocks={blocks} selectedDispatchCustomerKey={selected} onSelectDispatchCustomer={setSelected}/>
 </section>;
}
