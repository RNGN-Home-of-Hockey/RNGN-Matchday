// Personal logins of the broadcast console: the accounts of the hockey Break Screen (cloudflare-worker/src/broadcast-accounts.js).
import { strict as assert } from 'node:assert';
import { JSDOM } from 'jsdom';
import { asOperator, handleOperatorAccountRequest, operatorAccount } from '../cloudflare-worker/src/broadcast-accounts.js';
import { handleBroadcastOperatorRequest } from '../cloudflare-worker/src/broadcast-operator.js';
import { handleBroadcastRequest } from '../cloudflare-worker/src/broadcast-dashboard-v2.js';
import { isServiceAuthorized } from '../cloudflare-worker/src/service-auth.js';

const API = '/api/broadcast/operator/';
const env = { OPERATOR_ACCOUNTS_URL: 'https://accounts.test/', MANAGEMENT_API_SECRET: 'm', BROADCAST_OPERATOR_KEY: 'shared' };
const PERSON = { email: 'ivan@example.test', name: 'Иван Иванов', role: 'commentator', active: true };
let n = 0;
const makeToken = () => 'session_token_for_the_tests_' + String(++n).padStart(4, '0');

// the Break Screen as the Worker sees it
function breakScreen() {
  const state = { sessions: new Map(), down: false, calls: [] };
  const reply = (status, body, headers = {}) => new Response(JSON.stringify(body), { status, headers });
  state.fetcher = async (url, opts = {}) => {
    const path = new URL(url).pathname;
    state.calls.push({ path, opts });
    if (state.down) throw new Error('no answer');
    const token = /hoh_session=([^;]+)/.exec(opts.headers.cookie || '')?.[1];
    if (path === '/api/login') {
      const { email, password } = JSON.parse(opts.body);
      if (password === 'locked') return reply(429, { error: 'locked' });
      if (password === 'off') return reply(403, { error: 'no_access' });
      if (email !== PERSON.email || password !== 'right') return reply(401, { error: 'bad_login' });
      const t = makeToken(); state.sessions.set(t, PERSON);
      return reply(200, { ok: true, user: PERSON }, { 'set-cookie': `hoh_session=${t}; Max-Age=5184000; Path=/; HttpOnly; SameSite=Lax; Secure` });
    }
    if (path === '/api/logout') { state.sessions.delete(token); return reply(200, { ok: true }); }
    if (path === '/api/me') return state.sessions.has(token) ? reply(200, { user: state.sessions.get(token) }) : reply(401, { error: 'login_required' });
    return reply(404, {});
  };
  return state;
}
const req = (path, { method = 'GET', body, cookie, type = 'application/json', host = 'https://hoh.test' } = {}) => new Request(host + path, {
  method, headers: { ...(body === undefined ? {} : { 'content-type': type }), ...(cookie ? { cookie } : {}) },
  ...(body === undefined ? {} : { body: typeof body === 'string' ? body : JSON.stringify(body) }),
});
const account = (bs, action, opts) => handleOperatorAccountRequest(req(API + action, opts), env, API + action, { fetcher: bs.fetcher });
const login = (bs, body, extra = {}) => account(bs, 'login', { method: 'POST', body, ...extra });
const good = { email: PERSON.email, password: 'right' };

