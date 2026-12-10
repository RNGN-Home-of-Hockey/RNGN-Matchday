import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import worker from '../cloudflare-worker/src/worker-entry.js';
import { isProtectedServicePath, isServiceAuthorized } from '../cloudflare-worker/src/service-auth.js';
import { handleBroadcastOperatorRequest } from '../cloudflare-worker/src/broadcast-operator.js';

const MANAGEMENT = 'management-test-key';
const OPERATOR = 'operator-test-key';
const env = { MANAGEMENT_API_SECRET: MANAGEMENT, BROADCAST_OPERATOR_KEY: OPERATOR };

const protectedPaths = [
  '/api/control/overview',
  '/api/control/telegram',
  '/api/control/games',
  '/api/control/players',
  '/api/control/players/8478402',
  '/api/data-core/health',
  '/data-core/health',
  '/api/telegram-app/data-status',
  '/api/telegram-notifications/status',
  '/api/telegram-center-admin/schedule/status',
  '/api/telegram-center-admin/rosters/status',
  '/api/telegram-center-v29/status',
  '/api/winline/feed-probe',
];
const publicPaths = [
  '/api/control/teams',
  '/api/telegram-app/teams',
  '/api/telegram-app/teams/TOR',
  '/api/broadcast/operator/status',
  '/api/telegram-center-v29/slate',
];

for (const path of protectedPaths) assert.equal(isProtectedServicePath(path), true, path + ' must be protected');
for (const path of publicPaths) assert.equal(isProtectedServicePath(path), false, path + ' must stay public');

const req = (path, key) => new Request('https://example.test' + path, key ? { headers: { authorization: 'Bearer ' + key } } : {});

assert.equal(await isServiceAuthorized(req('/x'), env), false, 'no header');
assert.equal(await isServiceAuthorized(req('/x', 'wrong'), env), false, 'wrong key');
assert.equal(await isServiceAuthorized(req('/x', MANAGEMENT), env), true, 'management key');
assert.equal(await isServiceAuthorized(req('/x', OPERATOR), env), false, 'operator key does not open service GETs');
assert.equal(await isServiceAuthorized(req('/x', OPERATOR), env, { operator: true }), true, 'operator key opens the console');
assert.equal(await isServiceAuthorized(req('/x', MANAGEMENT), env, { operator: true }), true, 'management key opens the console');
assert.equal(await isServiceAuthorized(req('/x', 'anything'), {}), false, 'empty secrets never match');

// The gate runs before any handler: without a key every protected path is 401, even with no D1.
for (const path of protectedPaths) {
  const res = await worker.fetch(req(path), env);
  assert.equal(res.status, 401, path + ' without key');
  const wrong = await worker.fetch(req(path, 'wrong'), env);
  assert.equal(wrong.status, 401, path + ' with wrong key');
  const operator = await worker.fetch(req(path, OPERATOR), env);
  assert.equal(operator.status, 401, path + ' with the operator key');
}
// With a key the request passes the gate (handlers may still answer 503 without D1).
for (const path of ['/api/control/overview', '/api/telegram-app/data-status']) {
  const res = await worker.fetch(req(path, MANAGEMENT), env);
  assert.notEqual(res.status, 401, path + ' with management key');
}

// Operator console: no open mode any more.
const db = { prepare() { throw new Error('D1 must not be touched without a key'); } };
const openAttempt = { BROADCAST_OPERATOR_OPEN: '1', MANAGEMENT_API_SECRET: MANAGEMENT, BROADCAST_OPERATOR_KEY: OPERATOR, DB: db };
let res = await handleBroadcastOperatorRequest(req('/api/broadcast/operator/actions'), openAttempt, '/api/broadcast/operator/actions');
assert.equal(res.status, 401, 'BROADCAST_OPERATOR_OPEN must no longer open the console');
res = await handleBroadcastOperatorRequest(req('/api/broadcast/operator/actions', 'wrong'), openAttempt, '/api/broadcast/operator/actions');
assert.equal(res.status, 401, 'a wrong key does not open the console');
res = await handleBroadcastOperatorRequest(req('/api/broadcast/operator/status'), openAttempt, '/api/broadcast/operator/status');
const status = await res.json();
assert.equal(status.operator_key_required, true);
assert.equal(status.operator_key_configured, true);

const wrangler = readFileSync(new URL('../wrangler.jsonc', import.meta.url), 'utf8');
assert.doesNotMatch(wrangler, /BROADCAST_OPERATOR_OPEN/, 'wrangler.jsonc must not open the operator console');

console.log('SERVICE_AUTH_OK');
