export type NotificationType =
  | "route_updated"
  | "route_assigned"
  | "route_unassigned"
  | "route_completed"
  // Pre-existing Cloud type (20260819110000_driver_route_completion_
  // simplification.sql), was missing here before this audit - confirmed
  // against the live notifications_type_check definition, not assumed.
  | "route_actuals_updated"
  | "route_cancelled"
  | "route_annulled";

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
