import type { Database } from "../../types/database";
import type { AppNotification, NotificationType } from "../../types/notificationsCloud";

type NotificationRow = Database["public"]["Tables"]["notifications"]["Row"];
type SupabaseClient = typeof import("../../lib/supabase").supabase;

const NOTIFICATION_COLUMNS =
  "id, type, title, body, route_id, payload, read_at, created_at";
const NOTIFICATION_TYPES: ReadonlySet<string> = new Set<NotificationType>([
  "route_updated",
  "route_assigned",
  "route_unassigned",
  "route_completed",
  "route_actuals_updated",
  "route_cancelled",
  "route_annulled",
]);
const LIST_LIMIT = 30;

let clientPromise: Promise<SupabaseClient> | null = null;

function isNotificationsSupabaseMode(): boolean {
  return (
    import.meta.env.VITE_AUTH_MODE === "supabase" &&
    Boolean(import.meta.env.VITE_SUPABASE_URL) &&
    Boolean(import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY)
  );
}

async function getSupabaseClient(): Promise<SupabaseClient> {
  if (!isNotificationsSupabaseMode()) {
    throw new Error("Las notificaciones solo están disponibles en modo Supabase.");
  }
  if (!clientPromise) {
    clientPromise = import("../../lib/supabase").then(({ supabase }) => supabase);
  }
  return clientPromise;
}

function mapRowToDomain(
  row: Pick<
    NotificationRow,
    "id" | "type" | "title" | "body" | "route_id" | "payload" | "read_at" | "created_at"
  >,
): AppNotification {
  const type: NotificationType = NOTIFICATION_TYPES.has(row.type)
    ? (row.type as NotificationType)
    : "route_updated";
  return {
    supabaseId: row.id,
    type,
    title: row.title,
    body: row.body,
    routeId: row.route_id,
    payload:
      row.payload && typeof row.payload === "object" && !Array.isArray(row.payload)
        ? (row.payload as Record<string, unknown>)
        : {},
    readAt: row.read_at,
    createdAt: row.created_at,
  };
}

export async function listNotifications(): Promise<AppNotification[]> {
  const supabase = await getSupabaseClient();
  const { data, error } = await supabase
    .from("notifications")
    .select(NOTIFICATION_COLUMNS)
    .order("created_at", { ascending: false })
    .limit(LIST_LIMIT);
  if (error) throw error;
  return (data ?? []).map(mapRowToDomain);
}

export async function markNotificationRead(supabaseId: string): Promise<void> {
  const supabase = await getSupabaseClient();
  const { error } = await supabase
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("id", supabaseId)
    .is("read_at", null);
  if (error) throw error;
}

export async function markAllNotificationsRead(): Promise<void> {
  const supabase = await getSupabaseClient();
  const { error } = await supabase
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .is("read_at", null);
  if (error) throw error;
}

// Module-level, monotonically increasing: every call gets its own channel
// topic, never reused. Supabase-js's realtime client keeps an internal
// registry keyed by topic and hands back the SAME channel object for a
// repeated topic name; if that channel is already subscribed (e.g. a prior
// call whose cleanup hasn't run yet - routine under React StrictMode's
// mount/cleanup/mount, or any other overlapping subscribe/unsubscribe race),
// calling .on() on it again throws "cannot add 'postgres_changes' callbacks
// ... after 'subscribe()'". A unique topic per call sidesteps the race
// entirely instead of trying to sequence the async subscribe/cleanup calls
// perfectly.
let channelSequence = 0;

export async function subscribeToNotifications(
  recipientProfileId: string,
  onInsert: (notification: AppNotification) => void,
): Promise<() => void> {
  const supabase = await getSupabaseClient();
  channelSequence += 1;
  const channel = supabase
    .channel(`notifications:${recipientProfileId}:${channelSequence}`)
    .on(
      "postgres_changes",
      {
        event: "INSERT",
        schema: "public",
        table: "notifications",
        filter: `recipient_profile_id=eq.${recipientProfileId}`,
      },
      (payload: { new: NotificationRow }) => {
        onInsert(mapRowToDomain(payload.new));
      },
    )
    .subscribe();

  return () => {
    void supabase.removeChannel(channel);
  };
}

export { isNotificationsSupabaseMode };
