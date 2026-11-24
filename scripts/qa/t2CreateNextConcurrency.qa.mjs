// DB-02-N. HTTPS/JWT concurrent mutation against the ONE approved C-001 fixture.
// This is deliberately NOT a general-purpose load-creation tool.
// No credentials, bearer tokens, or response bodies are printed or stored.
import { randomUUID } from 'node:crypto';
import { performance } from 'node:perf_hooks';

const PROJECT_URL = 'https://tvwjtuotawpamkgtiote.supabase.co';
const C001 = '10608e68-cd0d-4add-9979-44853e427d6d';
const DRIVER_PROFILE_ID = '4ec0ca59-7e5a-4750-aa71-104e6db8978f'; // Existing DRV-030 Auth profile
const ENDPOINT = PROJECT_URL + '/functions/v1/t2-permissions';
const TIMEOUT_MS = 30_000;

const configuredUrl = (process.env.SUPABASE_URL ?? '').replace(/\/$/, '');
const apiKey = process.env.SUPABASE_PUBLISHABLE_KEY ?? '';
const adminEmail = process.env.T2_QA_ADMIN_EMAIL ?? '';
const adminPassword = process.env.T2_QA_ADMIN_PASSWORD ?? '';
const injectedJwt = process.env.T2_QA_ADMIN_JWT ?? '';
const driverJwt = process.env.T2_QA_DRIVER_JWT ?? '';
const viaInjectedJwt = process.argv.includes('--jwt-from-env');
const preflightOnly = process.argv.includes('--preflight-only');
const executeRace = process.argv.includes('--execute');
const raceAck = process.env.T2_QA_RACE_ACK ?? '';

function failSafe(message) {
  console.error('NOT EXECUTED / FAIL: ' + message);
  process.exitCode = 2;
}

function okayToProceed() {
  if (preflightOnly === executeRace) return 'Select exactly one: --preflight-only or --execute';
  if (executeRace && raceAck !== 'CREATE_ONE_SYNTHETIC_C002') return 'Explicit one-time C-002 mutation acknowledgement required';
  if (configuredUrl !== PROJECT_URL) return 'Project URL mismatch';
  if (!/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(driverJwt)) return 'Missing local assigned-driver JWT';
  if (!apiKey.startsWith('sb_publishable_')) return 'Missing Supabase publishable key';
  if (viaInjectedJwt) {
    if (!/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(injectedJwt)) return 'Missing local Admin JWT';
  } else if (!adminEmail || !adminPassword) {
    return 'Missing Administrator QA credentials';
  }
  return null;
}

async function parseSafeJson(response) {
  return response.json().catch(() => ({}));
}

