// DB-02-N: one-time, explicitly gated HTTPS/JWT QA of revocation on C-002 ONLY.
// NEVER revoke any C-001 grants. Requires a verified successor from the
// t2CreateNextConcurrency.qa.mjs race; not a reusable permissions utility.
// Secrets and raw HTTP bodies are intentionally not logged.
import { randomUUID } from 'node:crypto';

const FIXED_URL = 'https://tvwjtuotawpamkgtiote.supabase.co';
const ROOT = '10608e68-cd0d-4add-9979-44853e427d6d';
const DRIVER_PROFILE = '4ec0ca59-7e5a-4750-aa71-104e6db8978f';
const apiKey = process.env.SUPABASE_PUBLISHABLE_KEY ?? '';
const url = (process.env.SUPABASE_URL ?? '').replace(/\/$/, '');
const adminJwt = process.env.T2_QA_ADMIN_JWT ?? '';
const driverJwt = process.env.T2_QA_DRIVER_JWT ?? '';
const c002 = process.env.T2_QA_C002_ID ?? '';
const transferGrant = process.env.T2_QA_C002_TRANSFER_GRANT ?? '';
const emptyGrant = process.env.T2_QA_C002_EMPTY_GRANT ?? '';
const ack = process.env.T2_QA_REVOCATION_ACK ?? '';
const preflight = process.argv.includes('--preflight-only');
const execute = process.argv.includes('--execute');
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const TIMEOUT_MS = 30_000;

function fail(code) {
  console.error('DB02N_REVOKE_FAIL: ' + code);
  process.exitCode = 2;
}

