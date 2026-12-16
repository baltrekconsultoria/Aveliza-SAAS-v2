/**
 * Balance carried across operating days, per location, supplier and product, with the lots that entered.
 * It reuses the evaluation records and their balance rule; nothing is stored or moved.
 * Without a physical count the balance is only the net movement: the initial stock is unknown, never zero.
 */
import {activeReceptions,emptyOperations,mobileBalance,stockLines,type OperationRecords,type StockLine} from './operationRecords';

/** Single cut for every operator, in minutes after midnight in Lima. The server keeps the same value (t2.f2_inventory_control). */
export const OPERATIONAL_CUT_MINUTES=0;
/** Operating day of an instant in Lima (UTC-5). */
export function operatingDay(at:string,cutMinutes=0):string|null{
 const time=Date.parse(at);
 return Number.isNaN(time)?null:new Date(time-5*3600_000-cutMinutes*60_000).toISOString().slice(0,10);
}
export type LotEntry={lot:string;day:string;crates:number;birds:number;kg:number};
export type InventoryLine=StockLine&{anchored:boolean;lots:LotEntry[]};
const key=(x:{destination:string;supplier:string;product:string})=>x.destination+'|'+x.supplier+'|'+x.product;

/** Balance at the close of one operating day from the records of any number of saved sessions. */
export function inventoryAsOf(sessions:readonly OperationRecords[],day:string,cutMinutes=0):InventoryLine[]{
 return lines(recordsUpTo(sessions,day,cutMinutes),cutMinutes);
}
/** What is still on each truck (mobile warehouse) at that close. */
export function mobileAsOf(sessions:readonly OperationRecords[],day:string,cutMinutes=0){
 const all=recordsUpTo(sessions,day,cutMinutes);
 return all.returns.map(r=>({id:r.id,supplier:r.supplier,product:r.product,customer:r.customer,...mobileBalance(all,r)})).filter(x=>x.crates>0);
}
function recordsUpTo(sessions:readonly OperationRecords[],day:string,cutMinutes:number):OperationRecords{
 const all=emptyOperations();
 const upTo=(at:string)=>{const d=operatingDay(at,cutMinutes);return d!==null&&d<=day;};
 const seen=new Set<string>(),once=<T,>(kind:string,id:string,item:T,list:T[])=>{if(!seen.has(kind+id)){seen.add(kind+id);list.push(item);}};
 for(const ops of sessions){
  ops.receptions.filter(x=>upTo(x.at)).forEach(x=>once('r',x.id,x,all.receptions));
  ops.receptionAnnulments.filter(x=>upTo(x.at)).forEach(x=>once('a',x.captureId,x,all.receptionAnnulments));
  ops.stockCounts.filter(x=>upTo(x.at)).forEach(x=>once('c',x.id,x,all.stockCounts));
  ops.transfers.filter(x=>upTo(x.at)).forEach(x=>once('t',x.id,x,all.transfers));
  ops.returns.filter(x=>upTo(x.at)).forEach(x=>once('d',x.id,x,all.returns));
  ops.relocations.filter(x=>upTo(x.at)).forEach(x=>once('q',x.id,x,all.relocations));
  ops.returnArrivals.filter(x=>upTo(x.at)).forEach(x=>once('p',x.returnId,x,all.returnArrivals));
 }
 return all;
}
function lines(all:OperationRecords,cutMinutes:number):InventoryLine[]{
 const counted=new Set(all.stockCounts.map(key)),receptions=activeReceptions(all);
 return stockLines(all).map(line=>({...line,anchored:counted.has(key(line)),
  lots:receptions.filter(r=>key(r)===key(line)).map(r=>({lot:r.routeId,day:operatingDay(r.at,cutMinutes)!,crates:r.crates,birds:r.birds,kg:r.net}))}));
}
