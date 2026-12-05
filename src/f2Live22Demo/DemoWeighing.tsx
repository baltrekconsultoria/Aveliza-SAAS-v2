import {useMemo,useState} from 'react';
import {WarehouseT2WeighingHmi} from '../features/warehouseT2/WarehouseT2WeighingHmi';
import {SimulatorScaleProvider} from '../features/warehouseT2/SimulatorScaleProvider';
import {useScaleReadings} from '../features/warehouseT2/useScaleReadings';
import type {EvaluationCapture} from '../features/warehouseT2/WarehouseT2ConnectedSimulation';
import type {ScaleReading} from '../features/warehouseT2/types';
import {capture,distributionDTO,type DemoState,type Result} from './model';

export function DemoWeighing({state,apply}:{state:DemoState;apply:(result:Result)=>void}){
 const [selected,setSelected]=useState<string|null>(null),[origin,setOrigin]=useState('Proveedor y tráiler de ejemplo');
 const simulator=useMemo(()=>new SimulatorScaleProvider(),[]),{readings}=useScaleReadings(simulator);
 const dto=distributionDTO(state),active=dto.assignments.filter((a:{state:string})=>a.state!=='cancelled');
 const byTruck=new Map(state.sequences.trucks.map(t=>[t.truckId,t.position]));
 const ordered=[...active].sort((a:{truck:string},b:{truck:string})=>(byTruck.get(a.truck)??999)-(byTruck.get(b.truck)??999));
 const assignments=ordered.map((a:{id:string;truck:string;quantity:number})=>({id:a.id,orderId:state.demands[0].orderId,lineId:state.demands[0].sourceLineId,label:'Pedido y producto ficticios',trailer:a.truck,crates:a.quantity,crate:state.supplies[0].crateType||'No indicado'}));
 const captures:EvaluationCapture[]=state.weighings.map(w=>{const a=state.assignments.find(x=>x.id===w.assignmentId)!;return {id:w.id,assignmentId:w.assignmentId,orderId:state.demands[0].orderId,lineId:state.demands[0].sourceLineId,assignmentLabel:'Pedido y producto ficticios · '+w.origin,trailer:a.truck,crate:state.supplies[0].crateType||'No indicado',crates:w.quantity,tarePerCrate:w.tareKg/w.quantity,gross:w.grossKg,net:w.grossKg-w.tareKg,scaleId:w.scale,capturedAt:w.capturedAt,source:'simulator',incidence:w.incidence}});
 const blocks=assignments.map((a:{id:string;trailer:string},i:number)=>({key:a.id,customer:'Cliente ficticio',zone:'Zona de ejemplo',position:i+1,orderCodes:['Pedido ficticio'],orderIds:[state.demands[0].orderId]}));
 function captureReading(id:string,reading:ScaleReading,crates:number,tare:number):string|null{
  const current=simulator.getSnapshot().find(x=>x.scaleId===reading.scaleId);
  if(!current||!current.online||!current.stable||current.source!=='simulator'||current.capturedAt!==reading.capturedAt||current.weightKg!==reading.weightKg)return 'Lectura simulada inestable o cambiada.';
  const result=capture(state,crypto.randomUUID(),id,crates,reading.weightKg,tare*crates,reading.scaleId,state.version,origin,reading.capturedAt);
  if(result.ok===false)return result.message;
  apply(result);simulator.advanceAfterAcceptedCapture();
  return result.state.weighings.at(-1)?.incidence?'Incidencia de evaluación: pesada superior a asignación; requiere revisión.':null;
 }
 return <section id="warehouse-t2-weighing-view" className="demo-hmi"><label>Origen de evaluación <select aria-label="Origen de evaluación" value={origin} onChange={e=>setOrigin(e.target.value)}><option>Proveedor y tráiler de ejemplo</option><option>Almacén de ejemplo</option></select></label><p>Origen y pedidos ficticios. Cambiar origen no acredita stock, recepción ni despacho.</p>
 <WarehouseT2WeighingHmi connectedSimulation={{assignments,captures,readings,capture:captureReading,allowDiscrepancy:true,selectedAssignmentId:selected,onSelectAssignment:setSelected}} evaluationReadOnly evaluationSimulatedReadings evaluationDetails={Object.fromEntries(assignments.map((a:{id:string;trailer:string;crates:number})=>[a.id,'Programado: '+a.crates+' jabas · camión '+a.trailer+' · origen ficticio']))} syntheticPanel syntheticRouteRows={[]} readings={readings} captures={[]} qaRegistrations={[]} onConfirmQaRegistration={()=>{}} tickets={[]} selectedTicketId={null} selectedTicket={null} onCreateTicket={()=>{}} onSelectTicket={()=>{}} onTicketsChange={()=>{}} pendingReweighingCaptureId={null} pendingReweighingTicketCode={null} onContinueReweighing={()=>{}} onStartReweighing={()=>'No disponible'} weighingMode="CRATED" onSelectWeighingMode={()=>{}} cantidadJabas={0} taraUnitaria={0} selectedCrateTypeCode={null} onSelectCrateType={()=>{}} avesPorJaba={0} avesReales={0} avesRealesManuallyCorrected={false} taraTotal={0} avesTeoricas={null} selectedProduct={null} onClearProduct={()=>{}} onCantidadJabas={()=>{}} onTaraUnitaria={()=>{}} onAvesPorJaba={()=>{}} onAvesReales={()=>{}} onCapture={()=>'No disponible'} shortcuts={[]} selectedShortcutId={null} onSelectShortcut={()=>{}} onShortcutsChange={()=>{}} contextOptions={[]} selectedContextId="" onSelectContext={()=>{}} receptionContext={null} contextsStatus="success" contextStatus="idle" contextError={null} dispatchCustomerBlocks={blocks} selectedDispatchCustomerKey={selected} onSelectDispatchCustomer={setSelected}/>
 </section>;
}