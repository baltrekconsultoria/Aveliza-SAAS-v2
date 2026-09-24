import type { RouteOperationalListItem } from "../../types/routesCloud";
import { listRoutesOperational } from "./routesRepository";

export const SUPPLIER_MESSAGE_ROUTE_STATUSES = [
  "scheduled",
  "moving",
  "at_farm",
  "loading",
] as const;

const PAGE_SIZE = 200;

/** Fetches every active operational route for a date, never the visible page. */
export async function listAllSupplierMessageRoutes(
  date: string,
): Promise<RouteOperationalListItem[]> {
  const routes: RouteOperationalListItem[] = [];
  let offset = 0;
  let hasMore = true;
  while (hasMore) {
    const result = await listRoutesOperational({
      routeDateFrom: date,
      routeDateTo: date,
      statuses: [...SUPPLIER_MESSAGE_ROUTE_STATUSES],
      limit: PAGE_SIZE,
      offset,
    });
    routes.push(...result.items);
    hasMore = result.pagination.hasMore;
    offset = result.pagination.offset + result.pagination.returned;
    // A malformed server pagination response must not make the UI loop forever.
    if (hasMore && result.pagination.returned === 0) {
      throw new Error("La paginación de rutas no avanzó.");
    }
  }
  return routes;
}