{ // login, me, logout
  const bs = breakScreen();
  let r = await login(bs, good);
  assert.equal(r.status, 200);
  const raw = await r.text();
  assert.deepEqual(JSON.parse(raw), { ok: true, user: { name: PERSON.name, role: 'commentator' } });
  assert.doesNotMatch(raw, /session_token|example\.test/, 'neither the session nor the e-mail is in the answer');
  const set = r.headers.get('set-cookie');
  assert.match(set, /^hoh_operator=session_token_[^;]+; Max-Age=5184000; Path=\/api\/broadcast\/operator; HttpOnly; SameSite=Lax; Secure$/);
  const cookie = set.split(';')[0];
  r = await account(bs, 'me', { cookie });
  assert.equal((await r.json()).user.name, PERSON.name);
  r = await account(bs, 'logout', { method: 'POST', body: {}, cookie });
  assert.match(r.headers.get('set-cookie'), /^hoh_operator=; Max-Age=0;/);
  assert.equal(bs.sessions.size, 0, 'the session ends at the Break Screen too');
  assert.equal((await account(bs, 'me', { cookie })).status, 401);
}
{ // refusals
  const bs = breakScreen();
  for (const [password, status, error] of [['wrong', 401, 'bad_login'], ['off', 403, 'no_access'], ['locked', 429, 'locked'], ['', 401, 'bad_login']]) {
    const r = await login(bs, { email: PERSON.email, password });
    const d = await r.json();
    assert.deepEqual([r.status, d.error], [status, error]);
    assert.ok(d.message, 'the person is told why');
    assert.equal(r.headers.get('set-cookie'), null);
  }
  assert.equal((await login(bs, 'email=a&password=b', { type: 'application/x-www-form-urlencoded' })).status, 415, 'a form of another site cannot log in');
  assert.equal((await account(bs, 'login')).status, 405);
  bs.down = true;
  assert.equal((await login(bs, good)).status, 503);
  assert.equal((await account(bs, 'me')).status, 401, 'no cookie, no question to the Break Screen');
}
{ // taken access, an outage
  const bs = breakScreen();
  const cookie = (await login(bs, good)).headers.get('set-cookie').split(';')[0];
  const who = now => operatorAccount(req('/x', { cookie }), env, { fetcher: bs.fetcher, now });
  const t = Date.now(), before = bs.calls.length;
  assert.equal((await who(t + 30_000)).name, PERSON.name);
  assert.equal(bs.calls.length, before, 'a confirmed person is not asked about for a minute');
  bs.down = true;
  assert.equal((await who(t + 3 * 3600_000)).name, PERSON.name, 'the Break Screen is down: the broadcast goes on');
  assert.equal(await who(t + 13 * 3600_000), null, 'but not for ever');
  bs.down = false; bs.sessions.clear();
  assert.equal(await who(t + 3 * 3600_000), null, 'taken access closes the console');
  bs.down = true;
  assert.equal(await who(t + 3 * 3600_000), null, 'and an outage does not open it again');
  assert.equal(await operatorAccount(req('/x', { cookie: 'hoh_operator=unknown_token_unknown_token' }), env, { fetcher: bs.fetcher }), null);
  assert.equal(await operatorAccount(req('/x', { cookie: 'hoh_operator=bad value\r' .trim() }), env, { fetcher: () => { throw new Error('must not be asked'); } }), null);
}
{ // the name in the log is the account's
  const body = { operator_id: 'op-12345678', operator_name: 'Чужое имя' };
  const r = await asOperator(req('/x', { method: 'POST', body }), { name: PERSON.name });
  assert.deepEqual(await r.json(), { ...body, operator_name: PERSON.name });
  assert.equal(await asOperator(req('/x', { method: 'POST', body: 'a=b', type: 'text/plain' }), PERSON), null);
}
{ // the console itself: the account opens it, only it, and the shared key works as before
  const bs = breakScreen(), realFetch = globalThis.fetch;
  globalThis.fetch = bs.fetcher;
  try {
    const writes = [];
    const DB = { prepare: sql => ({ bind(...a) { this.a = a; return this; }, async run() { writes.push([sql, this.a]); return {}; }, async first() { return null; }, async all() { return { results: [] }; } }) };
    const call = (path, opts) => handleBroadcastOperatorRequest(req(path, opts), { ...env, DB }, path);
    assert.equal((await call(API + 'actions')).status, 401);
    const res = await call(API + 'login', { method: 'POST', body: good });
    const cookie = res.headers.get('set-cookie').split(';')[0];
    assert.equal((await call(API + 'actions', { cookie })).status, 200);
    assert.equal((await call(API + 'leases/2026020001', { method: 'POST', cookie, body: { operator_id: 'op-12345678', operator_name: 'Чужое имя' } })).status, 200);
    assert.ok(writes.at(-1)[1].includes(PERSON.name) && !writes.at(-1)[1].includes('Чужое имя'));
    assert.equal((await call(API + 'leases/2026020001', { method: 'POST', cookie, body: 'x', type: 'text/plain' })).status, 415);
    assert.equal(await isServiceAuthorized(req('/x', { cookie }), env), false, 'an account does not open the service pages');
    const byKey = await handleBroadcastOperatorRequest(new Request('https://hoh.test' + API + 'actions', { headers: { authorization: 'Bearer shared' } }), { ...env, DB }, API + 'actions');
    assert.equal(byKey.status, 200);
  } finally { globalThis.fetch = realFetch; }
}
{ // the page: the form, a wrong password, the login, the name, the way out
  const get = async p => (await handleBroadcastRequest(new Request('https://hoh.test' + p), {}, p)).text();
  const html = await get('/broadcast'), app = await get('/broadcast/app.js');
  const GAME = { game_pk: 2026020137, season_id: '20262027', game_type: 2, scheduled_start_utc: new Date(Date.now() + 5 * 3600e3).toISOString(), game_state: 'FUT', away_tri: 'ANA', home_tri: 'NYR', away_score: 0, home_score: 0 };
  const { window } = new JSDOM(html.replace(/<script[\s\S]*?<\/script>/g, ''), { url: 'https://hoh.test/broadcast', pretendToBeVisual: true, runScripts: 'outside-only' });
  let signed = false; const leases = [];
  window.fetch = async (url, opts = {}) => {
    const path = new URL(url, 'https://hoh.test').pathname, json = (d, status = 200) => ({ ok: status < 400, status, json: async () => d });
    const body = opts.body ? JSON.parse(opts.body) : null;
    if (path === API + 'login') { signed = body.password === 'right'; return signed ? json({ ok: true, user: { name: PERSON.name, role: 'commentator' } }) : json({ ok: false, message: 'Неверная почта или пароль' }, 401); }
    if (path === API + 'logout') { signed = false; return json({ ok: true }); }
    if (path.startsWith(API)) {
      if (!signed) return json({ ok: false }, 401);
      if (path === API + 'me') return json({ ok: true, user: { name: PERSON.name } });
      if (path.includes('/leases/') && opts.method === 'POST') { leases.push(body); return json({ ok: true, lease: { ...body, expires_at: GAME.scheduled_start_utc } }); }
      return json({ ok: true, actions: [] });
    }
    if (path === '/api/broadcast/games') return json({ ok: true, counts: { games: 1 }, games: [GAME] });
    if (path.startsWith('/api/broadcast/games/')) return json({ ok: true, game: { ...GAME, away_name_ru: 'Гости', home_name_ru: 'Хозяева' }, periods: [], team_stats: [], top_players: [], events: [], cards: [], featured_cards: [], persisted_cards: [] });
    if (path === '/api/broadcast/state') return json({ ok: true, on_air: null });
    return json({ ok: true, cards: [], summary: {} });
  };
  window.eval(app);
  const $ = s => window.document.querySelector(s), settle = () => new Promise(r => setTimeout(r, 200));
  const submit = async () => { $('#oplogin').dispatchEvent(new window.Event('submit', { cancelable: true })); await settle(); };
  await settle();
  assert.ok($('#oplogin [name=email]') && $('#oplogin [name=password]'), 'a stranger sees the login form');
  assert.equal(window.document.querySelectorAll('#oplogin').length, 1);
  $('#oplogin [name=email]').value = PERSON.email; $('#oplogin [name=password]').value = 'wrong';
  await submit();
  assert.equal($('.oplogin-error').textContent, 'Неверная почта или пароль');
  assert.equal($('#oplogin [name=email]').value, PERSON.email, 'the typed e-mail stays');
  $('#oplogin [name=password]').value = 'right';
  await submit();
  assert.equal($('#oplogin'), null);
  assert.match($('#opname').textContent, /Иван Иванов/);
  assert.equal(leases.at(-1).operator_name, PERSON.name, 'the open match is taken under the own name at once');
  $('#opname-out').click(); await settle();
  assert.ok($('#oplogin'), 'after the way out the form is back');
  $('.oplogin-swap').click();
  assert.ok($('#oplogin [name=key]'), 'the shared key is still possible');
  window.close();
}
console.log('OPERATOR_ACCOUNTS_OK');
process.exit(0);
