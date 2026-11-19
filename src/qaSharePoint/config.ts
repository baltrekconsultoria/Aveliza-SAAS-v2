export function sharePointProjectOrigin(value: string | undefined): string | undefined {
  if (!value || !/^https:\/\/[a-z0-9.-]+\/?$/i.test(value)) return;
  return URL.canParse(value) ? new URL(value).origin : undefined;
}

export function isSharePointPublishableKey(value: string | undefined): value is string {
  return typeof value === "string" && /^sb_publishable_[a-zA-Z0-9_-]+$/.test(value);
}
