import { AwsClient } from "npm:aws4fetch@1.0.20";

// Minimal, server-side-only R2 client foundation. This module only builds a
// signed S3-compatible client from Supabase Edge Function secrets - it does
// not implement upload/download/delete/list. Those will be added as separate
// functions that import getR2Client() from here, once this foundation is
// approved and validated. See docs/R2_INTEGRATION.md for the evolution plan.

export type R2ErrorCategory =
  | "configuration_missing"
  | "configuration_invalid";

export class R2ConfigurationError extends Error {
  readonly category: R2ErrorCategory;

  constructor(category: R2ErrorCategory, message: string) {
    super(message);
    this.category = category;
  }
}

export interface R2Client {
  client: AwsClient;
  bucketUrl: string;
}

const R2_ENDPOINT_HOST_PATTERN = /^[a-z0-9-]+\.r2\.cloudflarestorage\.com$/i;
const R2_BUCKET_NAME_PATTERN = /^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/;

// R2_ENDPOINT always comes from the Edge Function's own environment
// (Supabase secrets) - this function never accepts an endpoint from request
// body/query/header. Any value reaching here is operator-configured, not
// user-supplied, but it is still validated defensively before use.
function normalizeR2Endpoint(rawEndpoint: string): string {
  const trimmed = rawEndpoint.trim().replace(/\/+$/, "");

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new R2ConfigurationError("configuration_invalid", "R2 endpoint is not a valid URL.");
  }

  if (parsed.protocol !== "https:") {
    throw new R2ConfigurationError("configuration_invalid", "R2 endpoint must use HTTPS.");
  }
  if (!R2_ENDPOINT_HOST_PATTERN.test(parsed.hostname)) {
    throw new R2ConfigurationError("configuration_invalid", "R2 endpoint host is not an allowed R2 host.");
  }
  if (parsed.pathname !== "/" && parsed.pathname !== "") {
    throw new R2ConfigurationError("configuration_invalid", "R2 endpoint must not include a path.");
  }
  if (parsed.search || parsed.hash) {
    throw new R2ConfigurationError("configuration_invalid", "R2 endpoint must not include query or fragment.");
  }

  return `${parsed.protocol}//${parsed.hostname}`;
}

function readRequiredEnv(name: string): string {
  const value = Deno.env.get(name);
  if (!value || value.trim().length === 0) {
    throw new R2ConfigurationError("configuration_missing", `Missing required environment variable: ${name}`);
  }
  return value;
}

// Builds a signed S3-compatible client for the configured R2 bucket.
// Throws R2ConfigurationError (never leaks secret values) if configuration
// is missing or malformed.
export function getR2Client(): R2Client {
  const accountId = readRequiredEnv("R2_ACCOUNT_ID");
  const accessKeyId = readRequiredEnv("R2_ACCESS_KEY_ID");
  const secretAccessKey = readRequiredEnv("R2_SECRET_ACCESS_KEY");
  const bucketName = readRequiredEnv("R2_BUCKET_NAME");
  const rawEndpoint = readRequiredEnv("R2_ENDPOINT");
  const region = readRequiredEnv("R2_REGION");

  if (!R2_BUCKET_NAME_PATTERN.test(bucketName)) {
    throw new R2ConfigurationError("configuration_invalid", "R2 bucket name has an unexpected format.");
  }

  // accountId is validated for shape only (used nowhere else); the endpoint
  // itself is the value actually used to reach R2.
  if (!/^[a-f0-9]{32}$/i.test(accountId)) {
    throw new R2ConfigurationError("configuration_invalid", "R2 account id has an unexpected format.");
  }

  const endpoint = normalizeR2Endpoint(rawEndpoint);

  const client = new AwsClient({
    accessKeyId,
    secretAccessKey,
    region,
    service: "s3",
  });

  return { client, bucketUrl: `${endpoint}/${bucketName}` };
}
