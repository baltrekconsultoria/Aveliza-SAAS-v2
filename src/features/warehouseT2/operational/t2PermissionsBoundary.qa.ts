import assert from 'node:assert/strict';
import {
  T2_PERMISSION_ACTIONS, canT2ClientCommitCriticalOperation, createT2PermissionCheckRequest,
  parseT2PermissionCheckDecision,
} from './t2PermissionsBoundary';

const loadId = 'f023ab04-5c90-4deb-8aa1-238ddc25b749';
const requestId = '7457aff3-176f-41b8-9d06-6e713814bc2a';

for (const action of T2_PERMISSION_ACTIONS) {
  const request = createT2PermissionCheckRequest(loadId, action);
  assert.deepEqual(request, {
    operation: 'permission.check', payload: { load_id: loadId, action_code: action },
  });
  const serialized = JSON.stringify(request);
  assert.equal(serialized.includes('actor_id'), false);
  assert.equal(serialized.includes('profile_id'), false);
  assert.equal(serialized.includes('user_id'), false);
  assert.equal(serialized.includes('request_key'), false);
}

for (const invalidId of ['', 'c001', '11111111-1111-1111-1111-111111111111', 'not-a-uuid']) {
  assert.throws(() => createT2PermissionCheckRequest(invalidId, 'transfer.record'), TypeError);
}
assert.throws(() => createT2PermissionCheckRequest(loadId, 'permissions.manage' as never), TypeError);
assert.throws(() => createT2PermissionCheckRequest(loadId, 'withdraw.cash' as never), TypeError);

assert.deepEqual(parseT2PermissionCheckDecision({
  ok: true, permitted: true, request_id: requestId,
}), { status: 'allowed', requestId });
assert.deepEqual(parseT2PermissionCheckDecision({
  ok: true, permitted: false, request_id: requestId,
}), { status: 'denied', requestId });

for (const invalid of [
  null, undefined, '', [], 123, { ok: true }, { ok: true, permitted: 1, request_id: requestId },
  { ok: true, permitted: 'true', request_id: requestId },
  { ok: true, permitted: true, request_id: 'invalid' },
  { ok: false, permitted: true, request_id: requestId },
  { ok: true, permitted: true, request_id: null },
  { ok: true, permitted: true, request_id: requestId.slice(0, -1) },
]) {
  assert.notEqual(parseT2PermissionCheckDecision(invalid).status, 'allowed');
}
assert.equal(parseT2PermissionCheckDecision({ ok: false, code: 'UNAUTHORIZED' }).status, 'unavailable');
assert.equal(parseT2PermissionCheckDecision({ ok: false, code: 'UNAUTHORIZED' }).reason, 'backend_error');

for (const decision of [
  parseT2PermissionCheckDecision({ ok: true, permitted: true, request_id: requestId }),
  parseT2PermissionCheckDecision({ ok: true, permitted: false, request_id: requestId }),
  parseT2PermissionCheckDecision(null),
]) {
  assert.equal(canT2ClientCommitCriticalOperation(decision), false);
}
console.log('F2-T2-INT-01: permission transport and fail-closed tests PASS');
