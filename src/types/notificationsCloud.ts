export type NotificationType =
  | "route_updated"
  | "route_assigned"
  | "route_unassigned"
  | "route_completed";

export interface AppNotification {
  supabaseId: string;
  type: NotificationType;
  title: string;
  body: string;
  routeId: string | null;
  payload: Record<string, unknown>;
  readAt: string | null;
  createdAt: string;
}