async function edge(jwt, operation, payload, requestKey) {
  try {
    const response = await fetch(FIXED_URL + '/functions/v1/t2-permissions', {
      method: 'POST',
      headers: {
        apikey: apiKey,
        Authorization: 'Bearer ' + jwt,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ operation, payload, ...(requestKey ? { request_key: requestKey } : {}) }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const data = await response.json().catch(() => null);
    return {
      status: response.status,
      ok: data?.ok === true,
      code: typeof data?.code === 'string' ? data.code : 'UNSPECIFIED',
      permitted: typeof data?.permitted === 'boolean' ? data.permitted : null,
      result: data?.result ?? null,
    };
  } catch {
    return { status: null, ok: false, code: 'NETWORK_OR_TIMEOUT', permitted: null, result: null };
  }
}

async function check(jwt, loadId, action, expected) {
  const res = await edge(jwt, 'permission.check', { load_id: loadId, action_code: action });
  if (res.status !== 200 || !res.ok || res.permitted !== expected) {
    throw Error('PERMISSION_CHECK_MISMATCH_' + action + '_' + (expected ? 'ALLOWED' : 'DENIED'));
  }
}
async function checkPreview(grantId, action, mode, expectedCount) {
  const res = await edge(adminJwt, 'revoke.preview', { grant_id: grantId, mode });
  if (res.status !== 200 || !res.ok || res.result?.mode !== mode ||
      res.result?.affected_count !== expectedCount ||
      !Array.isArray(res.result?.grants) ||
      res.result.grants.length !== expectedCount ||
      (expectedCount === 1 && (
        res.result.grants[0]?.grant_id !== grantId ||
        res.result.grants[0]?.load_id !== c002 ||
        res.result.grants[0]?.action_code !== action
      ))) {
    throw Error('REVOKE_PREVIEW_UNEXPECTED_' + action + '_' + mode);
  }
}
async function revokeOne(grantId, action, mode) {
  const payload = {
    grant_id: grantId,
    mode,
    expected_count: 1,
    reason: 'DB02N QA verified successor grant revocation',
  };
  const requestKey = randomUUID();
  const first = await edge(adminJwt, 'revoke', payload, requestKey);
  if (first.status !== 200 || !first.ok || first.result?.revoked_count !== 1 || first.result?.mode !== mode ||
      first.result?.replayed === true) throw Error('REVOKE_NOT_COMMITTED_' + action + '_' + first.code);
  await check(driverJwt, c002, action, false);
  const replay = await edge(adminJwt, 'revoke', payload, requestKey);
  if (replay.status !== 200 || !replay.ok || replay.result?.replayed !== true ||
      replay.result?.revoked_count !== 1) throw Error('REPLAY_INVALID_' + action);
  await checkPreview(grantId, action, mode, 0);
  const stale = await edge(adminJwt, 'revoke', payload, randomUUID());
  if (stale.status !== 409 || stale.code !== 'T2_SCOPE_CHANGED') {
    throw Error('STALE_SCOPE_NOT_REJECTED_' + action);
  }
}

if (preflight === execute) {
  fail('CHOOSE_ONE_MODE');
} else if (url !== FIXED_URL ||
           !apiKey.startsWith('sb_publishable_') ||
           !UUID.test(c002) || c002 === ROOT || !UUID.test(transferGrant) ||
           !UUID.test(emptyGrant) || transferGrant === emptyGrant ||
           !/^[\w-]+\.[\w-]+\.[\w-]+$/.test(adminJwt) ||
           !/^[\w-]+\.[\w-]+\.[\w-]+$/.test(driverJwt)) {
  fail('MISSING_OR_INVALID_SAFE_INPUTS');
} else if (execute && ack !== 'REVOKE_C002_INHERITED_QA_GRANTS') {
  fail('EXPLICIT_REVOCATION_ACK_REQUIRED');
} else {
  try {
    const res = await fetch(FIXED_URL + '/auth/v1/user', {
      headers: { apikey: apiKey, Authorization: 'Bearer ' + driverJwt },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const account = await res.json().catch(() => null);
    if (res.status !== 200 || account?.id !== DRIVER_PROFILE) throw Error('DRIVER_JWT_IDENTITY_MISMATCH');

    // Fail-safe preconditions: the LIVE driver JWT must have both inherited
    // permissions and must still have the original C-001 permissions.
    await check(adminJwt, ROOT, 'load.create_next', true);
    await check(driverJwt, ROOT, 'transfer.record', true);
    await check(driverJwt, ROOT, 'empty.record', true);
    await check(driverJwt, c002, 'transfer.record', true);
    await check(driverJwt, c002, 'empty.record', true);
    await checkPreview(transferGrant, 'transfer.record', 'LOAD_ONLY', 1);
    await checkPreview(emptyGrant, 'empty.record', 'SUBTREE', 1);

    if (preflight) {
      console.log(JSON.stringify({
        scenario: 'DB02N_C002_REVOCATION_JWT_READ_ONLY',
        result: 'PASS', mutation_dispatched: false,
        driver_authenticated: true,
        source_grants_effective: true,
        successor_grants_effective: true,
        expected_qa_scopes_confirmed: true,
      }, null, 2));
    } else {
      // Only the two inherited C-002 grants are ever modified.
      await revokeOne(transferGrant, 'transfer.record', 'LOAD_ONLY');
      await check(driverJwt, ROOT, 'transfer.record', true);
      await check(driverJwt, c002, 'empty.record', true);
      await revokeOne(emptyGrant, 'empty.record', 'SUBTREE');
      await check(driverJwt, ROOT, 'empty.record', true);
      await check(driverJwt, c002, 'transfer.record', false);
      await check(driverJwt, c002, 'empty.record', false);
      console.log(JSON.stringify({
        scenario: 'DB02N_C002_REVOCATION_EFFECTIVE_HTTP_JWT',
        result: 'PASS',
        revoked_only_successor_inherited_grants: 2,
        predecessor_authorizations_preserved: true,
        same_driver_jwt_denied_after_revoke: true,
        replay_receipt_does_not_restore_grant: true,
        changed_scope_rejected: true,
        subtree_descendant_cascade_proven: false,
        note: 'SUBTREE on a leaf tests the mode and effective denial, not cascade to C-003.',
      }, null, 2));
    }
  } catch (e) {
    // Do not retry an --execute run after a partial revoke without reconciling SQL.
    fail(e instanceof Error && /^([A-Z0-9_]+)$/.test(e.message) ? e.message : 'REQUEST_FAILED_RECONCILE_BEFORE_RETRY');
  }
}
