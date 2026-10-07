export type WarehouseT2SharePointSpikeStatus =
  | "connected"
  | "configuration_error"
  | "microsoft_unauthorized"
  | "microsoft_forbidden"
  | "rate_limited"
  | "timeout"
  | "unreachable"
  | "unexpected";

export interface WarehouseT2SharePointSpikeConfig {
  tenantId: string;
  clientId: string;
  clientSecret: string;
  siteId: string;
}

export class WarehouseT2SharePointSpikeConfigurationError extends Error {}

const requiredEnvNames = [
  "WAREHOUSE_T2_MS_TENANT_ID",
  "WAREHOUSE_T2_MS_CLIENT_ID",
  "WAREHOUSE_T2_MS_CLIENT_SECRET",
  "WAREHOUSE_T2_MS_SITE_ID",
] as const;

export function readWarehouseT2SharePointSpikeConfig(
  readEnv: (name: string) => string | undefined,
): WarehouseT2SharePointSpikeConfig {
  const values = Object.fromEntries(requiredEnvNames.map((name) => [name, readEnv(name)?.trim() ?? ""]));
  if (requiredEnvNames.some((name) => !values[name])) {
    throw new WarehouseT2SharePointSpikeConfigurationError("Missing Warehouse T2 Microsoft configuration.");
  }

  return {
    tenantId: values.WAREHOUSE_T2_MS_TENANT_ID,
    clientId: values.WAREHOUSE_T2_MS_CLIENT_ID,
    clientSecret: values.WAREHOUSE_T2_MS_CLIENT_SECRET,
    siteId: values.WAREHOUSE_T2_MS_SITE_ID,
  };
}

export function classifyMicrosoftHttpStatus(httpStatus: number): WarehouseT2SharePointSpikeStatus {
  if (httpStatus === 401) return "microsoft_unauthorized";
  if (httpStatus === 403) return "microsoft_forbidden";
  if (httpStatus === 429) return "rate_limited";
  return "unexpected";
}

export function classifyMicrosoftRequestFailure(error: unknown): WarehouseT2SharePointSpikeStatus {
  if (error instanceof DOMException && error.name === "TimeoutError") return "timeout";
  if (error instanceof Error && error.name === "AbortError") return "timeout";
  if (error instanceof TypeError) return "unreachable";
  return "unexpected";
}
