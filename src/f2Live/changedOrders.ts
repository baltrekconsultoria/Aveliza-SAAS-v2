/** Orders whose assignments or grid cells differ from the last saved session: only those need a fresh verification. */
type Ref={orderId?:unknown;lineId?:unknown};
type Snapshot={plans?:unknown;gridDistribution?:unknown}|null;
function byLine(snapshot:Snapshot){
 const grid=snapshot?.gridDistribution as {cells?:unknown}|undefined,out=new Map<string,{order:string;items:string[]}>();
 for(const [kind,list] of [['p',snapshot?.plans],['c',grid?.cells]] as const)for(const item of Array.isArray(list)?list as Ref[]:[]){
  if(typeof item?.orderId!=='string')continue;
  const key=JSON.stringify([kind,item.orderId,item.lineId]),entry=out.get(key)??{order:item.orderId,items:[]};
  entry.items.push(JSON.stringify(Object.entries(item).sort(([a],[b])=>a.localeCompare(b))));out.set(key,entry);
 }
 return out;
}
export function changedOrders(saved:Snapshot,next:Snapshot):string[]{
 const before=byLine(saved),ids=new Set<string>();
 for(const [key,{order,items}] of byLine(next))if(JSON.stringify(items.sort())!==JSON.stringify(before.get(key)?.items.sort())&&/^[1-9]\d{0,9}$/.test(order))ids.add(order);
 return [...ids].sort();
}
