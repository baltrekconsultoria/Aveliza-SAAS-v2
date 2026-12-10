import {classifyRouteSupply} from "../f51b/bambues-supply.mjs";
// A per-line projection: totals are assigned crates, not stock, reception or purchase totals.
export function projectBambuesSupply(details, mapping) {
  if (!Array.isArray(details)) throw Error("DETAILS_REQUIRED");
  const seenRoutes=new Set(), seenLines=new Map(), items=new Map();
  let returnedLinesComplete=true;
  for(const route of details) {
    if(!route || typeof route.routeId!=="string" || !route.routeId ||
      typeof route.purchaseOrderId!=="string" || !route.purchaseOrderId ||
      !Array.isArray(route.lines) || typeof route.linesHasMore!=="boolean" ||
      seenRoutes.has(route.routeId)) throw Error("INVALID_ROUTE");
    seenRoutes.add(route.routeId);
    if(route.linesHasMore) returnedLinesComplete=false;
    const eligibility=classifyRouteSupply(route.destinationId,mapping);
    for(const line of route.lines) {
      if(!line || typeof line.routeLineId!=="string" || !line.routeLineId ||
        typeof line.purchaseOrderItemId!=="string" || !line.purchaseOrderItemId ||
        (line.assignedCrates!==null && (typeof line.assignedCrates!=="number" ||
          !Number.isSafeInteger(line.assignedCrates) || line.assignedCrates<0))) throw Error("INVALID_LINE");
      const signature=JSON.stringify([route.routeId,route.purchaseOrderId,line.purchaseOrderItemId,line.assignedCrates,eligibility,route.routeStatus]);
      if(seenLines.has(line.routeLineId)) {
        if(seenLines.get(line.routeLineId)!==signature) throw Error("CONFLICTING_LINE");
        continue;
      }
      seenLines.set(line.routeLineId,signature);
      let group=items.get(line.purchaseOrderItemId);
      if(!group) {group={purchaseOrderItemId:line.purchaseOrderItemId,purchaseOrderId:route.purchaseOrderId,knownAssignedCrates:0,unknown:false,routeLines:[]};items.set(line.purchaseOrderItemId,group)}
      if(group.purchaseOrderId!==route.purchaseOrderId) throw Error("ITEM_ORDER_CONFLICT");
      let decision=eligibility;
      if(route.routeStatus==="cancelled" || route.routeStatus==="annulled") decision="cancelled";
      else if(!["scheduled","moving","at_farm","loading","completed"].includes(route.routeStatus)) decision="unknown";
      if(decision==="bambues" && line.assignedCrates!==null) group.knownAssignedCrates+=line.assignedCrates;
      if(decision==="unknown" || (decision==="bambues" && line.assignedCrates===null)) group.unknown=true;
      group.routeLines.push({routeId:route.routeId,routeLineId:line.routeLineId,decision,assignedCrates:line.assignedCrates});
    }
  }
  return {returnedLinesComplete,items:[...items.values()]};
}