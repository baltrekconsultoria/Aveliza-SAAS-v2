import type { PropsWithChildren } from "react";
import { PostHogProvider } from "@posthog/react";

const posthogProjectToken =
  import.meta.env.VITE_POSTHOG_PROJECT_TOKEN?.trim();

const posthogHost =
  import.meta.env.VITE_POSTHOG_HOST?.trim();

export const isPostHogConfigured = Boolean(
  posthogProjectToken && posthogHost,
);

export function AnalyticsProvider({
  children,
}: PropsWithChildren) {
  if (!posthogProjectToken || !posthogHost) {
    return <>{children}</>;
  }

  return (
    <PostHogProvider
      apiKey={posthogProjectToken}
      options={{
        api_host: posthogHost,
        defaults: "2026-05-30",
      }}
    >
      {children}
    </PostHogProvider>
  );
}
