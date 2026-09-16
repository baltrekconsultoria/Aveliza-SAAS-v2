import { useEffect, useRef } from "react";
import { usePostHog } from "@posthog/react";
import { useLocation } from "react-router-dom";
import { useAuth } from "../auth";
import { moduleIdFromPath } from "../routing";
import { isPostHogConfigured } from "./AnalyticsProvider";

export function AnalyticsIdentityBridge() {
  const posthog = usePostHog();

  const {
    loading,
    mode,
    user,
    role,
    status,
  } = useAuth();

  const location = useLocation();

  const identifiedUserIdRef = useRef<string | null>(null);
  const lastTrackedModuleKeyRef = useRef<string | null>(null);
  const anonymousResetDoneRef = useRef(false);

  const userId = user?.id ?? null;
  const effectiveRole = role ?? user?.role ?? null;

  useEffect(() => {
    if (!isPostHogConfigured || !posthog || loading) {
      return;
    }

    if (status === "authenticated" && userId) {
      anonymousResetDoneRef.current = false;

      if (identifiedUserIdRef.current !== userId) {
        posthog.identify(userId, {
          role: effectiveRole,
          auth_mode: mode,
        });

        identifiedUserIdRef.current = userId;
        lastTrackedModuleKeyRef.current = null;
      }

      posthog.register({
        role: effectiveRole ?? "unknown",
        auth_mode: mode,
        app_environment: import.meta.env.MODE,
      });

      const moduleId = moduleIdFromPath(location.pathname);

      if (!moduleId) {
        lastTrackedModuleKeyRef.current = null;
        return;
      }

      const moduleKey = `${userId}:${location.pathname}`;

      if (lastTrackedModuleKeyRef.current !== moduleKey) {
        posthog.capture("module_viewed", {
          module_id: moduleId,
          pathname: location.pathname,
        });

        lastTrackedModuleKeyRef.current = moduleKey;
      }

      return;
    }

    if (!anonymousResetDoneRef.current) {
      posthog.reset();
      anonymousResetDoneRef.current = true;
    }

    identifiedUserIdRef.current = null;
    lastTrackedModuleKeyRef.current = null;
  }, [
    loading,
    posthog,
    mode,
    status,
    userId,
    effectiveRole,
    location.pathname,
  ]);

  return null;
}