async function getAdminJwt() {
  const resp = await fetch(PROJECT_URL + '/auth/v1/token?grant_type=password', {
    method: 'POST',
    headers: { apikey: apiKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: adminEmail, password: adminPassword }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const body = await parseSafeJson(resp);
  if (!resp.ok || typeof body.access_token !== 'string' ||
      !/^[0-9a-f]{8}-[0-9a-f-]{27,}$/i.test(body.user?.id ?? '')) {
    throw new Error('AUTH_FAILED');
  }
  return body.access_token;
}

async function edgeCall(jwt, operation, payload, requestKey) {
  const started = performance.now();
  const startedAt = new Date().toISOString();
  try {
    const resp = await fetch(ENDPOINT, {
      method: 'POST',
      headers: {
        apikey: apiKey,
        Authorization: 'Bearer ' + jwt,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ operation, payload, ...(requestKey ? { request_key: requestKey } : {}) }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const body = await parseSafeJson(resp);
    return {
      started,
      finished: performance.now(),
      started_at: startedAt,
      status: resp.status,
      code: typeof body.code === 'string' ? body.code : null,
      request_id: typeof body.request_id === 'string' ? body.request_id : null,
      result: body.result ?? null,
      permitted: body.permitted === true,
      ok: body.ok === true,
    };
  } catch {
    return {
      started,
      finished: performance.now(),
      started_at: startedAt,
      status: null,
      code: 'NETWORK_ERROR_OR_TIMEOUT',
      result: null,
      permitted: false,
      ok: false,
    };
  }
}

function summarize(label, response, key) {
  return {
    label,
    request_key: key,
    started_at: response.started_at,
    elapsed_ms: Math.round(response.finished - response.started),
    http_status: response.status,
    error_code: response.code,
    request_id: response.request_id ?? null,
    load_id: response.result?.load_id ?? null,
    inherited_grants: response.result?.inherited_grants ?? null,
    replayed: response.result?.replayed === true,
  };
}

const configProblem = okayToProceed();
if (configProblem) {
  failSafe(configProblem);
} else {
  let stage = 'AUTH_JWT';
  try {
    const jwt = viaInjectedJwt ? injectedJwt : await getAdminJwt();
    stage = 'DRIVER_IDENTITY';
    const driverAuth = await fetch(PROJECT_URL + '/auth/v1/user', {
      headers: { apikey: apiKey, Authorization: 'Bearer ' + driverJwt },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const driverBody = await parseSafeJson(driverAuth);
    if (driverAuth.status !== 200 || driverBody.id !== DRIVER_PROFILE_ID) {
      throw new Error('DRIVER_IDENTITY_MISMATCH');
    }
    stage = 'DRIVER_PERMISSION_CHECK';
    const transferRight = await edgeCall(driverJwt, 'permission.check', { load_id: C001, action_code: 'transfer.record' });
    const emptyRight = await edgeCall(driverJwt, 'permission.check', { load_id: C001, action_code: 'empty.record' });
    if (transferRight.status !== 200 || !transferRight.permitted || emptyRight.status !== 200 || !emptyRight.permitted) {
      throw new Error('INHERITABLE_RIGHTS_NOT_EFFECTIVE');
    }
    stage = 'PERMISSION_CHECK';
    const preflight = await edgeCall(jwt, 'permission.check', {
      load_id: C001, action_code: 'load.create_next',
    });
    if (preflight.status !== 200 || preflight.permitted !== true) {
      failSafe('Admin JWT does not have live load.create_next permission on approved C-001. HTTP=' + preflight.status + ' code=' + preflight.code);
    } else if (preflightOnly) {
      console.log(JSON.stringify({
        scenario: 'DB02N_C001_READ_ONLY_HTTP_JWT_PREFLIGHT',
        result: 'PASS',
        admin_jwt_valid_for_permission_check: true,
        driver_jwt_valid_for_both_inheritable_rights: true,
        permission_http_status: preflight.status,
        permitted: preflight.permitted,
        mutation_dispatched: false,
      }, null, 2));
    } else {
      stage = 'CONCURRENT_MUTATIONS';
      // Two independent network requests are dispatched before either is awaited.
      // Different request keys test one-success / one-conflict on a common root.
      const payload = { previous_load_id: C001, driver_profile_id: DRIVER_PROFILE_ID };
      const keyA = randomUUID();
      const keyB = randomUUID();
      const [a, b] = await Promise.all([
        edgeCall(jwt, 'load.create_next', payload, keyA),
        edgeCall(jwt, 'load.create_next', payload, keyB),
      ]);
      const requests = [summarize('A', a, keyA), summarize('B', b, keyB)];
      const successes = requests.filter((x) => x.http_status === 200 && !!x.load_id);
      const conflicts = requests.filter((x) => x.http_status === 409 && x.error_code === 'T2_SUCCESSOR_ALREADY_EXISTS');
      const overlapMs = Math.max(0, Math.min(a.finished, b.finished) - Math.max(a.started, b.started));
      const oneSuccessOneConflict = successes.length === 1 && conflicts.length === 1;
      let replay = null;
      let replayValid = false;
      // Re-use the winning key only when the first race is coherent; never create a third key.
      if (oneSuccessOneConflict) {
        const winningKey = successes[0].request_key;
        const rr = await edgeCall(jwt, 'load.create_next', payload, winningKey);
        replay = summarize('winner-key-replay', rr, winningKey);
        replayValid = replay.http_status === 200 && replay.replayed === true &&
          replay.load_id === successes[0].load_id;
      }
      const inheritedTwo = oneSuccessOneConflict && successes[0].inherited_grants === 2;
      let inheritedEffective = false;
      if (inheritedTwo) {
        const [transfer, empty] = await Promise.all([
          edgeCall(driverJwt, 'permission.check', { load_id: successes[0].load_id, action_code: 'transfer.record' }),
          edgeCall(driverJwt, 'permission.check', { load_id: successes[0].load_id, action_code: 'empty.record' }),
        ]);
        inheritedEffective = transfer.status === 200 && transfer.permitted && empty.status === 200 && empty.permitted;
      }
      const passed = oneSuccessOneConflict && inheritedTwo && inheritedEffective && replayValid && overlapMs > 0;
      const report = {
        scenario: 'DB02N_C001_DISTINCT_REQUEST_KEYS_HTTP_JWT',
        result: passed ? 'PASS' : 'REVIEW_REQUIRED',
        note: 'Client HTTP in-flight overlap is measured; PostgreSQL lock-wait overlap requires separate server-side observation.',
        authorized_admin_jwt: true,
        assigned_driver_jwt_validated: true,
        c001: C001,
        client_inflight_overlap_ms: Math.round(overlapMs),
        requests,
        replay,
        assertions: {
          exactly_one_success_and_one_successor_conflict: oneSuccessOneConflict,
          exactly_two_grants_inherited_as_reported_by_backend: inheritedTwo,
          both_inherited_rights_effective_using_same_driver_jwt: inheritedEffective,
          same_key_replay_returns_same_successor: replayValid,
          two_http_calls_in_flight_together: overlapMs > 0,
        },
      };
      console.log(JSON.stringify(report, null, 2));
      if (!passed) process.exitCode = 1;
    }
  } catch (e) {
    // Never print auth responses, raw error messages, JWTs, passwords, or HTTP bodies.
    const cause = String(e?.cause?.code ?? '').match(/^[A-Z0-9_]{2,48}$/)?.[0] ?? 'NONE';
    const kind = ['TimeoutError', 'AbortError', 'TypeError'].includes(e?.name) ? e.name : 'OTHER';
    failSafe(e instanceof Error && e.message === 'AUTH_FAILED'
      ? 'AUTH rejected by Supabase (AUTH_FAILED)'
      : 'Stage=' + stage + ', error_type=' + kind + ', cause_code=' + cause);
  }
}
