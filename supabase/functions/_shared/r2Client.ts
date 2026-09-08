import { AwsClient } from "npm:aws4fetch@1.0.20";

// Server-side-only R2 client. Builds a signed S3-compatible client from
// Supabase Edge Function secrets and exposes a purpose-built presigned-PUT
// helper for the write-once upload flow (r2-upload-init/r2-upload-finalize).
// Does not implement download/delete/list - those remain separate future
// functions that will import getR2Client() from here. See
// docs/R2_INTEGRATION.md for the current state and the evolution plan.

export type R2ErrorCategory =
  | "configuration_missing"
  | "configuration_invalid"
  | "presign_signed_headers_incomplete";

export class R2ConfigurationError extends Error {
  readonly category: R2ErrorCategory;

  constructor(category: R2ErrorCategory, message: string) {
    super(message);
    this.category = category;
  }
}

// Single source of truth for the one bucket this increment operates on.
// r2-upload-init/r2-upload-finalize compare getR2Client().bucketName against
// this constant and refuse to sign or touch R2 if they differ - r2Client.ts
// itself does not enforce this, since r2-health intentionally works against
// whatever bucket R2_BUCKET_NAME names.
export const EXPECTED_BUCKET_NAME = "aveliza-files";

export interface R2Client {
  client: AwsClient;
  bucketUrl: string;
  // Exposed so callers can verify the configured bucket matches what they
  // expect (e.g. "aveliza-files") before signing or performing any file
  // operation - this function does not enforce a specific bucket name
  // itself, since r2-health intentionally works against whatever bucket is
  // configured.
  bucketName: string;
}

// Fixed, non-configurable parameters of the write-once upload flow, exactly
// as validated empirically against Cloudflare R2 (see
// docs/R2_INTEGRATION.md): signQuery + allHeaders binding Content-Type and
// If-None-Match: * into the SigV4 signature itself, 300 second expiry.
const PRESIGNED_PUT_EXPIRES_SECONDS = 300;
const REQUIRED_PRESIGNED_PUT_SIGNED_HEADERS = ["host", "content-type", "if-none-match"];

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

  return { client, bucketUrl: `${endpoint}/${bucketName}`, bucketName };
}

export interface PresignedPutResult {
  url: string;
  requiredHeaders: { "content-type": string; "if-none-match": "*" };
  expiresIn: number;
}

// Purpose-built presigned PUT for the write-once upload flow validated
// empirically against R2 (conditional PUT via a signed If-None-Match: *).
// This is NOT a general-purpose signer: method, signQuery, allHeaders, the
// conditional header, and the expiry are all fixed here, never
// caller-configurable. Only objectKey and contentType vary per call.
//
// Fails closed (throws R2ConfigurationError, category
// "presign_signed_headers_incomplete") if the resulting presigned URL's
// X-Amz-SignedHeaders does not include host, content-type and
// if-none-match - i.e. if the write-once guarantee is not actually bound
// into the SigV4 signature, this function refuses to return a URL at all.
export async function createPresignedPutUrl(
  client: AwsClient,
  bucketUrl: string,
  objectKey: string,
  contentType: string,
): Promise<PresignedPutResult> {
  const url = new URL(`${bucketUrl}/${objectKey}`);
  url.searchParams.set("X-Amz-Expires", String(PRESIGNED_PUT_EXPIRES_SECONDS));

  const headers: Record<string, string> = {
    "content-type": contentType,
    "if-none-match": "*",
  };

  const signedRequest = await client.sign(url.toString(), {
    method: "PUT",
    headers,
    aws: { signQuery: true, allHeaders: true },
  });

  const signedUrl = signedRequest.url;
  const signedHeadersParam = new URL(signedUrl).searchParams.get("X-Amz-SignedHeaders") ?? "";
  const signedHeaderList = signedHeadersParam.split(";").filter(Boolean);

  const missing = REQUIRED_PRESIGNED_PUT_SIGNED_HEADERS.filter((header) => !signedHeaderList.includes(header));
  if (missing.length > 0) {
    throw new R2ConfigurationError(
      "presign_signed_headers_incomplete",
      `Presigned PUT is missing required signed headers: ${missing.join(", ")}`,
    );
  }

  return {
    url: signedUrl,
    requiredHeaders: { "content-type": contentType, "if-none-match": "*" },
    expiresIn: PRESIGNED_PUT_EXPIRES_SECONDS,
  };
}

// Fixed, non-configurable parameters of the temporary-read flow (r2-access):
// 60 second expiry, GET only, never caller-configurable. objectKey must
// always come from a value already read from file_assets by the caller --
// never from request input.
const PRESIGNED_GET_EXPIRES_SECONDS = 60;
const REQUIRED_PRESIGNED_GET_SIGNED_HEADERS = ["host"];

export interface PresignedGetResult {
  url: string;
  expiresIn: number;
}

// Purpose-built presigned GET for short-lived read access. Not a
// general-purpose signer: method, signQuery, allHeaders, and the expiry are
// all fixed here, never caller-configurable. Only objectKey varies per call.
//
// Fails closed (throws R2ConfigurationError, category
// "presign_signed_headers_incomplete") if the resulting presigned URL's
// X-Amz-SignedHeaders does not include host -- i.e. if host is not actually
// bound into the SigV4 signature, this function refuses to return a URL.
export async function createPresignedGetUrl(
  client: AwsClient,
  bucketUrl: string,
  objectKey: string,
): Promise<PresignedGetResult> {
  const url = new URL(`${bucketUrl}/${objectKey}`);
  url.searchParams.set("X-Amz-Expires", String(PRESIGNED_GET_EXPIRES_SECONDS));

  const signedRequest = await client.sign(url.toString(), {
    method: "GET",
    aws: { signQuery: true, allHeaders: true },
  });

  const signedUrl = signedRequest.url;
  const signedHeadersParam = new URL(signedUrl).searchParams.get("X-Amz-SignedHeaders") ?? "";
  const signedHeaderList = signedHeadersParam.split(";").filter(Boolean);

  const missing = REQUIRED_PRESIGNED_GET_SIGNED_HEADERS.filter((header) => !signedHeaderList.includes(header));
  if (missing.length > 0) {
    throw new R2ConfigurationError(
      "presign_signed_headers_incomplete",
      `Presigned GET is missing required signed headers: ${missing.join(", ")}`,
    );
  }

  return {
    url: signedUrl,
    expiresIn: PRESIGNED_GET_EXPIRES_SECONDS,
  };
}
