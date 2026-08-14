import { useCallback, useEffect, useRef, useState } from "react";
import type { AppNotification } from "../../types/notificationsCloud";
import {
  isNotificationsSupabaseMode,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  subscribeToNotifications,
} from "./notificationsRepository";

export interface UseNotificationsResult {
  notifications: AppNotification[];
  unreadCount: number;
  isLoading: boolean;
  hasLoaded: boolean;
  markAsRead: (supabaseId: string) => void;
  markAllAsRead: () => void;
  refresh: () => void;
}

// Realtime delivers new notifications immediately while the recipient is
// online; the table itself remains the source of truth, so an initial fetch
// always runs on mount/profile change regardless of Realtime's own state.
export function useNotifications(
  recipientProfileId: string | null,
): UseNotificationsResult {
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [hasLoaded, setHasLoaded] = useState(false);
  const mountedRef = useRef(false);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const refresh = useCallback(() => {
    if (!recipientProfileId || !isNotificationsSupabaseMode()) return;
    setIsLoading(true);
    void listNotifications()
      .then((result) => {
        if (!mountedRef.current) return;
        setNotifications(result);
        setHasLoaded(true);
      })
      .catch(() => undefined)
      .finally(() => {
        if (mountedRef.current) setIsLoading(false);
      });
  }, [recipientProfileId]);

  useEffect(() => {
    if (!recipientProfileId || !isNotificationsSupabaseMode()) {
      setNotifications([]);
      setHasLoaded(false);
      return;
    }
    refresh();
    let unsubscribe: (() => void) | undefined;
    let disposed = false;
    void subscribeToNotifications(recipientProfileId, (notification) => {
      if (disposed) return;
      setNotifications((current) => {
        if (current.some((existing) => existing.supabaseId === notification.supabaseId)) {
          return current;
        }
        return [notification, ...current];
      });
    }).then((cleanup) => {
      if (disposed) cleanup();
      else unsubscribe = cleanup;
    });
    return () => {
      disposed = true;
      unsubscribe?.();
    };
  }, [recipientProfileId, refresh]);

  const markAsRead = useCallback((supabaseId: string) => {
    setNotifications((current) =>
      current.map((notification) =>
        notification.supabaseId === supabaseId && notification.readAt === null
          ? { ...notification, readAt: new Date().toISOString() }
          : notification,
      ),
    );
    void markNotificationRead(supabaseId).catch(() => undefined);
  }, []);

  const markAllAsRead = useCallback(() => {
    const now = new Date().toISOString();
    setNotifications((current) =>
      current.map((notification) =>
        notification.readAt === null ? { ...notification, readAt: now } : notification,
      ),
    );
    void markAllNotificationsRead().catch(() => undefined);
  }, []);

  const unreadCount = notifications.reduce(
    (total, notification) => total + (notification.readAt === null ? 1 : 0),
    0,
  );

  return {
    notifications,
    unreadCount,
    isLoading,
    hasLoaded,
    markAsRead,
    markAllAsRead,
    refresh,
  };
}
