const key = x => typeof x === "string" && x.length > 0;
export function classifyRouteSupply(destinationId, mapping) {
  if (!mapping || !key(mapping.bambues) || !key(mapping.trapiche) || !key(mapping.ica) ||
      new Set([mapping.bambues, mapping.trapiche, mapping.ica]).size !== 3)
    throw Error("DESTINATION_MAPPING_UNVERIFIED");
  if (!key(destinationId)) return "unknown";
  if (destinationId === mapping.bambues) return "bambues";
  if (destinationId === mapping.trapiche || destinationId === mapping.ica) return "excluded";
  return "unknown";
}
export function selectBambuesSupply(routes, mapping) {
  if (!Array.isArray(routes)) throw Error("ROUTES_REQUIRED");
  const seen = new Set();
  return routes.map(route => {
    if (!route || !key(route.routeId) || !key(route.purchaseItemId) || seen.has(route.routeId))
      throw Error("INVALID_ROUTE");
    seen.add(route.routeId);
    return { routeId: route.routeId, purchaseItemId: route.purchaseItemId,
      eligibility: classifyRouteSupply(route.destinationId, mapping) };
  });
}