import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {moveDispatchQaItem,moveDispatchQaItemToDropPosition} from '../features/warehouseT2/warehouseT2DispatchSheetModel';
import {warehouseT2QaCrateTypes} from '../features/warehouseT2/warehouseT2QaCrateTypes';
import {catalogRanges,type WeightRanges} from './weightRanges';
import {supabase} from '../lib/supabase';
import {WarehouseT2WeighingHmi} from '../features/warehouseT2/WarehouseT2WeighingHmi';
import type {EvaluationCapture} from '../features/warehouseT2/WarehouseT2ConnectedSimulation';
import {evaluationWeighingProgress,type EvaluationProgress} from '../features/warehouseT2/evaluationWeighingProgress';
import type {ScaleReading} from '../features/warehouseT2/types';
import {PhysicalScalePanel,type PhysicalEvidence} from './PhysicalScalePanel';
import {validCaptureSource} from './captureSource';
import {applyAdjustments,parseAdjustments,type LoadAdjustment} from './LoadAdjustments';
import {TrailerSchedule} from './TrailerSchedule';
import {applyReceived,parseTrailerEvents,type TrailerEvent} from './trailerRecords';
import {useDeliveryZones} from './deliveryZones';
import {zoneLabel,zonePending} from './zoneModel';
import {T2AssignmentBoard} from './T2AssignmentBoard';
import {useFleetVehicles,usePurchaseDensities,useSharedTrucks} from './useSharedTrucks';
import {commercialKind,isAssignableStatus,isUnconfirmedStatus,statusLabel} from './commercialStatus';
import {FICTITIOUS_TRUCKS,applyLoads,confirmedTrucks,insertConfirmation,reorderDeliveries,type ConfirmRequest,type ConfirmResult,type LoadChange,demandOf,editCrates,editSex} from './t2Assignment';
import {activeCaptures,CaptureHistory,parseAnnulments,type Annulment} from './CaptureAnnulments';
import {activeReceptions,emptyOperations,hasOperations,operationPayload,parseOperations,type OperationRecords} from './operationRecords';
import {EvaluationStock,Reception} from './Reception';
import {OperationalInventory} from './OperationalInventory';
import {DayAssignments} from './DayAssignments';
import {LoadClosurePanel,differs} from './LoadClosure';
import {DepartureStatusPanel} from './DepartureStatus';
import type {TruckSheetContext} from './TruckDispatchSheet';
import {DispatchLists,parseDispatchLists,type DispatchList} from './DispatchLists';
import {t2Identity,type DriverGate} from './t2Identity';
import {useT2Drivers} from './useT2Drivers';
import {useDriverRelations,useStoredPicks} from './useTruckDriver';
import {crateMixOf,type SupplyRow} from './originPrefill';
import {linkOrigin} from './originLink';
import {useReasonDrafts,type ReasonDraft} from './reasonDrafts';
import {useTicketModules} from './useTicketModules';
import {prepareExcess,useCoverage} from './coverage';
import {useLoadTargets} from './loadTargets';
import {CoveragePanel} from './CoveragePanel';
import {QaRelationsNotice,useQaRelations} from './QaRelationsNotice';
import {relationGaps} from './qaRelations';
import {desActionsEnabled,type DesCommand,type DesResult,type DesRpc,type ExcessSource} from './desContract';
import {SimulatorScaleProvider} from '../features/warehouseT2/SimulatorScaleProvider';
import {useScaleReadings} from '../features/warehouseT2/useScaleReadings';
import {WarehouseT2ConnectedDispatchMatrix} from '../features/warehouseT2/WarehouseT2ConnectedDispatchMatrix';
import {WarehouseT2ConnectedBalance} from '../features/warehouseT2/WarehouseT2ConnectedBalance';
import {WarehouseT2BoardReduction} from '../features/warehouseT2/WarehouseT2BoardReduction';
import type {PurchaseRow} from '../features/warehouseT2/intF035PurchaseTypes';
import {useSalesRead,type SalesOrder,type SalesLine} from './SalesRead';
import {isOperationalDate,orderDay} from './operationalDay';
import {AutomaticVerifiedOrders} from './AutomaticVerifiedOrders';
import {AdditionalOrderPanel} from './AdditionalOrderPanel';
import {mergeAdditional,openTrucks} from './additionalOrder';
import {T1SupplyContext} from './T1SupplyContext';
import {ordersOfSite} from './sites';
import {useOperationalSite} from './siteConfig';
import {PurchaseBalanceConnected} from './PurchaseBalanceConnected';
import {WeighingBoard,type BoardExtra} from './WeighingBoard';
import {SalesDemandGrid,emptyGrid,parseGrid,type GridState} from './SalesDemandGrid';
import {EvaluationPersistenceControls} from './EvaluationPersistenceControls';
import {PlanOriginsEditor} from './PlanOriginsEditor';
import {isCurrentEvaluationDay,setEnabledDays} from './authorizedDayScope';
import {useDayAccess} from './dayAccess';
import {removeDraft} from './evalDraft';
import {DayChanger} from './DayChanger';
import {checkLineLimits,type SourceUnits} from './lineLimits';
import {confirmedWeighingQueue} from './confirmedWeighingQueue';
import {additionalStandIn,historicOrder,isAdditionalOrder,resolveHistoric,withLine} from './historicOrders';
import {CommercialChanges} from './CommercialChanges';
import {captureLimitsSatisfied} from './loadReconciliation';
import {originLabel,originRemaining,parseOrigins,resolveCaptureOrigin,validateOrigins,type PlanOrigin} from './planOrigins';

