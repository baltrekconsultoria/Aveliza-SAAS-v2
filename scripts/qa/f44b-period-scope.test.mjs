import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readOrderFixture } from './f44b-period-scope.fixture.mjs';

const stamp = Date.parse('2026-12-07T12:00:00Z');
function fixture() {
  const state = { grant: { actor: 'u1', module: 'sales', from: '2026-11-01', through: '2026-12-31', expires: '2026-12-08T00:00:00Z', revoked: false }, head: { id: 'p1', day: '2026-11-01', version: 'v1' }, details: 0 };
  const args = { actor: 'u1', day: '2026-11-01', id: 'p1', scope: async () => ({ ...state.grant }), header: async () => ({ ...state.head }), detail: async () => { state.details++; return [{ id: 'line-synthetic' }]; }, now: () => stamp };
  return { state, args };
}
test('permitted boundary day returns the verified synthetic order', async () => {
  const { args } = fixture(); assert.deepEqual((await readOrderFixture(args)).lines, [{ id: 'line-synthetic' }]);
});
test('day outside grant, invalid dates, wrong identity or module, expired and revoked deny before detail', async () => {
  for (const change of [
    x => { x.args.day = '2026-10-31'; }, x => { x.args.day = '2026-11-31'; },
    x => { x.args.actor = 'other'; }, x => { x.state.grant.module = 'routes'; },
    x => { x.state.grant.expires = '2026-12-07T12:00:00Z'; }, x => { x.state.grant.revoked = true; },
    x => { x.state.grant.from = 'bad'; },
  ]) { const x = fixture(); change(x); await assert.rejects(readOrderFixture(x.args), /SCOPE_DENIED/); assert.equal(x.state.details, 0); }
});
test('unknown or mismatched header and missing date/version deny before detail', async () => {
  for (const change of [x => { x.args.header = async () => null; }, x => { x.state.head.id = 'p2'; },
    x => { x.state.head.day = '2026-11-02'; }, x => { x.state.head.day = null; }, x => { x.state.head.version = ''; }]) {
    const x = fixture(); change(x); await assert.rejects(readOrderFixture(x.args), /SCOPE_DENIED/); assert.equal(x.state.details, 0);
  }
});
test('revocation, expiration or header change during detail suppresses the response', async () => {
  for (const change of [x => { x.state.grant.revoked = true; }, x => { x.state.grant.expires = '2026-12-07T12:00:00Z'; },
    x => { x.state.head.day = '2026-10-31'; }, x => { x.state.head.version = 'v2'; }]) {
    const x = fixture(); x.args.detail = async () => { x.state.details++; change(x); return [{ secret: 'synthetic' }]; };
    await assert.rejects(readOrderFixture(x.args), error => error.message === 'SCOPE_DENIED'); assert.equal(x.state.details, 1);
  }
});
test('a failed scope source prevents header and detail access', async () => {
  const x = fixture(); let headers = 0; x.args.scope = async () => { throw Error('unavailable'); };
  x.args.header = async () => { headers++; return x.state.head; };
  await assert.rejects(readOrderFixture(x.args), /unavailable/); assert.equal(headers, 0); assert.equal(x.state.details, 0);
});
