import {isOperationalDate} from './operationalDay';

/** Candidate DTO only: parsing never grants access or proves physical receipt. */
export type RouteDestination='bambues'|'excluded'|'unknown';
export type RouteSupplyCandidate={routeId:string;purchaseOrderId:string;routeDate:string;routeStatus:string;routeVersion:number;destinationId:string|null;destination:RouteDestination;lines:{routeLineId:string;purchaseOrderItemId:string;assignedCrates:number|null;actualCrates:number|null}[];linesHasMore:boolean;coverage:'partial'|'unverified'};
const uuid=(x:unknown):x is string=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x);
const record=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x);
const amount=(x:unknown):x is number|null=>x===null||(typeof x==='number'&&Number.isSafeInteger(x)&&x>=0);
const statuses=new Set(['scheduled','moving','at_farm','loading','completed','cancelled','annulled']);
const destinations={bambues:'9f014d6e-6291-42af-881d-5c583944a275',ica:'65099a37-ad55-464e-a7f8-9d18ba1a1187',trapiche:'4c51e740-09b9-44eb-949b-62c49dac861c'};
export function parseRouteSupplyCandidate(value:unknown,routeId:string,day:string):RouteSupplyCandidate|null{
 if(!uuid(routeId)||!isOperationalDate(day)||!record(value)||!uuid(value.routeId)||value.routeId.toLowerCase()!==routeId.toLowerCase()||!uuid(value.purchaseOrderId)||value.routeDate!==day||typeof value.routeStatus!=='string'||!statuses.has(value.routeStatus)||typeof value.routeVersion!=='number'||!Number.isSafeInteger(value.routeVersion)||value.routeVersion<1||!(value.destinationId===null||uuid(value.destinationId))||!Array.isArray(value.lines)||value.lines.length>50||typeof value.linesHasMore!=='boolean')return null;
 const destinationId=typeof value.destinationId==='string'?value.destinationId.toLowerCase():null;
 const destination:RouteDestination=destinationId===destinations.bambues?'bambues':destinationId===destinations.ica||destinationId===destinations.trapiche?'excluded':'unknown';
 const seen=new Set<string>(),lines:RouteSupplyCandidate['lines']=[];
 for(const line of value.lines){if(!record(line)||!uuid(line.routeLineId)||!uuid(line.purchaseOrderItemId)||!amount(line.assignedCrates)||!amount(line.actualCrates))return null;const id=line.routeLineId.toLowerCase();if(seen.has(id))return null;seen.add(id);lines.push({routeLineId:line.routeLineId,purchaseOrderItemId:line.purchaseOrderItemId,assignedCrates:line.assignedCrates,actualCrates:line.actualCrates})}
 return {routeId:value.routeId,purchaseOrderId:value.purchaseOrderId,routeDate:day,routeStatus:value.routeStatus,routeVersion:value.routeVersion,destinationId,destination,lines,linesHasMore:value.linesHasMore,coverage:value.linesHasMore?'partial':'unverified'};
}