export type SalesView='sales'|'assignment'|'sheet'|'dispatch'|'weighing'|'stock'|'purchases'|'grid';
type Plan={id:string;order:SalesOrder;lineId:string;trailer:string;crate:string;crates:number;male:number|null;female:number|null;units?:SourceUnits};
type PlanSnapshot={id:string;orderId:string;lineId:string;trailer:string;crate:string;crates:number;male:number|null;female:number|null;units?:SourceUnits;position:number};
const validUnits=(u:unknown):u is SourceUnits=>!!u&&typeof u==='object'&&(['m','h','s'] as const).every(k=>{const v=(u as SourceUnits)[k];return Number.isSafeInteger(v)&&v>=0;});
type SessionChange={sequence:number;action:string;reason:string|null;at:string;before:PlanSnapshot|null;after:PlanSnapshot|null};
const button='min-h-10 rounded border border-cyan-800 bg-white px-3 py-1 text-sm font-semibold text-cyan-950 disabled:opacity-50';
const card='rounded-xl border border-zinc-300 bg-white p-3';
const label=(x:string|null,missing:string)=>x?.trim()||missing;
function parseVehicles(raw:unknown){return raw&&typeof raw==='object'&&!Array.isArray(raw)?Object.fromEntries(Object.entries(raw).filter(([,v])=>typeof v==='string'&&v)) as Record<string,string>:{};}
function parseCapacity(raw:unknown){return raw&&typeof raw==='object'&&!Array.isArray(raw)?Object.fromEntries(Object.entries(raw).filter(([,v])=>Number.isSafeInteger(v)&&(v as number)>0)) as Record<string,number>:{};}
// AVZ-T2-14: la confirmación comercial del vendedor no es requisito para asignar; el estado original queda como referencia y solo se excluyen
// los pedidos anulados o cancelados. No es la verificación técnica de p07 ni la confirmación logística del camión.
const assignable=(order:SalesOrder)=>!order.historic&&isAssignableStatus(order.sales_status);
// AVZ-FUN-03: la fecha elegida trae sus pedidos sin preparar concesiones por persona. Apagado por defecto.
const siteDay=import.meta.env.VITE_F2_SITE_DAY_READ==='true';
const ineligibleReason=(order:SalesOrder)=>`El pedido está ${statusLabel(order.sales_status)} (estado comercial anulado o cancelado); no se puede asignar.`;
const confirmedPlanning='La planificación del camión está confirmada y no se modifica aquí; los ajustes de cantidad los registra el pesador autorizado en Pesadas (LISTA).';
export function SalesWorkspace({actor,role='',view,canPlan,onNavigate,routeRows:givenRows=[],physicalScale=false,captureAnnulment=false}:{physicalScale?:boolean;captureAnnulment?:boolean;actor:string;role?:string;view:SalesView|'inactive';canPlan:boolean;onNavigate:(view:SalesView)=>void;routeRows?:readonly PurchaseRow[]}){
 const [acknowledged,setAcknowledged]=useState<{actor:string;day:string;payload:unknown}|null>(null);
 const [plans,setPlans]=useState<Plan[]>([]),[crate,setCrate]=useState(''),[error,setError]=useState(''),[selectedBlock,setSelectedBlock]=useState<string|null>(null);
 const site=useOperationalSite(true);
 const [workspaceOrders,setWorkspaceOrders]=useState<SalesOrder[]>([]),[manualTrailers,setManualTrailers]=useState<string[]>([]),[boardMode,setBoardMode]=useState<'trucks'|'grid'>('trucks');
 const [operationalDate,setOperationalDate]=useState(''),[accessEpoch,setAccessEpoch]=useState(0),[evaluationCaptures,setEvaluationCaptures]=useState<EvaluationCapture[]>([]);
 const [undo,setUndo]=useState<{before:Plan[];after:Plan[]}|null>(null),[boardSignal,setBoardSignal]=useState(0);
 // Vehículo del maestro T1 por referencia de camión y densidad de compra del pollo en unidades.
 const [desCommand,setDesCommand]=useState<DesCommand|null>(null),[desResult,setDesResult]=useState<DesResult|null>(null),desIds=useRef(0),[savedRevision,setSavedRevision]=useState<number|null>(null),[savedCaptures,setSavedCaptures]=useState<readonly string[]>([]),[truckVehicles,setTruckVehicles]=useState<Record<string,string>>({}),fleet=useFleetVehicles(operationalDate,import.meta.env.VITE_ENABLE_F2_EVAL_PERSISTENCE==='true',(import.meta.env.VITE_F2_TRUCK_CONFIRM==='true'||import.meta.env.VITE_F2_T2_MASTERS==='true')),[ordersBusy,setOrdersBusy]=useState(false),[settledOrders,setSettledOrders]=useState(''),density=usePurchaseDensities(operationalDate,import.meta.env.VITE_F2_ORDER_LIMITS==='true',workspaceOrders,ordersBusy);
 const [confirmRequest,setConfirmRequest]=useState<ConfirmRequest|null>(null),[confirmError,setConfirmError]=useState<{truck:string;reason:string}|null>(null),[checkSignal,setCheckSignal]=useState(0),confirmIds=useRef(0);
 const [origins,setOrigins]=useState<PlanOrigin[]>([]),[captureOriginId,setCaptureOriginId]=useState('');
 const [assignmentFocus,setAssignmentFocus]=useState('');
 const [t1Rows,setT1Rows]=useState<PurchaseRow[]>([]),routeRows=givenRows.length?givenRows:t1Rows;
 const [annulments,setAnnulments]=useState<Annulment[]>([]);
 const validCaptures=activeCaptures(evaluationCaptures,annulments);
 const [operations,setOperations]=useState<OperationRecords>(emptyOperations);
 const [trailerEvents,setTrailerEvents]=useState<TrailerEvent[]>([]);
 const [daySaved,setDaySaved]=useState(false);
 const [driverPick,setDriverPick]=useStoredPicks(operationalDate?actor+'|'+operationalDate:'');
 const [gridSync,setGridSync]=useState<import('./EvaluationPersistenceControls').GridSync>({dirty:false,busy:false,failed:false,restoring:false,notice:''}),[saveSignal,setSaveSignal]=useState(0);
 const [trailerSync,setTrailerSync]=useState<import('./EvaluationPersistenceControls').TrailerSync>({stored:0,failed:''}),[recoverSignal,setRecoverSignal]=useState(0),[discarded,setDiscarded]=useState<import('./trailerRecords').TrailerEvent[]>([]);
 const {drafts,store:storeDraft}=useReasonDrafts(actor,site.id,operationalDate);
 // El borrador se elimina solo cuando el estado recibido del servidor contiene el cierre aceptado (código EVAL-).
 const acceptedTrucks=operations.loadClosures.filter(l=>l.code.startsWith('EVAL-')&&drafts[l.trailer]).map(l=>l.trailer).join('\n');
 useEffect(()=>{if(acceptedTrucks)for(const truck of acceptedTrucks.split('\n'))storeDraft(truck,null);},[acceptedTrucks]);
 const closedLoads=new Map(operations.loadClosures.map(l=>[l.trailer,l.code]));
 const [lists,setLists]=useState<DispatchList[]>([]),[capacity,setCapacity]=useState<Record<string,number>>({}),[ranges,setRanges]=useState<WeightRanges>({});
 const additionalOn=import.meta.env.VITE_F2_ADDITIONAL_ORDER==='true';const [additionalDay,setAdditionalDay]=useState(''),[additionalTruck,setAdditionalTruck]=useState('');
 const [grid,setGrid]=useState<GridState>(emptyGrid),[adjustments,setAdjustments]=useState<LoadAdjustment[]>([]),ordinals=useRef(new Map<string,number>());
 const invalidation=useRef(0);
 const simulator=useMemo(()=>new SimulatorScaleProvider(),[]),{readings:simulatedReadings}=useScaleReadings(simulator),[showSimulator,setShowSimulator]=useState(false);
 const [editing,setEditing]=useState<string|null>(null),[editAmount,setEditAmount]=useState('');
 const [editReason,setEditReason]=useState(''),[history,setHistory]=useState<SessionChange[]>([]);
 const [,setLastAssignment]=useState<string|null>(null);
 const [,setDaysRead]=useState(0);useEffect(()=>{let alive=true;if(import.meta.env.VITE_ENABLE_F2_EVAL_PERSISTENCE==='true')void Promise.resolve(supabase.rpc('f2_eval_days' as never)).then(r=>{if(alive&&!r?.error){setEnabledDays(r?.data);setDaysRead(n=>n+1);}}).catch(()=>{});return()=>{alive=false;setEnabledDays(null);};},[actor]);
 const [dragNotice,setDragNotice]=useState('');
 // La jornada se autoriza antes de consultar lo que depende de ella; las pasadas solo se consultan.
 const opensDays=siteDay&&canPlan&&import.meta.env.VITE_ENABLE_F2_EVAL_PERSISTENCE==='true';
 const {access:dayAccess,retry:retryDay}=useDayAccess(actor,isOperationalDate(operationalDate)?operationalDate:'',opensDays);
 const scopedDay=dayAccess==='open'?operationalDate:'';
 const [unsaved,setUnsaved]=useState(false);
 useEffect(()=>{if(siteDay)setPlans(current=>resolveHistoric(current,workspaceOrders,operationalDate) as Plan[]);},[workspaceOrders,plans,operationalDate]);
 // Rangos kg/ave: catálogo de productos de Compras T1, con la lectura ya autorizada a usuarios activos. Solo alertan.
 useEffect(()=>{if(view!=='weighing')return;let live=true;void (async()=>{try{const reply=await supabase.from('products').select('name,weight_min_kg,weight_max_kg').eq('is_active',true);if(live&&!reply.error&&Array.isArray(reply.data)){setRanges(catalogRanges(reply.data));}}catch{/* Sin catálogo no hay alertas; la pesada no se bloquea. */}})();return()=>{live=false;};},[view,accessEpoch]);
 const clearDay=useCallback(()=>{invalidation.current++;setAcknowledged(null);setEvaluationCaptures([]);setWorkspaceOrders([]);setManualTrailers([]);setPlans([]);setHistory([]);setConfirmRequest(null);setConfirmError(null);setEditReason('');setCrate('');setSelectedBlock(null);setShowSimulator(false);setEditing(null);setEditAmount('');setLastAssignment(null);setDragNotice('');setUndo(null);setBoardSignal(0);setError('');setOrigins([]);setCaptureOriginId('');setAdjustments([]);setGrid(emptyGrid());setAnnulments([]);setLists([]);setCapacity({});setTruckVehicles({});setOperations(emptyOperations());setTrailerEvents([]);setDiscarded([]);setRecoverSignal(0);setSaveSignal(0);ordinals.current=new Map();},[]);
 // Acceso denegado: además de limpiar, detiene las lecturas de la sesión. Cambiar de jornada solo limpia.
 const reset=useCallback(()=>{setAccessEpoch(value=>value+1);clearDay();},[clearDay]);
 useSalesRead(actor,false,reset);
 const snapshot=(plan:Plan,position:number):PlanSnapshot=>({id:plan.id,orderId:plan.order.id,lineId:plan.lineId,trailer:plan.trailer,crate:plan.crate,crates:plan.crates,male:plan.male,female:plan.female,...(plan.units?{units:plan.units}:{}),position});
 function restoreEvaluation(raw:unknown):boolean{
  if(!raw||typeof raw!=='object'||Array.isArray(raw))return false;
  const x=raw as Record<string,unknown>;
  if(!Array.isArray(x.plans)||!Array.isArray(x.captures)||!Array.isArray(x.history)||!Array.isArray(x.trailers)||x.trailers.some(t=>typeof t!=='string'))return false;
  const restored:Plan[]=[],stored=confirmedTrucks((Array.isArray(x.history)?x.history.filter(h=>h&&typeof h==='object'):[]) as SessionChange[]);
  // Un pedido adicional no tiene registro comercial: se reconstruye de sus propias pesadas guardadas.
  const extras=new Map<string,SalesOrder>();
  const additionalOf=(orderId:string)=>{const known=extras.get(orderId);if(known)return known;
   const own=(x.captures as {orderId?:unknown;customer?:unknown}[]).find(c=>c?.orderId===orderId);
   const lines=(x.plans as {id?:unknown;orderId?:unknown;lineId?:unknown}[]).filter(q=>q?.orderId===orderId).map(q=>{const label=(x.captures as {assignmentId?:unknown;assignmentLabel?:unknown}[]).find(c=>c?.assignmentId===q.id)?.assignmentLabel;return {id:String(q.lineId),product:typeof label==='string'?label.split(' · ')[1]??null:null};});
   const made=additionalStandIn(orderId,operationalDate,typeof own?.customer==='string'?own.customer:null,lines);extras.set(orderId,made);return made;};
  for(const item of x.plans){
   if(!item||typeof item!=='object'||Array.isArray(item))return false;const p=item as Record<string,unknown>;
   if(typeof p.id!=='string'||!p.id||typeof p.orderId!=='string'||typeof p.lineId!=='string'||typeof p.trailer!=='string'||typeof p.crate!=='string'||typeof p.crates!=='number'||!Number.isSafeInteger(p.crates)||p.crates<1||!(p.male===null||typeof p.male==='number'&&Number.isSafeInteger(p.male)&&p.male>=0)||!(p.female===null||typeof p.female==='number'&&Number.isSafeInteger(p.female)&&p.female>=0)||p.units!==undefined&&!validUnits(p.units)||restored.some(plan=>plan.id===p.id))return false;
   // Recuperar no es asignar: lo guardado se muestra aunque el pedido haya cambiado, se haya anulado o, si su camión estaba confirmado, ya no llegue.
   const found=workspaceOrders.find(o=>o.id===p.orderId&&orderDay(o,operationalDate)==='day'&&(siteDay||assignable(o)));
   const order=isAdditionalOrder(p.orderId)?additionalOf(p.orderId):siteDay?found?withLine(found,p.lineId):stored.has(p.trailer)&&!ordersBusy?historicOrder(p.orderId,p.lineId,operationalDate,(x.captures as {assignmentId?:unknown;customer?:unknown}[]).map(c=>c?.assignmentId===p.id&&typeof c.customer==='string'?c.customer:'').find(Boolean)??null):undefined:found;
   if(!order||!order.lines.some(line=>line.id===p.lineId))return false;
   restored.push({id:p.id,order,lineId:p.lineId,trailer:p.trailer,crate:p.crate,crates:p.crates,male:p.male as number|null,female:p.female as number|null,...(validUnits(p.units)?{units:p.units}:{})});
  }
  const captures:EvaluationCapture[]=[];
  for(const item of x.captures){
   if(!item||typeof item!=='object'||Array.isArray(item))return false;const c=item as Record<string,unknown>,plan=restored.find(p=>p.id===c.assignmentId);
   if(!plan||!validCaptureSource(c)||typeof c.id!=='string'||!c.id||captures.some(old=>old.id===c.id)||c.orderId!==plan.order.id||c.lineId!==plan.lineId||typeof c.crates!=='number'||!Number.isSafeInteger(c.crates)||c.crates<1||['assignmentLabel','trailer','crate','scaleId','capturedAt'].some(k=>typeof c[k]!=='string')||['tarePerCrate','gross','net'].some(k=>typeof c[k]!=='number'||!Number.isFinite(c[k]))||(c.customer!==undefined&&typeof c.customer!=='string')||(c.incidence!==undefined&&typeof c.incidence!=='boolean')||(c.originId!==undefined&&typeof c.originId!=='string')||(c.originLabel!==undefined&&typeof c.originLabel!=='string'))return false;
   captures.push(c as EvaluationCapture);
  }
  const restoredAnnulments=parseAnnulments(x.annulments,new Set(captures.map(c=>c.id)));if(!restoredAnnulments)return false;
   const restoredOperations=parseOperations(x);if(!restoredOperations)return false;
   const restoredLists=parseDispatchLists(x.lists,new Set(captures.map(c=>c.id)));if(!restoredLists)return false;
   if(!captureLimitsSatisfied(restored,activeCaptures(captures,restoredAnnulments)))return false;
  if(x.history.some((item,index)=>!item||typeof item!=='object'||Array.isArray(item)||item.sequence!==index+1||typeof item.action!=='string'||typeof item.at!=='string'||!(item.reason===null||typeof item.reason==='string')||!('before' in item)||!('after' in item)))return false;
  // En jornada por sede el servidor ya validó los límites al guardar; una reducción posterior no oculta lo registrado.
  if(!siteDay&&limitsOf(restored))return false;
  const restoredAdjustments=parseAdjustments(x.loadAdjustments);if(!restoredAdjustments)return false;const restoredTrailers=parseTrailerEvents(x.trailerEvents);if(!restoredTrailers)return false;const restoredGrid=parseGrid(x.gridDistribution);if(!restoredGrid)return false;const restoredOrigins=parseOrigins(x.origins);if(!restoredOrigins||validateOrigins(restored.map(p=>({id:p.id,crates:p.crates,male:p.male,female:p.female})),restoredOrigins)||captures.some(c=>c.originId!==undefined&&!restoredOrigins.some(o=>o.id===c.originId&&o.assignmentId===c.assignmentId)))return false;ordinals.current=new Map((x.plans as {id:string;position?:number}[]).map((p,i)=>[p.id,Number.isSafeInteger(p.position)?p.position as number:i+1]));setAdjustments(restoredAdjustments);setTrailerEvents(restoredTrailers);setGrid(restoredGrid);setAnnulments(restoredAnnulments);setLists(restoredLists);setCapacity(parseCapacity(x.trailerCapacity));setTruckVehicles(parseVehicles(x.trailerVehicles));setOperations(restoredOperations);setOrigins(restoredOrigins);setCaptureOriginId('');setPlans(restored);setEvaluationCaptures(captures);setConfirmRequest(null);setConfirmError(null);setHistory(x.history as SessionChange[]);setManualTrailers(x.trailers as string[]);setUndo(null);setLastAssignment(restored.at(-1)?.id??null);setAcknowledged({actor,day:operationalDate,payload:raw});return true;
 }
 function record(action:string,before:PlanSnapshot|null,after:PlanSnapshot|null,reason:string|null=null){const at=new Date().toISOString();setHistory(current=>[...current,{sequence:current.length+1,action,before,after,reason,at}]);}
 function incorporate(order:SalesOrder){setWorkspaceOrders(current=>{const index=current.findIndex(item=>item.id===order.id);if(index<0)return [...current,order];return current.map((item,i)=>i===index?order:item);});}
 function captureEvaluation(assignmentId:string,reading:ScaleReading,crates:number,tare:number,extra?:BoardExtra):string|null {
  if(!showSimulator||reading.source!=='simulator'||!reading.online||!reading.stable)return 'La lectura simulada no está disponible o no está estable.';
  const current=simulator.getSnapshot().find(item=>item.scaleId===reading.scaleId);
  if(!current||current.source!=='simulator'||!current.online||!current.stable||current.capturedAt!==reading.capturedAt||current.weightKg!==reading.weightKg)return 'La lectura cambió; vuelva a intentarlo.';
  const error=appendCapture(assignmentId,reading,crates,tare,undefined,extra);if(!error)simulator.advanceAfterAcceptedCapture();return error;
 }
 function capturePhysical(reading:ScaleReading,crates:number,physical:PhysicalEvidence,crate:string):string|null {
  // La tara corresponde al envase real elegido para esta captura.
  const tare=warehouseT2QaCrateTypes.find(c=>c.code===crate)?.tareKg;
  if(!physicalScale||reading.source!=='hardware'||!reading.online)return 'La lectura física no está disponible.';
  if(!selectedBlock)return 'Seleccione una asignación vigente.';
  if(tare===undefined)return 'Elija un envase con tara registrada.';
  return appendCapture(selectedBlock,reading,crates,tare,physical,{crate});
 }
 function appendCapture(assignmentId:string,reading:ScaleReading,crates:number,tare:number,physical?:PhysicalEvidence,extra?:BoardExtra):string|null {
  const plan=plans.find(item=>item.id===assignmentId);if(!plan)return 'Seleccione una asignación vigente.';
  if(isAdditionalOrder(plan.order.id))return 'Las pesadas de un pedido adicional se registran desde «Pedido adicional».';
  const crateCode=extra?.crate ?? plan.crate;const crateTare=warehouseT2QaCrateTypes.find(c=>c.code===crateCode)?.tareKg;
  if(crateCode==='SE'||crateTare===undefined||tare!==crateTare)return 'Seleccione el envase real y su tara de catálogo antes de registrar la pesada.';
  if(!weighingQueue.some(item=>item.planId===assignmentId))return 'La asignación no pertenece a un camión confirmado y reconocido para pesaje.';
  if(closedLoads.has(plan.trailer))return 'La carga de este tráiler está cerrada: no admite más pesadas.';
  if((plan.male!==null&&plan.male>plan.crates)||(plan.female!==null&&plan.female>plan.crates)||(plan.male!==null&&plan.female!==null&&plan.male+plan.female!==plan.crates))return 'El desglose M/H no coincide con las jabas asignadas; corríjalo antes de capturar.';if(!Number.isSafeInteger(crates)||crates<1)return 'Ingrese jabas positivas.';
  const excess=validCaptures.filter(item=>item.assignmentId===plan.id).reduce((sum,item)=>sum+item.crates,0)+crates>plan.crates;if(excess&&(!extra?.excessReason?.trim()||extra.excessReason.trim().length>500))return 'Las jabas pesadas acumuladas superarían esta asignación: indique el motivo del exceso.';if(excess&&!extra?.excessSourceId)return 'Seleccione un origen con disponibilidad acreditada para el exceso.';
  if(!Number.isFinite(tare)||tare<0||!Number.isFinite(reading.weightKg)||reading.weightKg<=crates*tare)return 'La tara debe ser válida y menor que el peso bruto.';
  const line=plan.order.lines.find(item=>item.id===plan.lineId);
  const ownOrigins=origins.filter(o=>o.assignmentId===plan.id);if(excess&&extra?.excessSourceOriginId&&!ownOrigins.some(o=>o.id===extra.excessSourceOriginId))return 'El origen del exceso no pertenece a esta asignación.';const pick=excess&&extra?.excessSourceOriginId===null?{ok:true as const,origin:null}:resolveCaptureOrigin(ownOrigins,excess&&extra?.excessSourceOriginId?extra.excessSourceOriginId:captureOriginId,crates,validCaptures,excess&&!!extra?.excessSourceId);if(pick.ok===false)return pick.reason;
  const capture:EvaluationCapture={id:crypto.randomUUID(),assignmentId:plan.id,orderId:plan.order.id,lineId:plan.lineId,assignmentLabel:label(plan.order.display_label,'Pedido sin referencia')+' · '+label(line?.product_name??null,'Producto no informado'),customer:label(plan.order.customer_name,'Cliente no disponible'),trailer:plan.trailer,...extra,crate:crateCode,crates,tarePerCrate:tare,gross:reading.weightKg,net:reading.weightKg-crates*tare,scaleId:reading.scaleId,capturedAt:new Date().toISOString(),source:physical?'hardware':'simulator',...(physical?{physical}:{}),...(pick.origin?{originId:pick.origin.id,originLabel:originLabel(pick.origin)}:{})};
  const replaced=evaluationCaptures.find(c=>c.assignmentId===plan.id&&annulments.some(a=>a.captureId===c.id)&&!evaluationCaptures.some(x=>(x as {replacesCaptureId?:string}).replacesCaptureId===c.id));
  setEvaluationCaptures(items=>[...items,replaced?{...capture,replacesCaptureId:replaced.id}:capture]);return null;
 }
 const hasCapture=(id:string)=>evaluationCaptures.some(item=>item.assignmentId===id);
 const confirmedMap=confirmedTrucks(history);
 // Un camión confirmado no admite cambios por ninguna de las vías de edición de la pantalla.
 const blockCaptured=(id:string)=>{const truck=plans.find(p=>p.id===id)?.trailer;if(truck&&confirmRequest?.truck===truck){setError(awaiting);setDragNotice(awaiting);return true;}if(truck&&confirmedMap.has(truck)){setError(truck+': '+confirmedPlanning);setDragNotice(confirmedPlanning);return true;}if(!hasCapture(id))return false;setError('Esta asignación tiene pesadas simuladas registradas; su modificación o retiro requiere un procedimiento de corrección aún no disponible.');setDragNotice('La asignación tiene pesadas simuladas y no puede modificarse.');return true;};
 function removePlan(id:string){if(blockCaptured(id))return;const index=plans.findIndex(p=>p.id===id),plan=plans[index];if(!plan)return;if(editing!==id){setEditing(id);setEditAmount(String(plan.crates));setEditReason('');setError('Indique el motivo y confirme el retiro.');return;}if(!editReason.trim()){setError('Indique el motivo del retiro.');return;}record('Retiro',snapshot(plan,index+1),null,editReason.trim());setPlans(current=>current.filter(p=>p.id!==id));setEditing(null);setEditReason('');setLastAssignment(null);setError('');}
 function applyOrder(id:string,ids:string[]){const before=plans.findIndex(p=>p.id===id),after=ids.indexOf(id);if(before<0||after<0||before===after)return;if([...confirmedMap.keys()].some(truck=>{const own=plans.filter(p=>p.trailer===truck).map(p=>p.id);return own.join()!==ids.filter(x=>own.includes(x)).join();})){setError('El orden de un camión confirmado no se puede cambiar.');return;}record('Orden',snapshot(plans[before],before+1),snapshot(plans[before],after+1));setPlans(ids.map(key=>plans.find(item=>item.id===key)!));}
 function move(id:string,direction:-1|1){applyOrder(id,moveDispatchQaItem(plans.map(x=>x.id),id,direction));}
 function edit(id:string){if(blockCaptured(id))return;const plan=plans.find(p=>p.id===id);if(plan){setEditing(id);setEditAmount(String(plan.crates));setEditReason('');setError('');}}
 function saveEdit(){if(!editing||blockCaptured(editing))return;const n=Number(editAmount),index=plans.findIndex(p=>p.id===editing),plan=plans[index];if(!plan)return;if(!editReason.trim()){setError('Indique el motivo del ajuste.');return;}if(!/^\d+$/.test(editAmount)||!Number.isSafeInteger(n)||n<1){setError('Indique una cantidad entera positiva de jabas.');return;}if((plan.male!==null&&plan.female!==null&&plan.male+plan.female!==n)||(plan.male!==null&&plan.male>n)||(plan.female!==null&&plan.female>n)){setError('El desglose M/H no es compatible con la nueva cantidad. Ajuste el desglose antes de continuar.');return;}if(n===plan.crates){setError('La cantidad no cambió.');return;}const next=adjusted(plan,(all,item,demand)=>editCrates(all,item,demand,n));if(typeof next==='string'){setError(next);return;}const over=limitsOf(plans.map(p=>p.id===plan.id?next:p));if(over){setError(over);return;}record('Ajuste',snapshot(plan,index+1),snapshot(next,index+1),editReason.trim());setPlans(current=>current.map(p=>p.id===editing?next:p));setEditing(null);setEditReason('');setLastAssignment(null);setError('');}
 function changeSex(id:string,sex:'M'|'H',value:number){if(blockCaptured(id))return;const index=plans.findIndex(p=>p.id===id),plan=plans[index];if(!plan)return;const next=adjusted(plan,(all,item,demand)=>editSex(all,item,demand,sex,value));if(typeof next==='string'){setError(next);return;}const over=limitsOf(plans.map(p=>p.id===id?next:p));if(over){setError(over);return;}record(`Desglose ${sex}`,snapshot(plan,index+1),snapshot(next,index+1));setPlans(current=>current.map(p=>p.id===id?next:p));setLastAssignment(null);}
 const editPlan=plans.find(p=>p.id===editing);
 const editPanel=editPlan?<WarehouseT2BoardReduction sessionEvaluation allocation={{id:editPlan.id,quantity:editPlan.crates}} order={{code:label(editPlan.order.display_label,'Pedido sin referencia'),customer:label(editPlan.order.customer_name,'Cliente no disponible')}} truckCode={editPlan.trailer} line={{unit:'jabas',supplier:label(editPlan.order.lines.find(l=>l.id===editPlan.lineId)?.supplier_name??null,'Proveedor no disponible'),product:label(editPlan.order.lines.find(l=>l.id===editPlan.lineId)?.product_name??null,'Producto no disponible')}} pending={null} amount={editAmount} error={error} onAmount={setEditAmount} reason={editReason} onReason={setEditReason} onReduce={saveEdit} onRemove={()=>removePlan(editPlan.id)} onCancel={()=>{setEditing(null);setEditReason('');setError('');}}/>:null;
 const detail=(p:Plan)=>{const line=p.order.lines.find(l=>l.id===p.lineId);return line&&density.line(p.order.id,line);};
 function lineFor(orderId:string,lineId:string){const pick=(list:readonly SalesOrder[])=>list.find(o=>o?.id===orderId&&o.lines.some(l=>l.id===lineId))?.lines.find(l=>l.id===lineId);const line=siteDay?pick(workspaceOrders)??pick(plans.map(p=>p.order)):[...plans.map(p=>p.order),...workspaceOrders].find(o=>o?.id===orderId)?.lines.find(l=>l.id===lineId);return line&&density.line(orderId,line);}
 const flat=(list:Plan[])=>list.map(p=>({...p,orderId:p.order.id}));
 /** Aplica una edición del modelo a un plan de la sesión. */
 type FlatPlan=Plan&{orderId:string};
 function adjusted(plan:Plan,change:(all:FlatPlan[],item:FlatPlan,demand:ReturnType<typeof demandOf>)=>FlatPlan|string):Plan|string{
  const all=flat(plans),line=lineFor(plan.order.id,plan.lineId),result=change(all,all.find(p=>p.id===plan.id)!,line?demandOf(line):null);
  if(typeof result==='string')return result;
  const {orderId:_orderId,...next}=result;return next;
 }
 // Una línea cuyas asignaciones están todas confirmadas ya no se vuelve a medir contra el pedido vigente.
 const limitsOf=(all:Plan[])=>{const next=all.filter(p=>!isAdditionalOrder(p.order.id));if(!siteDay)return checkLineLimits(flat(next),lineFor);const open=new Set(next.filter(p=>!confirmedMap.has(p.trailer)).map(p=>p.order.id+' '+p.lineId));return checkLineLimits(flat(next.filter(p=>open.has(p.order.id+' '+p.lineId))),lineFor);};
 // Orden de salida: el elegido por el operador, luego los camiones ficticios y las referencias que traigan las asignaciones.
 const boardTrucks=[...new Set<string>([...manualTrailers,...Object.keys(FICTITIOUS_TRUCKS),...plans.map(p=>p.trailer)])];
 const trailers=boardTrucks.filter(t=>manualTrailers.includes(t)||plans.some(p=>p.trailer===t));
 // Vehículo del maestro: su capacidad (cero si no está informada; sin dato si el usuario no puede leer el maestro).
 const capacityOf=(truck:string)=>truckVehicles[truck]?fleet.find(v=>v.id===truckVehicles[truck])?.capacity:capacity[truck]??FICTITIOUS_TRUCKS[truck]??0;
 const confirmationEnabled=import.meta.env.VITE_F2_TRUCK_CONFIRM==='true'&&import.meta.env.VITE_ENABLE_F2_EVAL_PERSISTENCE==='true';
 const awaiting='Espere: hay una confirmación de camión sin respuesta del servidor.';
 const trucks=useSharedTrucks(operationalDate,confirmationEnabled,[boardSignal,confirmRequest?.id??'',!!confirmRequest,daySaved,gridSync.failed,confirmError?.reason??''].join('|'),truckVehicles);
 // Un camión confirmado por otro operador no admite carga nueva; lo propio se puede retirar o trasladar.
 const taken=(truck:string)=>!!trucks.shared.get(truck)?.confirmed&&!confirmedMap.has(truck),takenMessage='Otro operador confirmó ese camión: no admite más carga.';
 function ordinalOf(id:string){const known=ordinals.current.get(id);if(known!==undefined)return known;const next=Math.max(0,...ordinals.current.values())+1;ordinals.current.set(id,next);return next;}
 plans.forEach(plan=>ordinalOf(plan.id));
 const sequence=[...plans].sort((a,b)=>trailers.indexOf(a.trailer)-trailers.indexOf(b.trailer));
 const weighingQueue=confirmedWeighingQueue(acknowledged?.actor===actor&&acknowledged.day===operationalDate?acknowledged.payload:null,flat(plans),confirmRequest?.truck);
 const weighingPlans=weighingQueue.map(item=>plans.find(p=>p.id===item.planId)!).filter(Boolean);
 // AVZ-PES-18: lo planificado y sin confirmar se muestra en Pesadas con su motivo; no entra en la cola de pesaje.
 const planned=trailers.filter(t=>plans.some(p=>p.trailer===t));
 /** AVZ-PES-03: lo que la asignación confirmada ya trae acreditado; nada se deduce si falta. */
 const weighingExtra=(p:Plan)=>{const item=weighingQueue.find(q=>q.planId===p.id),line=detail(p),demand=line?demandOf(line):null;
  return {orderId:p.order.id,supplier:line?.supplier_name??null,departure:item?.departure,delivery:item?.delivery,perCrate:demand&&demand.divisor>1?demand.divisor:null,...(p.units?{units:p.units}:{})};};
 const distributed=new Map<string,{crates:number;male:number|null;female:number|null;trailers:string[]}>();
 for(const p of plans){const key=p.order.id+'|'+p.lineId,d=distributed.get(key)??{crates:0,male:null,female:null,trailers:[] as string[]};d.crates+=p.crates;if(p.male!==null||p.female!==null){d.male=(d.male??0)+(p.male??0);d.female=(d.female??0)+(p.female??0);}if(!d.trailers.includes(p.trailer))d.trailers.push(p.trailer);distributed.set(key,d);}
 /** Guarda la asignación en curso sin botón de borrador; no lo hace si la grilla tiene cambios sin guardar. */
 const autosaveBoard=()=>{if(!gridSync.dirty)setBoardSignal(n=>n+1);};
 /** Cambios pedidos por el tablero: se aplican todos o ninguno. Devuelve el motivo del rechazo. */
 function applyBoardLoads(changes:LoadChange[]):string{
  if(confirmRequest)return awaiting;
  if(changes.some(c=>confirmedMap.has(c.trailer)))return confirmedPlanning;
  if(changes.some(c=>taken(c.trailer)&&c.load.m+c.load.h+c.load.s>0))return takenMessage;
  if(changes.some(c=>closedLoads.has(c.trailer)))return 'La carga de ese camión está cerrada.';
  const order=(id:string)=>dayOrders.find(o=>o.id===id&&assignable(o));
  if(changes.some(c=>!order(c.orderId)))return 'El pedido está anulado o cancelado, o no pertenece a esta jornada; no se puede asignar.';
  const result=applyLoads(flat(plans),changes,(c,fields)=>({id:crypto.randomUUID(),order:order(c.orderId)!,orderId:c.orderId,lineId:c.line.id,trailer:c.trailer,crate,...fields}),hasCapture);
  if(typeof result==='string')return result;
  if(!result.entries.length)return '';
  const next:Plan[]=result.plans.map(({orderId:_orderId,...p})=>p);
  const problem=limitsOf(next)??validateOrigins(next.map(p=>({id:p.id,crates:p.crates,male:p.male,female:p.female})),origins.filter(o=>next.some(p=>p.id===o.assignmentId)));
  if(problem)return problem;
  result.entries.forEach(({before,after})=>{const at=(list:{id:string}[],id:string)=>list.findIndex(p=>p.id===id)+1;record(!before?'Creación':!after?'Retiro':'Ajuste',before?snapshot(before,at(plans,before.id)):null,after?snapshot(after,at(next,after.id)):null,before?'Tablero T2':null);});
  setUndo({before:plans,after:next});setPlans(next);setError('');setDragNotice('');autosaveBoard();return '';
 }
 /** Traslada la entrega completa: las asignaciones conservan su identificador, desglose y orígenes. */
 function moveDelivery(orderId:string,from:string,to:string):string{
  if(confirmRequest)return awaiting;
  if(confirmedMap.has(from)||confirmedMap.has(to))return 'No se mueven entregas de un camión confirmado.';
  if(taken(to))return takenMessage;
  if(closedLoads.has(from)||closedLoads.has(to))return 'La carga de ese camión está cerrada.';
  const moving=plans.filter(p=>p.trailer===from&&p.order.id===orderId);if(!moving.length)return '';
  if(moving.some(p=>hasCapture(p.id)))return 'La asignación tiene pesadas registradas y no puede modificarse.';
  const next=plans.map(p=>moving.includes(p)?{...p,trailer:to}:p);
  moving.forEach(p=>{const position=plans.indexOf(p)+1;record('Traslado',snapshot(p,position),snapshot({...p,trailer:to},position));});
  setUndo({before:plans,after:next});setPlans(next);setError('');autosaveBoard();return '';
 }
 function undoBoard(){
  if(!undo||undo.after!==plans)return;
  const changed=plans.filter(p=>!undo.before.includes(p)),back=undo.before.filter(p=>!plans.includes(p));
  if([...changed,...back].some(p=>confirmedMap.has(p.trailer))||changed.some(p=>hasCapture(p.id))){setDragNotice('No se puede deshacer: la asignación está confirmada o tiene pesadas.');return;}
  changed.forEach(p=>{if(!back.some(b=>b.id===p.id))record('Retiro',snapshot(p,plans.indexOf(p)+1),null,'Deshacer');});
  back.forEach(p=>{const now=changed.find(c=>c.id===p.id);record(now?'Ajuste':'Creación',now?snapshot(now,plans.indexOf(now)+1):null,snapshot(p,undo.before.indexOf(p)+1),'Deshacer');});
  setPlans(undo.before);setUndo(null);autosaveBoard();
 }
 function orderDeliveries(truck:string,orderIds:string[]){
  if(confirmedMap.has(truck)||taken(truck))return;
  const next=reorderDeliveries(flat(plans),truck,orderIds),moved=next.findIndex((p,i)=>p.id!==plans[i].id);if(moved<0)return;
  record('Orden',snapshot(plans[moved],moved+1),snapshot(plans[moved],next.findIndex(p=>p.id===plans[moved].id)+1));
  setPlans(next.map(({orderId:_orderId,...p})=>p));setUndo(null);autosaveBoard();
 }
 /** No se anota en la sesión: el camión queda confirmado solo cuando el servidor lo acepta. */
 function confirmTruck(truck:string){
  // El exceso de capacidad solo alerta (decisión funcional 18/12); no impide confirmar.
  const other=trucks.shared.get(truck);
  if(!confirmationEnabled||trucks.canConfirm===false||confirmRequest||confirmedMap.has(truck)||!plans.some(p=>p.trailer===truck)||other?.confirmed||other?.crates)return;
  if(gridSync.dirty){setConfirmError({truck,reason:'Guarde primero los cambios de la grilla.'});return;}
  // Sin vehículo T2 el servidor rechaza el cierre de carga, y un camión confirmado ya no admite cambios.
  if(needsVehicle(truck)){setConfirmError({truck,reason:'Este camión no tiene un vehículo del maestro. Vincúlelo en el detalle del camión antes de confirmar.'});return;}
  setConfirmError(null);setConfirmRequest({id:++confirmIds.current,truck,trailers:boardTrucks,status:'sending'});
 }
 function confirmResult(result:ConfirmResult){
  if(!confirmRequest)return;
  if(result.state==='uncertain'){setConfirmRequest({...confirmRequest,status:'uncertain'});return;}
  if(result.state==='rejected')setConfirmError({truck:confirmRequest.truck,reason:result.reason});
  else{setManualTrailers(result.trailers);setHistory(current=>insertConfirmation<SessionChange>(current,result.entry));setUndo(null);}
  setConfirmRequest(null);
 }
 const pendingReason=(truck:string)=>{
  if(taken(truck))return 'Lo confirmó otro operador: no se pesa desde esta sesión.';
  if(!confirmationEnabled||trucks.canConfirm===false)return 'Su cuenta no puede confirmar camiones en esta jornada.';
  if(confirmRequest?.truck===truck)return 'Confirmación en curso.';
  if(confirmedMap.has(truck))return 'La confirmación aún no está guardada: pulse «Guardar evaluación».';
  if(!needsVehicle(truck))return 'Falta pulsar «Confirmar camión».';
  const free=fleet.filter(v=>v.id.startsWith('t2:')&&!Object.values(truckVehicles).includes(v.id)).length,without=trailers.filter(t=>plans.some(p=>p.trailer===t)&&!confirmedMap.has(t)&&needsVehicle(t)).length;
  return 'Falta vincular un vehículo y confirmar.'+(free<without?' Vehículos libres: '+free+' para '+without+' camiones (uno distinto cada uno; «Maestros T2»).':'');
 };
 const goConfirm=(truck:string)=>{if(unaddedWeight.current&&!window.confirm('Hay un peso capturado que no se agregó a ninguna lista. Si sale, se descarta. ¿Salir de Pesadas?'))return;unaddedWeight.current=false;setAssignmentFocus(truck);setBoardMode('trucks');onNavigate('dispatch');};
 const supplyRows=applyReceived(applyAdjustments(routeRows,adjustments),trailerEvents);
 // La categoría sale del origen (código original). Placa y chofer solo de los maestros T2: la ruta T1 no los acredita.
 const ticketDetail=(c:EvaluationCapture)=>{const row=supplyRows.find(r=>r.id===origins.find(o=>o.id===c.originId)?.rowId);return row?{category:row.priceCategory}:{};};
 const t2Masters=import.meta.env.VITE_F2_T2_MASTERS==='true',desOn=desActionsEnabled(),{drivers:t2Drivers,error:driversError}=useT2Drivers(scopedDay,desOn);
 // AVZ-CIERRE-02: Pesadas ocupa toda la pantalla. Salir no descarta nada de la sesión: el espacio sigue montado.
 const workMode=canPlan&&view==='weighing',qaRelations=useQaRelations(scopedDay,savedRevision,workMode&&desOn),unaddedWeight=useRef(false);
 const leaveWeighing=()=>{if(unaddedWeight.current&&!window.confirm('Hay un peso capturado que no se agregó a ninguna lista. Si sale, se descarta. ¿Salir de Pesadas?'))return;unaddedWeight.current=false;onNavigate('dispatch');};
 // Cambiar de jornada: nada de la anterior pasa a la nueva; las consultas en curso se anulan con su fecha.
 const switchDay=(day:string,discard:boolean)=>{if(discard)removeDraft(actor,operationalDate);linking.current?.abort();clearDay();setDesCommand(null);setDesResult(null);setSavedRevision(null);setSavedCaptures([]);setDaySaved(false);setUnsaved(false);setTrailerSync({stored:0,failed:''});setGridSync({dirty:false,busy:false,failed:false,restoring:false,notice:''});setT1Rows([]);setAdditionalDay('');setAdditionalTruck('');unaddedWeight.current=false;setOperationalDate(day);};
 const dayChanger=operationalDate?<DayChanger day={operationalDate} unsaved={unsaved} canSave={savedRevision!==null} save={gridSync} unweighed={()=>unaddedWeight.current} onSave={()=>setSaveSignal(n=>n+1)} onSwitch={switchDay}/>:null;
 // AVZ-CIERRE-03: la confirmación exige un vehículo del maestro T2 cuando las operaciones de despacho están activas.
 const needsVehicle=(truck:string)=>desOn&&!truckVehicles[truck]?.startsWith('t2:');
 const ticketModules=useTicketModules(scopedDay,desOn,view+'|'+lists.length);
 const driverGate:DriverGate|undefined=t2Masters?{drivers:t2Drivers,selected:driverPick,onSelect:setDriverPick}:undefined;
 // Tras el cierre, placa y chofer son los que acreditó el servidor en la asociación.
 const identityOf=(t:string)=>{const a=operations.loadClosures.find(l=>l.trailer===t)?.association;return a?{vehicleId:a.vehicleId,plate:a.plate,driver:a.driverName}:t2Identity(t,truckVehicles,fleet,driverGate);};
 const stationSupply:SupplyRow[]=supplyRows.map(row=>({...row,mix:crateMixOf(row,trailerEvents,adjustments)}));
 const driverRelations=useDriverRelations(scopedDay,workMode&&desOn&&t2Masters);
 const driverOf=(t:string)=>{const a=operations.loadClosures.find(l=>l.trailer===t)?.association,vehicle=truckVehicles[t];
  return {drivers:t2Drivers,selected:driverPick[t]??'',onSelect:(id:string)=>setDriverPick(t,id),closedName:a?.driverName??null,plate:identityOf(t).plate,suggested:driverRelations.find(r=>r.vehicleId===vehicle)?.driverId??'',error:driversError};};
 const linking=useRef<AbortController|null>(null);
 useEffect(()=>()=>{linking.current?.abort();},[actor,operationalDate]);
 const linkSupply=async(planId:string,row:SupplyRow,crates:number,replace?:string):Promise<string|null>=>{
  const plan=plans.find(p=>p.id===planId);if(!plan||crates<1)return 'No quedan jabas por vincular.';
  // Un origen que ya consta en una pesada (aun anulada) no se sustituye.
  if(replace&&evaluationCaptures.some(c=>c.originId===replace))return 'El origen anterior ya consta en una pesada; no se sustituye.';
  linking.current?.abort();const abort=new AbortController();linking.current=abort;
  const result=await linkOrigin({actor,day:operationalDate,plan,row,crates,male:null,female:null,plans,origins:origins.filter(o=>o.id!==replace),rows:supplyRows,signal:abort.signal});
  if(abort.signal.aborted)return 'La verificación se interrumpió; no se agregó el origen.';
  if('problem' in result)return result.problem;
  setOrigins(current=>[...current.filter(o=>o.id!==replace),result.origin]);setSelectedBlock(planId);setCaptureOriginId(result.origin.id);return null;
 };
 const desBusy=!!desCommand&&desResult?.id!==desCommand.id;
 useEffect(()=>{if(desResult?.rpc==='f2_eval_additional_weighing'&&desResult.state==='ok')simulator.advanceAfterAcceptedCapture();},[desResult?.id]);
 const runDes=(rpc:DesRpc,args:Record<string,unknown>)=>{if(desBusy)return;desIds.current+=1;setDesCommand({id:desIds.current,rpc,args});};
 const assignedOf=(t:string)=>plans.filter(p=>p.trailer===t).map(p=>({id:p.id,label:label(p.order.customer_name,'Cliente no disponible')+' · '+(p.order.display_label??p.order.id),assigned:p.crates,target:goalFor(p),loaded:loadedOf(p.id)}));
 /** AVZ-PES-04 · objetivo operativo vigente; la planificación original (`crates`) no cambia. */
 const targets=useLoadTargets({enabled:desOn,actor,site:site.id,day:scopedDay,revision:savedRevision});
 const goalFor=(p:Plan)=>targets.target(p.id,p.crates),loadedOf=(id:string)=>validCaptures.filter(c=>c.assignmentId===id).reduce((n,c)=>n+c.crates,0);
 // Lo cargado coincide con el objetivo ajustado: el motivo del ajuste justifica la diferencia con el plan (sigue editable).
 const adjustedReasons=Object.fromEntries(plans.flatMap(p=>{const last=targets.history(p.id).at(-1);return last&&last.newCrates!==p.crates&&loadedOf(p.id)===last.newCrates?[[p.id,('Ajuste operativo a '+last.newCrates+' jaba(s): '+last.reason).slice(0,500)]]:[];}));
 const closedReasons=Object.fromEntries(operations.loadClosures.flatMap(l=>l.lines??[]).flatMap(x=>x.reason?[[x.assignmentId,x.reason]]:[])),allReasons:Record<string,string>={...adjustedReasons,...Object.assign({},...Object.values<ReasonDraft>(drafts).map(d=>d.reasons)),...closedReasons};
 // El borrador se anota por camión; una carga ya cerrada conserva lo registrado por el servidor.
 const setReason=(id:string,value:string)=>{const truck=plans.find(p=>p.id===id)?.trailer;if(!truck||closedLoads.has(truck))return;storeDraft(truck,{revision:savedRevision,reasons:{...drafts[truck]?.reasons,[id]:value}});};
 const staleDraft=(t:string)=>{const d=drafts[t];return d&&savedRevision!==null&&d.revision!==savedRevision?{written:d.revision,current:savedRevision}:null;};
 const serverClose=desOn?{busy:desBusy,differences:assignedOf,reasons:allReasons,onReason:setReason,staleDraft,onReviewed:(truck:string)=>{if(drafts[truck])storeDraft(truck,{...drafts[truck],revision:savedRevision});},onClose:(truck:string)=>runDes('f2_eval_close_load',{p_truck:truck,p_driver:driverPick[truck],p_reasons:Object.fromEntries(assignedOf(truck).filter(differs).map(d=>[d.id,(allReasons[d.id]??'').trim()]))})}:undefined;
 const serverExit=desOn?{busy:desBusy,closedWithDriver:(t:string)=>!!operations.loadClosures.find(l=>l.trailer===t)?.association?.driverId,authorizedAt:(t:string)=>operations.exitAuthorizations.find(x=>x.trailer===t)?.at??null,issued:operations.issuedTickets.map(t=>({code:t.identifier,captureIds:t.captureIds})),onAuthorize:(t:string)=>runDes('f2_eval_authorize_departure',{p_truck:t})}:undefined;
 const coverage=useCoverage({enabled:desOn,actor,site:site.id,day:scopedDay,revision:savedRevision,captures:validCaptures,limit:id=>plans.find(p=>p.id===id)?.crates??0,saved:new Set(savedCaptures),authorized:t=>operations.exitAuthorizations.some(x=>x.trailer===t)});
 // La pantalla anticipa la guarda del servidor: sin cobertura de todas sus pesadas no se emite el ticket definitivo.
 const emitBlocked=(code:string)=>{const ids=new Set(lists.find(l=>l.code===code)?.captureIds),n=coverage.rows.filter(r=>ids.has(r.capture.id)&&r.state!=='cubierta').length;return n?'Falta acreditar la fuente de '+n+' pesada(s) antes de emitir.':null;};
 const serverTickets=desOn?{busy:desBusy,modules:ticketModules.modules,modulesStatus:ticketModules.status,onRefreshModules:ticketModules.refresh,blocked:emitBlocked,onEmit:(list:string,moduleCode:string)=>runDes('f2_eval_emit_ticket',{p_list:list,p_module:moduleCode})}:undefined;
 const identifierOf=(list:{code:string})=>{const t=operations.issuedTickets.find(x=>x.listCode===list.code);if(!t)return null;const n=t.correlative??t.identifier;/* Seis dígitos: solo presentación documental propuesta. */return {site:t.siteCode,module:t.moduleCode,correlative:/^\d+$/.test(n)?n.padStart(6,'0'):n,full:t.identifier};};
 const excessSources=desOn?async(assignmentId:string):Promise<ExcessSource[]>=>{const reply=await supabase.rpc('f2_eval_excess_sources' as never,{p_day:operationalDate,p_assignment:assignmentId} as never).abortSignal(new AbortController().signal);if(reply.error)throw new Error('No se pudieron consultar las fuentes adicionales'+(reply.error.message?' ['+reply.error.message+']':'')+'.');return Array.isArray(reply.data)?reply.data as ExcessSource[]:[];}:undefined;
 const truckSheet:TruckSheetContext={detail:ticketDetail,slot:c=>{const p=plans.find(x=>x.id===c.assignmentId);return p?{position:plans.filter(x=>x.trailer===p.trailer).indexOf(p)+1,order:p.order.display_label??p.order.id}:null;},vehicle:identityOf};
 // A weighing taken straight from a T1 route is also the reception of that product (cross-docking).
 const crossDock=validCaptures.flatMap(c=>{const o=origins.find(x=>x.id===c.originId);return o?[{routeId:o.routeId,rowId:o.rowId,product:o.product,crates:c.crates,net:c.net}]:[];});
 const totalCrates=plans.reduce((sum,p)=>sum+p.crates,0);
 const progress=evaluationWeighingProgress(plans.map(p=>({id:p.id,orderId:p.order.id,lineId:p.lineId,trailer:p.trailer,crates:p.crates})),validCaptures);
 /** Saldo por cargar de un camión: contra el objetivo vigente cuando hubo ajustes. */
 const pendingOf=(truck:string)=>{const own=plans.filter(p=>p.trailer===truck);return own.some(p=>goalFor(p)!==p.crates)?own.reduce((n,p)=>n+Math.max(0,goalFor(p)-loadedOf(p.id)),0):progress.byTruck.get(truck)?.pending??0;};
 const progressText=(value:EvaluationProgress|undefined)=>value?`${value.status} · Programadas: ${Number.isSafeInteger(value.planned)?value.planned:'no disponible'} · Pesadas simuladas: ${value.weighed??'revisión'} · Pendientes de pesar: ${value.pending??'revisión'} jabas`:'Avance no disponible';
 const describeSnapshot=(item:PlanSnapshot|null)=>item?`Pedido ${item.orderId} · línea ${item.lineId} · tráiler ${item.trailer} · ${item.crates} jabas · M ${item.male??'sin informar'} · H ${item.female??'sin informar'} · posición ${item.position}`:'Sin asignación';
 const weighingDetails=Object.fromEntries(plans.map(p=>[p.id,`Asignación en sesión: ${p.crates} jabas${p.crate?` tipo ${p.crate}`:''} · ${label(detail(p)?.product_name ?? null,'Producto no disponible')} · tráiler ${p.trailer} (ingresado). Desglose de evaluación: M ${p.male??'sin informar'}, H ${p.female??'sin informar'} jabas.`]));
 const sheetContent=<><WarehouseT2ConnectedDispatchMatrix locked={!!editing} rows={plans.map(p=>({id:p.id,order:label(p.order.display_label,'No disponible'),customer:label(p.order.customer_name,'No disponible'),product:label(detail(p)?.product_name??null,'No disponible'),supplier:detail(p)?.supplier_name?.trim()||null,trailer:p.trailer,crate:p.crate,crates:p.crates,male:p.male,female:p.female,weighed:hasCapture(p.id),progress:progressText(progress.byAssignment.get(p.id))+(goalFor(p)!==p.crates?' · Objetivo operativo: '+goalFor(p)+' jabas':'')}))} onMove={move} onDrop={(id,target,position)=>applyOrder(id,moveDispatchQaItemToDropPosition(plans.map(p=>p.id),id,target,position))} onEditCrates={edit} onRemove={removePlan} onSexChange={changeSex}/>{editPanel}</>;
 const dayOrders=workspaceOrders.filter(order=>orderDay(order,operationalDate)==='day').map(density.order),unknownOrders=workspaceOrders.filter(order=>orderDay(order,operationalDate)==='unknown'),dateLocked=trailerEvents.length>0||hasOperations(operations)||grid.cells.length>0||grid.sequence.length>0||adjustments.length>0||plans.length>0||evaluationCaptures.length>0||history.length>0||!!editing;

 const siteView=ordersOfSite<SalesOrder>(site,dayOrders),{zones,problem:zoneProblem,retry:retryZones}=useDeliveryZones(siteView.orders,operationalDate,ordersBusy);
 const blocks=weighingPlans.map((p,i)=>({key:p.id,customer:label(p.order.customer_name,'Cliente no disponible'),zone:zoneLabel(zones,p.order.id)+' · Salida '+(trailers.indexOf(p.trailer)+1)+' · tráiler '+p.trailer,position:i+1,orderCodes:[label(p.order.display_label,'Referencia no disponible')],orderIds:[p.order.id]}));
 const qaLines=plans.map(x=>({orderId:x.order.id,lineId:x.lineId,originRowIds:origins.filter(o=>o.assignmentId===x.id).map(o=>o.rowId),label:(x.order.display_label??x.order.id)+' · '+label(x.order.customer_name,'Cliente no disponible')+' · '+label(detail(x)?.product_name??null,'Producto no informado')+' · '+label(detail(x)?.supplier_name??null,'Proveedor no informado')}));
 const unavailable:Record<string,string>={};
 
 if(qaRelations.length)plans.forEach((x,i)=>{const gap=relationGaps(qaRelations,[qaLines[i]!])[0];if(gap)unavailable[x.id]=gap.reason;});
 return <div data-f2-work-mode={workMode?'':undefined} className={'f2-live-sales-workspace '+(workMode?'space-y-1':'space-y-3')}>{workMode&&<div data-f2-work-bar className='sticky top-0 z-20 flex flex-wrap items-center gap-3 rounded bg-zinc-900 px-3 py-1 text-sm text-white'><strong>Pesadas · modo trabajo</strong><span>{operationalDate?'Jornada '+operationalDate.split('-').reverse().join('/'):'Sin jornada'}</span>{dayChanger}<span className='text-xs'>Evaluación: no modifica pedidos reales ni acredita stock.</span><button type='button' className='ml-auto min-h-9 rounded bg-white px-4 font-bold text-zinc-950' onClick={leaveWeighing}>Salir de Pesadas</button></div>}<p data-f2-session-banner role="status" className="rounded border border-amber-300 bg-amber-50 p-2 text-sm text-amber-950">Evaluación: las asignaciones y el orden {import.meta.env.VITE_ENABLE_F2_EVAL_PERSISTENCE==='true'?'pueden guardarse como evaluación y ':'no se guardan y '}no modifican pedidos reales. No acreditan stock, capacidad ni disponibilidad del tráiler.</p>{canPlan&&!workMode&&view!=='sales'&&dateLocked&&dayChanger}{opensDays&&operationalDate&&dayAccess!=='open'&&view!=='inactive'&&<p data-f2-day-access role={dayAccess==='opening'?'status':'alert'} className='rounded border border-sky-700 bg-sky-50 p-2 text-sm font-semibold'>{dayAccess==='opening'?'Abriendo la jornada: comprobando su autorización…':dayAccess==='error'?<>No se pudo comprobar la autorización de la jornada (conexión). <button type='button' className='min-h-11 rounded border border-sky-800 bg-white px-3' onClick={retryDay}>Reintentar</button></>:'Jornada sin autorización para guardar ni pesar; los pedidos se pueden consultar. Solo se abren solas las jornadas de hoy a 7 días.'}</p>}{canPlan&&<EvaluationPersistenceControls ordersReady={!canPlan||settledOrders===`${actor}:${operationalDate}`} onRevision={(revision,ids)=>{setSavedRevision(revision);setSavedCaptures(ids);}} command={desCommand} onCommand={setDesResult} actor={actor} day={operationalDate} auto={view==='purchases'||view==='grid'||view==='dispatch'||view==='assignment'||view==='weighing'} opening={dayAccess==='opening'} onUnsaved={setUnsaved} accessEpoch={accessEpoch} boardSignal={boardSignal} confirm={confirmRequest} onConfirm={confirmResult} onConfirmedSnapshot={payload=>setAcknowledged({actor,day:operationalDate,payload})} checkSignal={checkSignal} saveSignal={saveSignal} onGrid={setGridSync} onSaved={setDaySaved} onTrailers={setTrailerSync} recoverSignal={recoverSignal} onRecovered={lost=>setDiscarded(lost as import('./trailerRecords').TrailerEvent[])} ordersKey={workspaceOrders.length} pristine={!trailerEvents.length&&!hasOperations(operations)&&!grid.cells.length&&!grid.sequence.length&&!adjustments.length&&!plans.length&&!origins.length&&!evaluationCaptures.length&&!history.length&&!manualTrailers.length&&!editing} snapshot={{gridDistribution:grid,loadAdjustments:adjustments,...(trailerEvents.length?{trailerEvents}:{}),plans:plans.map(plan=>snapshot(plan,ordinalOf(plan.id))),captures:evaluationCaptures,...(annulments.length?{annulments}:{}),...(lists.length?{lists}:{}),...(Object.keys(capacity).length?{trailerCapacity:capacity}:{}),...(Object.keys(truckVehicles).length?{trailerVehicles:truckVehicles}:{}),...operationPayload(operations),history,trailers:manualTrailers,origins:origins.filter(o=>plans.some(p=>p.id===o.assignmentId))}} onRestore={restoreEvaluation} onDenied={reset}/>}{canPlan&&<details aria-label="Historial de programación en sesión" className="rounded border border-zinc-300 bg-white p-2 text-sm"><summary>Historial de evaluación · {history.length} cambios</summary><p>Historial de evaluación aportado por la sesión; no acredita identidad administrativa.</p>{history.length===0?<p>Sin cambios en esta sesión.</p>:<ol>{history.map(item=><li key={item.sequence} className="mt-2 border-t pt-1"><b>{item.sequence}. {item.action}</b> · {item.at} · referencia {item.after?.id??item.before?.id}<p>Antes: {describeSnapshot(item.before)}</p><p>Después: {describeSnapshot(item.after)}</p>{item.reason&&<p>Motivo: {item.reason}</p>}</li>)}</ol>}</details>}{canPlan&&(view==='dispatch'||view==='grid')&&(plans.length>0||evaluationCaptures.length>0)&&<details aria-label="Avance de pesadas por pedido" className="rounded border border-zinc-300 bg-white p-2 text-sm"><summary>Revisión de jornada · pesadas simuladas</summary><p>Evaluación en memoria, no cierre operativo; no representa stock, saldo comercial ni disponibilidad física.</p><p>Jornada {operationalDate||"no seleccionada"} · {progressText(progress.session??undefined)}</p><p>Movimientos de programación: {history.length} · Capturas simuladas: {validCaptures.length} · Incidencias: {progress.issues.length}</p>{[...progress.byTruck.entries()].map(([truck,value])=><p key={truck}>Tráiler {truck} (ingresado) · {progressText(value)}</p>)}{progress.issues.map((issue,index)=><p key={index} role="status">Requiere revisión: {issue.kind} · asignación {issue.assignmentId}{issue.captureId?" · captura "+issue.captureId:""}</p>)}{[...progress.byOrder.entries()].map(([id,value])=><p key={id}>Pedido {label(plans.find(p=>p.order.id===id)?.order.display_label??null,"sin referencia")} · {progressText(value)}</p>)}</details>}{canPlan&&<div key={actor+":"+operationalDate}><AutomaticVerifiedOrders key={operationalDate} date={operationalDate} actor={actor} active={view==='dispatch'||view==='assignment'||view==='grid'||view==='purchases'||siteDay&&view==='weighing'} onOrder={incorporate} onInvalidate={reset} invalidation={invalidation} accessEpoch={accessEpoch} onBusy={setOrdersBusy} onSettled={setSettledOrders}/></div>}{view==='sales'&&<p role="status">La consulta general de pedidos no dispone de un alcance por jornada acreditado. Seleccione la jornada autorizada en su espacio de trabajo.</p>}
 {canPlan&&view==='purchases'&&<section className={card+' space-y-3'}><h2 className='text-lg font-bold'>Tráileres programados</h2><label>Fecha <input aria-label='Jornada operacional de tráilers' type='date' value={operationalDate} disabled={dateLocked&&(!daySaved||!!editing)} onChange={event=>{if(isOperationalDate(event.target.value)){if(dateLocked)clearDay();setOperationalDate(event.target.value);setWorkspaceOrders([]);}}}/></label>{dateLocked&&!daySaved&&<p className='text-sm'>Para otro día use «Cambiar jornada».</p>}<p className='text-sm'>Rutas T1 programadas. «Declarado en granja» es lo registrado por el chofer en T1; la recepción, las jabas, la guía y el cierre se guardan como evaluación.</p><div key={actor+role+operationalDate}>{!isCurrentEvaluationDay(operationalDate)&&<p>Seleccione una jornada habilitada para consultar sus rutas.</p>}<T1SupplyContext site={site} actor={actor} role={role} date={operationalDate} onRows={setT1Rows} /></div>{import.meta.env.VITE_F2_DAY_ASSIGNMENTS==='true'&&<div key={actor}><DayAssignments day={operationalDate} loadedOrders={workspaceOrders}/></div>}<div key={actor+operationalDate}><TrailerSchedule closeWithoutReception={import.meta.env.VITE_F2_CLOSE_WITHOUT_RECEPTION==='true'} actor={actor} rows={routeRows} events={trailerEvents} earlier={adjustments} onChange={setTrailerEvents} sync={import.meta.env.VITE_ENABLE_F2_EVAL_PERSISTENCE==='true'?trailerSync:undefined} discarded={discarded} onRecover={()=>setRecoverSignal(n=>n+1)} onDiscard={routeId=>setDiscarded(list=>list.filter(e=>e.routeId!==routeId))}used={(rowId,product)=>origins.filter(o=>o.rowId===rowId&&o.product===product).reduce((n,o)=>n+o.crates,0)+activeReceptions(operations).filter(r=>r.rowId===rowId&&r.product===product).reduce((n,r)=>n+r.crates,0)}/></div><details><summary className='min-h-11 cursor-pointer font-semibold'>Recepción al descargar y merma de traslado</summary><Reception rows={supplyRows} records={operations} cross={crossDock} onChange={setOperations}/></details><p className='text-sm'>La recepción certificada y la disponibilidad productiva siguen sin acreditarse.</p></section>}
 {canPlan&&view==='grid'&&<div className='space-y-3'><SalesDemandGrid toolbar={<label className='text-sm'>Jornada operacional <input aria-label='Jornada operacional de grilla' type='date' className='min-h-11 rounded border border-slate-400 px-2' value={operationalDate} disabled={dateLocked} onChange={event=>{if(isOperationalDate(event.target.value)){setOperationalDate(event.target.value);setWorkspaceOrders([]);}}}/></label>} save={import.meta.env.VITE_ENABLE_F2_EVAL_PERSISTENCE==='true'?{...gridSync,onSave:()=>setSaveSignal(n=>n+1)}:undefined} sexRedistribution={import.meta.env.VITE_F2_SEX_REDISTRIBUTION==='true'} author={actor}orders={siteView.orders} date={operationalDate} distributed={distributed} zones={zones} supply={supplyRows} grid={grid} onChange={setGrid}/><T1SupplyContext site={site} actor={actor} role={role} date={operationalDate} onRows={setT1Rows}/><details><summary className="min-h-11 cursor-pointer font-semibold">Compras consolidadas (referencia, rutas autorizadas)</summary><PurchaseBalanceConnected actor={actor} role={role} date={operationalDate}/></details>{(siteView.unassigned>0||siteView.other>0)&&<p role="status" aria-label="Pedidos fuera de la sede" className="text-sm">Sede {site.name}: {siteView.unassigned} pedido(s) sin zona comercial quedan sin asignar y {siteView.other} pertenecen a otra zona; no se muestran en esta grilla.</p>}{zoneProblem&&<p role="alert">{zoneProblem}</p>}{plans.length>0&&sheetContent}</div>}
 {siteDay&&canPlan&&(view==='dispatch'||view==='assignment'||view==='weighing')&&operationalDate&&dayAccess!=='opening'&&<CommercialChanges key={'cambios:'+actor+operationalDate} day={operationalDate} revision={savedRevision} busy={ordersBusy} compact={view==='weighing'}/>}
 {canPlan&&view==='sheet'&&sheetContent}
 {canPlan&&(view==='dispatch'||view==='assignment')&&<section className="f2-live-dispatch flex min-w-0 flex-1 flex-col gap-3 text-zinc-950"><header className="rounded-xl border border-zinc-300 bg-white p-3"><div className="f2-live-day"><h2 className="text-lg font-bold">Gestión de pedidos</h2><label>Jornada operacional <input aria-label="Jornada operacional" type="date" value={operationalDate} disabled={dateLocked} onChange={event=>{if(isOperationalDate(event.target.value)){setOperationalDate(event.target.value);setWorkspaceOrders([]);}}}/></label><span>{dateLocked?'Jornada con registros en pantalla: para otro día use «Cambiar jornada».':'Solo se consideran de la jornada los pedidos con fecha verificada.'}</span></div><details><summary className="min-h-11 cursor-pointer text-sm font-semibold">Balance y detalle · {dayOrders.length} pedidos · {dayOrders.filter(o=>commercialKind(o.sales_status)==='confirmed').length} confirmados · {dayOrders.filter(o=>isUnconfirmedStatus(o.sales_status)).length} en preventa o pendientes</summary><WarehouseT2ConnectedBalance supply={<div key={actor+role+operationalDate}><p>Compras consolidadas no disponibles para esta jornada: contrato pendiente de acreditación.</p><details><summary>Detalle de rutas T1</summary><T1SupplyContext site={site} actor={actor} role={role} date={operationalDate}/></details></div>} orders={dayOrders.filter(assignable)} assignments={plans.map(p=>({orderId:p.order.id,lineId:p.lineId,crates:p.crates}))} weighings={validCaptures}/><details><summary className="text-xs">Sin fecha acreditada: {unknownOrders.length} pedido(s) · respaldo sin sumar a la jornada</summary><WarehouseT2ConnectedBalance orders={unknownOrders.filter(assignable)} assignments={plans.map(p=>({orderId:p.order.id,lineId:p.lineId,crates:p.crates}))} weighings={validCaptures}/></details><div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs"><span><b>Existencia física:</b> No acreditada</span><span><b>Asignaciones de evaluación:</b> {Number.isSafeInteger(totalCrates)?totalCrates:'No disponible'} jabas en sesión</span><span><b>Disponibilidad:</b> No acreditada</span><span><b>Abastecimiento previsto:</b> Pendiente</span><span><b>Recibido:</b> Pendiente</span><span><b>Diferencia de planificación:</b> Pendiente</span></div></details></header><div role="group" aria-label="Vista de gestión" className="flex gap-2"><button type="button" className={button} aria-pressed={boardMode==='grid'} onClick={()=>setBoardMode('grid')}>Grilla</button><button type="button" className={button} aria-pressed={boardMode==='trucks'} onClick={()=>setBoardMode('trucks')}>Camiones</button></div>{dragNotice&&<p role="status" className="rounded border border-cyan-500 bg-cyan-50 p-2 text-sm">{dragNotice}</p>}{error&&<p role="alert" className="text-sm font-semibold">{error}</p>}{plans.length>0&&<button type="button" className={button} onClick={()=>onNavigate('weighing')}>Ir a Pesadas · {plans.length} asignación(es)</button>}{density.failedCount>0&&<p data-density-retry role="status" className="text-xs text-zinc-700">Equivalencia de jabas pendiente en {density.failedCount} pedido(s) por un error temporal de consulta; esas líneas siguen bloqueadas. <button type="button" className="underline" onClick={density.retryFailed}>Reintentar consultas fallidas</button></p>}{boardMode==='grid'?sheetContent:<T2AssignmentBoard focusTruck={assignmentFocus} orders={siteView.orders} additionalNames={new Map(plans.filter(x=>isAdditionalOrder(x.order.id)).map(x=>[x.order.id,'Pedido adicional · '+(x.order.customer_name??'Cliente no disponible')]))} zones={zones} zoneProblem={zoneProblem} onRetryZones={retryZones} grid={grid} plans={flat(plans)} trucks={boardTrucks} fictitious={Object.keys(FICTITIOUS_TRUCKS)} capacity={capacityOf} confirmed={confirmedMap} confirmationEnabled={confirmationEnabled} readOnly={gridSync.restoring||!!confirmRequest} confirmRequest={confirmRequest} confirmError={confirmError} shared={trucks.shared} sharedProblem={trucks.problem} onRefreshShared={confirmationEnabled?trucks.refresh:undefined}onCheckConfirm={()=>setCheckSignal(n=>n+1)} eligible={assignable} ineligible={ineligibleReason} crate={crate} onCrate={setCrate} onLoads={applyBoardLoads} onMove={moveDelivery}onTrucks={names=>{setManualTrailers(names);autosaveBoard();}} onDeliveries={orderDeliveries} onConfirm={confirmTruck} vehicles={fleet.filter(v=>!Object.values(truckVehicles).includes(v.id))} masterTruck={truck=>!!truckVehicles[truck]} needsVehicle={needsVehicle} onLinkVehicle={(truck,vehicleId)=>{setTruckVehicles(current=>({...current,[truck]:vehicleId}));setConfirmError(null);autosaveBoard();}} canConfirm={trucks.canConfirm} onAddTruck={(name,vehicleId)=>{setManualTrailers(current=>[...current,name]);if(vehicleId)setTruckVehicles(current=>({...current,[name]:vehicleId}));autosaveBoard();}} onCapacity={(truck,value)=>{setCapacity(current=>{const next={...current};if(value===null)delete next[truck];else next[truck]=value;return next;});autosaveBoard();}} canUndo={!!undo&&undo.after===plans} onUndo={undoBoard}/>}</section>}
 {canPlan&&view==='weighing'&&desOn&&<QaRelationsNotice relations={qaRelations} lines={qaLines}/>}
 {additionalOn&&desOn&&canPlan&&view==='weighing'&&additionalDay===operationalDate&&<AdditionalOrderPanel key={actor+operationalDate+additionalTruck} initialTruck={additionalTruck} day={operationalDate} revision={savedRevision} busy={desBusy} result={desResult?.rpc==='f2_eval_additional_weighing'?desResult:null}
 trucks={openTrucks(weighingPlans.map(x=>x.trailer),new Set<string>([...closedLoads.keys()].map(String)),new Set<string>(operations.exitAuthorizations.map(x=>String(x.trailer)))).map(t=>{const plate=identityOf(t)?.plate;return {id:t,label:plate&&plate!==t?t+' · '+plate:t};})}
 weighingsOf={orderId=>evaluationCaptures.filter(c=>c.orderId===orderId).map(c=>({id:c.id,product:c.assignmentLabel.split(' · ')[1]??c.assignmentLabel,crate:c.crate??'',crates:c.crates,gross:c.gross,net:c.net,scaleId:c.scaleId,annulled:!validCaptures.includes(c)}))}
 ticketOf={ids=>{const codes=operations.issuedTickets.filter(t=>t.captureIds.some(id=>ids.includes(id))).map(t=>t.identifier);return codes.length&&ids.every(id=>operations.issuedTickets.some(t=>t.captureIds.includes(id)))?codes.join(', '):null;}}
 onWeigh={input=>runDes('f2_eval_additional_weighing',{p_input:input})} readings={showSimulator?simulatedReadings:[]} onClose={()=>setAdditionalDay('')}/>}
{canPlan&&view==='weighing'&&!weighingPlans.length&&!planned.length&&<div data-f2-no-trucks role='status' className='rounded border border-amber-500 bg-amber-50 px-2 py-1 text-sm text-amber-950'><b>Para pesar se necesita un camión confirmado y guardado en esta sesión.</b> Cree una asignación en Asignación de pedidos: agregue un tráiler con vehículo, cargue un pedido habilitado y confirme el camión. <button type='button' className={button} onClick={leaveWeighing}>Ir a Asignación de pedidos</button></div>}
{canPlan&&view==='weighing'&&<WeighingBoard key={'estacion:'+actor+operationalDate} truckOrder={planned} pendingTrucks={planned.filter(t=>!weighingPlans.some(p=>p.trailer===t)).map(t=>({truck:t,reason:pendingReason(t),lines:plans.filter(p=>p.trailer===t).map(p=>({id:p.id,customer:label(p.order.customer_name,'Cliente no disponible'),product:label(detail(p)?.product_name??null,'Producto no informado'),crates:p.crates}))}))} onConfirmTruck={goConfirm} slotScope={actor+'|'+operationalDate} onAdditionalOrder={additionalOn&&desOn?truck=>{setAdditionalTruck(truck);setAdditionalDay(operationalDate);}:undefined} onLinkOrigin={linkSupply} driverOf={driverGate?driverOf:undefined} truckOf={t=>({plate:identityOf(t)?.plate,closed:operations.exitAuthorizations.some(x=>x.trailer===t)?'Salida autorizada':closedLoads.has(t)?'Carga cerrada':''})} excessSources={excessSources} day={operationalDate} adjust={desOn?{state:targets.state,error:targets.error,busy:desBusy,result:desResult?.rpc==='f2_eval_adjust_load'?desResult:null,blocked:(t:string)=>operations.issuedTickets.some(x=>x.trailer===t)?'El camión ya tiene tickets emitidos: no se admiten nuevos ajustes.':closedLoads.has(t)?'La carga del camión está cerrada: no se admiten nuevos ajustes.':operations.exitAuthorizations.some(x=>x.trailer===t)?'La salida ya está autorizada: no se admiten ajustes.':'',onAdjust:(id:string,n:number,reason:string)=>runDes('f2_eval_adjust_load',{p_assignment:id,p_crates:n,p_reason:reason}),onRefresh:targets.refresh}:undefined} coverage={desOn?{rows:coverage.rows,onAccredit:coverage.accredit}:undefined} prepare={desOn?(id:string,origin:string|null,receipt:string|null)=>prepareExcess(operationalDate,id,origin,receipt):undefined} {...mergeAdditional(weighingPlans.map(p=>({...weighingExtra(p),...(goalFor(p)!==p.crates||targets.history(p.id).length?{target:goalFor(p),history:targets.history(p.id)}:{}),id:p.id,customer:label(p.order.customer_name,'Cliente no disponible'),order:label(p.order.display_label,'Sin referencia'),product:label(detail(p)?.product_name??null,'Producto no informado'),crates:p.crates,male:p.male,female:p.female,crate:p.crate,trailer:p.trailer})),evaluationCaptures,isAdditionalOrder)} annulled={new Set(annulments.map(a=>a.captureId))} listed={new Set([...lists,...operations.loadClosures].flatMap(l=>l.captureIds))} lists={lists} readings={showSimulator?simulatedReadings:[]} simulatorOn={showSimulator} onToggleSimulator={()=>setShowSimulator(v=>!v)} onCapture={captureEvaluation} canAnnul={captureAnnulment} onAnnul={(captureId,reason)=>setAnnulments(current=>[...current,{captureId,reason,at:new Date().toISOString()}])} onCloseList={next=>setLists(current=>[...current,next])} supply={stationSupply} ranges={ranges} origins={origins.map(o=>({id:o.id,assignmentId:o.assignmentId,rowId:o.rowId,product:o.product,crates:o.crates,label:originLabel(o)}))} originId={captureOriginId} onOrigin={setCaptureOriginId} selectedPlan={selectedBlock} onSelectPlan={id=>{setSelectedBlock(id);setCaptureOriginId('');}} onExit={leaveWeighing} unavailable={unavailable} onPendingWeight={held=>{unaddedWeight.current=held;}}/>}
{canPlan&&view==='weighing'&&desOn&&(desResult||driversError)&&<div data-f2-des-result={desResult?.state??'error'} role={desResult?.state==='ok'?'status':'alert'} className={'rounded border p-2 text-sm font-semibold '+(desResult?.state==='ok'?'border-emerald-600 bg-emerald-50 text-emerald-950':'border-red-600 bg-red-50 text-red-900')}>{desResult?.message}{driversError&&<p>{driversError}</p>}</div>}
{canPlan&&view==='weighing'&&<details data-f2-weighing-tools className='rounded border border-zinc-300 bg-white p-2'><summary className='min-h-11 cursor-pointer font-semibold'>Orígenes, historial, cierre de carga y detalle{desOn&&coverage.rows.some(r=>r.state==='pendiente')&&<span data-f2-uncovered className='ml-2 rounded bg-amber-100 px-2 text-sm text-amber-950'>{coverage.rows.filter(r=>r.state==='pendiente').length} pesada(s) sin acreditar</span>}</summary><DispatchLists server={serverTickets} identifierOf={identifierOf} returns={operations.returns} detail={ticketDetail} vehicle={identityOf} zoneOf={c=>{const id=plans.find(p=>p.id===c.assignmentId)?.order.id;return id&&zones?.has(id)&&!zonePending(zones,id)?zoneLabel(zones,id):null;}} orderOf={c=>plans.find(p=>p.id===c.assignmentId)?.order.display_label??null} day={operationalDate} captures={evaluationCaptures} annulled={new Set(annulments.map(a=>a.captureId))} lists={lists} onClose={next=>setLists(current=>[...current,next])}/>
{canPlan&&view==='weighing'&&<CaptureHistory captures={evaluationCaptures} annulments={annulments} canAnnul={captureAnnulment} listed={new Map([...lists,...operations.loadClosures].flatMap(l=>l.captureIds.map(id=>[id,l.code] as const)))} onAnnul={(captureId,reason)=>setAnnulments(current=>[...current,{captureId,reason,at:new Date().toISOString()}])}/>}
{canPlan&&view==='weighing'&&desOn&&excessSources&&<CoveragePanel rows={coverage.rows} sources={excessSources} onBind={(id,source)=>void coverage.bind(id,source)} onRefresh={coverage.refresh} onAccredit={coverage.accredit} label={id=>{const p=plans.find(x=>x.id===id);return p?label(p.order.customer_name,'Cliente no disponible'):'Sin asignación';}}/>}
{canPlan&&view==='weighing'&&<DepartureStatusPanel server={serverExit} reasons={allReasons} onReason={setReason} day={operationalDate} trailers={trailers} captures={validCaptures} lists={lists} loads={operations.loadClosures} pending={pendingOf} assignments={plans.map(p=>({id:p.id,trailer:p.trailer,order:p.order.display_label??p.order.id,customer:label(p.order.customer_name,'Cliente no disponible'),assigned:p.crates,target:goalFor(p)}))} vehicle={identityOf} driverRequired={!!driverGate}/>}
{canPlan&&view==='weighing'&&<LoadClosurePanel server={serverClose} day={operationalDate} trailers={trailers} captures={validCaptures} pending={pendingOf} supplyOf={capture=>{const origin=origins.find(o=>o.id===capture.originId),plan=plans.find(p=>p.id===capture.assignmentId);return origin?{supplier:origin.supplier,product:origin.product}:{supplier:'Sin origen',product:label((plan&&detail(plan)?.product_name)??null,'Producto no informado')};}} records={operations} onChange={setOperations} sheet={truckSheet} driverGate={driverGate}/>}
{canPlan&&view==='weighing'&&<section key={'pesadas:'+operationalDate} id="warehouse-t2-weighing-view" role="tabpanel" className="space-y-2"><p data-f2-weighing-context className="text-sm">Ruta T1 seleccionada: contexto de abastecimiento; no se infiere relación con el pedido de venta ni recepción física.</p><details data-f2-weighing-context><summary className="min-h-11 cursor-pointer text-sm font-semibold">Líneas de ruta T1 para vincular orígenes</summary><div key={actor+role+operationalDate}><T1SupplyContext site={site} actor={actor} role={role} date={operationalDate} onRows={setT1Rows}/></div></details><div data-f2-weighing-context aria-label="Asignaciones de evaluación" className="flex flex-wrap gap-2">{weighingPlans.map(p=><div key={p.id} className="rounded border border-cyan-700 bg-cyan-50 p-2 text-sm"><b>{label(p.order.display_label,"Sin referencia")}</b> · {label(detail(p)?.product_name ?? null,"Producto no disponible")} · {p.crates} jabas{p.crate?` tipo ${p.crate}`:''} · tráiler {p.trailer} (ingresado)</div>)}</div>{(()=>{const sp=weighingPlans.find(p=>p.id===selectedBlock);if(!weighingPlans.length)return null;if(!sp)return <p data-f2-weighing-context role="status" className="rounded border border-amber-400 bg-amber-50 p-2 text-sm">Hay {weighingPlans.length} asignación(es) confirmadas en sesión. Pulse «Seleccionar» en la lista «Clientes de despacho» para habilitar jabas, tara, origen y captura.</p>;const own=origins.filter(o=>o.assignmentId===sp.id);return <div data-f2-weighing-context className="space-y-1"><PlanOriginsEditor actor={actor} day={operationalDate} plan={sp} plans={plans} origins={own} allOrigins={origins} rows={supplyRows} locked={hasCapture(sp.id)} onChange={next=>setOrigins(current=>[...current.filter(o=>o.assignmentId!==sp.id),...next])}/>{own.length>1&&<label className="text-sm">Origen de la próxima pesada <select aria-label="Origen de la próxima pesada" value={captureOriginId} onChange={e=>setCaptureOriginId(e.target.value)}><option value="">Seleccione</option>{own.map(o=><option key={o.id} value={o.id}>{originLabel(o)} · pendientes {originRemaining(o,validCaptures)}</option>)}</select></label>}{evaluationCaptures.some(c=>c.assignmentId===sp.id)&&<ul aria-label={physicalScale?'Pesadas por origen':'Pesadas simuladas por origen'} className="text-sm">{evaluationCaptures.filter(c=>c.assignmentId===sp.id).map(c=><li key={c.id}>{c.source==='hardware'?'PESADA FÍSICA':'Pesada simulada'} · {c.crates} jabas · neto {c.net.toFixed(1)} kg · {c.originLabel??'sin origen'}</li>)}</ul>}</div>;})()}<div data-f2-weighing-context><button type="button" className={button} aria-pressed={showSimulator} onClick={()=>setShowSimulator(value=>!value)}>{showSimulator?"Desactivar lecturas simuladas":"Activar lecturas simuladas de balanza"}</button>{!showSimulator&&<span className="ml-2 text-sm">Active las lecturas simuladas para poder capturar.</span>}</div>{physicalScale&&selectedBlock&&<div data-f2-weighing-context key={selectedBlock}><PhysicalScalePanel initialCrate={weighingPlans.find(p=>p.id===selectedBlock)?.crate} onCapture={capturePhysical}/></div>}<WarehouseT2WeighingHmi connectedSimulation={{progress,assignments:weighingPlans.map(p=>({id:p.id,orderId:p.order.id,lineId:p.lineId,customer:label(p.order.customer_name,'Cliente no disponible'),label:label(p.order.display_label,'Pedido sin referencia')+' · '+label(p.order.lines.find(l=>l.id===p.lineId)?.product_name??null,'Producto no informado'),trailer:p.trailer,crates:p.crates,crate:p.crate})),captures:validCaptures,readings:showSimulator?simulatedReadings:[],capture:captureEvaluation,selectedAssignmentId:selectedBlock,onSelectAssignment:setSelectedBlock}} evaluationReadOnly evaluationSimulatedReadings={showSimulator} evaluationDetails={weighingDetails} syntheticPanel syntheticRouteRows={supplyRows} readings={showSimulator?simulatedReadings:[]} captures={[]} qaRegistrations={[]} onConfirmQaRegistration={()=>{}} tickets={[]} selectedTicketId={null} selectedTicket={null} onCreateTicket={()=>{}} onSelectTicket={()=>{}} onTicketsChange={()=>{}} pendingReweighingCaptureId={null} pendingReweighingTicketCode={null} onContinueReweighing={()=>{}} onStartReweighing={()=>'No disponible'} weighingMode="CRATED" onSelectWeighingMode={()=>{}} cantidadJabas={0} taraUnitaria={0} selectedCrateTypeCode={null} onSelectCrateType={()=>{}} avesPorJaba={0} avesReales={0} avesRealesManuallyCorrected={false} taraTotal={0} avesTeoricas={null} selectedProduct={null} onClearProduct={()=>{}} onCantidadJabas={()=>{}} onTaraUnitaria={()=>{}} onAvesPorJaba={()=>{}} onAvesReales={()=>{}} onCapture={()=>'No disponible'} shortcuts={[]} selectedShortcutId={null} onSelectShortcut={()=>{}} onShortcutsChange={()=>{}} contextOptions={[]} selectedContextId="" onSelectContext={()=>{}} receptionContext={null} contextsStatus="success" contextStatus="idle" contextError={null} dispatchCustomerBlocks={blocks} selectedDispatchCustomerKey={selectedBlock} onSelectDispatchCustomer={setSelectedBlock}/></section>}</details>}
 {canPlan&&view==='stock'&&<OperationalInventory/>}
 {canPlan&&view==='stock'&&<EvaluationStock records={operations} onChange={setOperations} sources={supplyRows}/>}
 {canPlan&&view==='stock'&&<p role='status'>El reporte global de almacén no filtra por jornada y queda fuera de esta evaluación acotada. Su consulta requiere alcance específico acreditado.</p>}
 </div>;
}
