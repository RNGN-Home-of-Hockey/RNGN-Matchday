// v54 «Обратная связь»: the API and the delivery on SQLite with the tables of the real migrations, Telegram is a stub, the screen in jsdom.
// Every person here is invented for the test.
import assert from "node:assert/strict";
import fs from "node:fs";
import { createHmac } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { JSDOM } from "jsdom";
import { LIMITS, PUSH, SCRIPT_PATH, cleanText, handleTelegramCenterV54, phoneOf, runFeedbackDelivery } from "../cloudflare-worker/src/telegram-center-v54-feedback.js";
import { handleTeamCurrentRequest } from "../cloudflare-worker/src/team-current-routes.js";
import { adminApp } from "../cloudflare-worker/src/telegram-center-v51-admin-ui.js";

const tick = (ms = 0) => new Promise((r) => setTimeout(r, ms));
const MIG = new URL("../migrations/", import.meta.url), files = fs.readdirSync(MIG);
const migration = (n) => fs.readFileSync(new URL(files.find((f) => f.startsWith(n)), MIG), "utf8");
const raw = new DatabaseSync(":memory:");
raw.exec(migration("0001").match(/CREATE TABLE IF NOT EXISTS telegram_users \(([\s\S]*?)\n\);/)[0]);
raw.exec("CREATE TABLE app_admins(telegram_user_id INTEGER PRIMARY KEY,added_by INTEGER,created_at TEXT DEFAULT CURRENT_TIMESTAMP);");
raw.exec(migration("0069"));
raw.exec(migration("0072"));
raw.exec(migration("0072")); // a second run changes nothing
const stmt = (sql, args = []) => ({
  bind: (...a) => stmt(sql, a),
  all: async () => ({ results: raw.prepare(sql).all(...args).map((x) => ({ ...x })) }),
  first: async () => { const x = raw.prepare(sql).get(...args); return x ? { ...x } : null; },
  run: async () => ({ meta: { changes: Number(raw.prepare(sql).run(...args).changes) } }),
});
const TOKEN = "123456:TEST";
const env = { DB: { prepare: (sql) => stmt(sql), batch: async (l) => { for (const s of l) await s.run(); return []; } }, TELEGRAM_CENTER_BOT_TOKEN: TOKEN };
let clock = Date.now();
const initDataFor = (user) => {
  const p = new URLSearchParams({ auth_date: String(Math.floor(Date.now() / 1000)), user: JSON.stringify(user) });
  const check = [...p.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => `${k}=${v}`).join("\n");
  p.set("hash", createHmac("sha256", createHmac("sha256", "WebAppData").update(TOKEN).digest()).update(check).digest("hex"));
  return p.toString();
};
const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148";
const call = async (path, { method = "GET", user = null, init = null, ip = "203.0.113.5", body, over = {} } = {}) => {
  const headers = { "CF-Connecting-IP": ip, "User-Agent": IPHONE };
  if (user || init) headers["X-Telegram-Init-Data"] = init || initDataFor(user);
  const url = `/api/telegram-center-v54${path}`;
  const res = await handleTelegramCenterV54(new Request(`https://x.test${url}`, { method, headers, body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body) }), { ...env, ...over }, url.split("?")[0], { now: () => clock });
  const text = await res.text();
  return { status: res.status, text, body: JSON.parse(text) };
};
let n = 0;
const send = (o = {}, rest = {}) => call("/send", { method: "POST", ...o, body: { key: `key-0000000000000-${n += 1}`, topic: "bug", text: "Не открывается матч", screen: "Матчи", where: "telegram", version: "54.0", ...rest } });
let sent = [], dead = new Set(), broken = false;
globalThis.fetch = async (url, o) => {
  assert.equal(String(url), `https://api.telegram.org/bot${TOKEN}/sendMessage`);
  if (broken) throw new Error("network");
  const p = JSON.parse(o.body);
  if (dead.has(p.chat_id)) return new Response(JSON.stringify({ ok: false }), { status: 403 });
  sent.push(p);
  return new Response(JSON.stringify({ ok: true, result: { message_id: 1 } }));
};
const deliver = async () => { await runFeedbackDelivery(env, { now: clock }); const s = sent; sent = []; return s; };
const later = (min) => { clock += min * 60000; };
const count = (sql) => Number(Object.values(raw.prepare(sql).get())[0]);

const FAN = { id: 9100001, first_name: "Анна <b>", username: "anna_fan" }, NONICK = { id: 9100002, first_name: "Пётр" }, ADMIN = { id: 9500001, first_name: "Админ" }, SMM = { id: 9600001, first_name: "СММ" };
raw.exec("INSERT INTO app_admins(telegram_user_id) VALUES(9500001),(9500002); INSERT INTO app_smm(telegram_user_id) VALUES(9600001);");

// ---- 1) the small rules ------------------------------------------------------------------------------------------------------------
assert.equal(cleanText("  раз \n\n\n\n два\u202e\u0000 "), "раз\n\n два");
for (const bad of ["", "Ок", "x".repeat(1001), null]) assert.equal(cleanText(bad), null);
assert.equal(phoneOf(IPHONE, "telegram"), "iPhone, iOS 18.5, Telegram");
assert.equal(phoneOf("Mozilla/5.0 (Linux; Android 14; SM-S911B Build/UP1A; wv) AppleWebKit/537.36", "icon"), "Android 14, SM-S911B, иконка на экране");
assert.equal(phoneOf("Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36", "browser"), "Android 10, браузер");
assert.equal(phoneOf("", "<b>"), "Неизвестное устройство");

// ---- 2) a signed-in fan and a guest -------------------------------------------------------------------------------------------------
assert.deepEqual((await send({ user: FAN }, { text: "Кнопка <a href='x'>не</a> жмётся & всё", contact: "чужой" })).body, { ok: true });
assert.deepEqual((await send({}, { topic: "wish", contact: "@guest_nick" })).body, { ok: true });
assert.deepEqual((await send({ init: "user=%7B%22id%22%3A1%7D&auth_date=1&hash=00" }, { topic: "problem", text: "Не работает вход" })).body, { ok: true }, "a broken sign-in does not stop the message");
assert.equal((await send({ user: NONICK }, { topic: "advice" })).status, 200);
assert.equal(count("SELECT COUNT(*) FROM app_feedback"), 4);
assert.doesNotMatch(JSON.stringify(raw.prepare("SELECT * FROM app_feedback").all()), /203\.0\.113/, "the address is not stored");
let got = await deliver();
assert.equal(got.length, 8, "each of the two admins gets each message");
assert.deepEqual([...new Set(got.map((m) => m.chat_id))].sort(), [9500001, 9500002], "the SMM gets nothing");
got = got.filter((m) => m.chat_id === 9500001).map((m) => { assert.equal(m.parse_mode, "HTML"); return m.text; });
assert.match(got[0], /<b>Техническая ошибка<\/b>, обращение №1\n<blockquote>Кнопка &lt;a href='x'&gt;не&lt;\/a&gt; жмётся &amp; всё<\/blockquote>\nОт кого: Анна &lt;b&gt;, @anna_fan\nЭкран: Матчи\nТелефон: iPhone, iOS 18\.5, Telegram\nВерсия 54\.0, \d+ \S+, \d\d:\d\d МСК$/);
assert.doesNotMatch(got[0], /чужой/);
assert.match(got[1], /От кого: <a href="tg:\/\/user\?id=9100002">Пётр<\/a>/, "no nick: a link to the person");
assert.match(got[2], /Пожелание[\s\S]*гость, контакт: @guest_nick/);
assert.match(got[3], /Проблема[\s\S]*гость, вход не сработал, контакт не оставлен/);
later(5);
assert.equal((await deliver()).length, 0, "delivered once");

// ---- 3) what is refused -------------------------------------------------------------------------------------------------------------
for (const [what, error] of [[{ topic: "x" }, "invalid_topic"], [{ topic: "toString" }, "invalid_topic"], [{ text: "ok" }, "invalid_text"], [{ text: "x".repeat(1001) }, "invalid_text"], [{ key: "1" }, "invalid_body"]]) {
  const r = await send({ user: FAN }, what);
  assert.deepEqual([r.status, r.body.error], [400, error]);
}
for (const body of ["{", "[]", `"${"x".repeat(20000)}"`]) assert.equal((await call("/send", { method: "POST", body })).status, 400);
assert.equal((await call("/send")).status, 405);
assert.equal((await call("/nothing")).status, 404);
assert.equal(count("SELECT COUNT(*) FROM app_feedback"), 4);

// ---- 4) the second try of the same text ------------------------------------------------------------------------------------------------
later(24 * 60 + 1);
const same = { key: "same-key-0123456789" };
assert.equal((await send({ user: FAN }, same)).status, 200);
assert.equal((await send({ user: FAN }, same)).status, 200);
assert.equal(count("SELECT COUNT(*) FROM app_feedback"), 5);
assert.equal((await deliver()).length, 2);

// ---- 5) the limits ------------------------------------------------------------------------------------------------------------------
later(24 * 60 + 1);
for (let i = 0; i < LIMITS.user_hour; i += 1) assert.equal((await send({ user: FAN })).status, 200);
let r = await send({ user: FAN });
assert.deepEqual([r.status, r.body.error], [429, "too_many"]);
assert.equal((await send({ user: NONICK })).status, 200, "the limit of one fan is not the limit of another");
assert.deepEqual((await Promise.all(Array.from({ length: LIMITS.guest_hour + 3 }, () => send({ ip: "2001:db8:1:2::1" })))).map((x) => x.status).sort().slice(-4), [200, 429, 429, 429]);
assert.equal((await send({ ip: "2001:db8:1:2:ffff:1:2:3" })).status, 429, "the same home of IPv6");
assert.equal((await send({ ip: "2001:db8:1:3::1" })).status, 200);
let day = LIMITS.user_hour;
while (day < LIMITS.user_day) { later(61); for (let i = 0; i < LIMITS.user_hour; i += 1, day += 1) assert.equal((await send({ user: FAN })).status, 200); }
later(61);
assert.equal((await send({ user: FAN })).status, 429, "the limit of the day");
// the admins: a few in a minute, a limit in an hour, the signed-in before the guests
got = await deliver();
assert.equal(got.length, 2 * PUSH.tick);
assert.ok(got.every((m) => !/гость/.test(m.text)));
raw.exec("UPDATE app_feedback_deliveries SET sent_at='2000-01-01 00:00:00' WHERE sent_at IS NULL");
later(24 * 60 + 1);
for (let i = 0; i < PUSH.hour + 10; i += 1) assert.equal((await send({ ip: `198.51.100.${i}` })).status, 200);
let pushed = 0;
for (let i = 0; i < 30; i += 1) { pushed += (await deliver()).length; later(1); }
assert.equal(pushed, 2 * PUSH.guests_hour, "a flood of guests stops at the limit of the hour");
assert.equal((await send({ user: NONICK })).status, 200);
assert.equal((await deliver()).length, 2, "and does not hold up a signed-in fan");
for (let i = 0; i < 62; i += 1) { later(1); pushed += (await deliver()).length; }
assert.ok(pushed > 2 * PUSH.guests_hour, "the rest comes in the next hour");
raw.exec("UPDATE app_feedback_deliveries SET sent_at='2000-01-01 00:00:00' WHERE sent_at IS NULL");
raw.prepare("INSERT INTO app_feedback(client_key,client_hash,topic,text,created_at) VALUES('old','x','bug','x','2020-01-01 00:00:00')").run();
await deliver();
assert.equal(count("SELECT COUNT(*) FROM app_feedback WHERE client_key='old' AND client_hash IS NOT NULL"), 0, "the hash of the address is wiped");

// ---- 6) not delivered: again ------------------------------------------------------------------------------------------------------------
later(24 * 60 + 1);
broken = true;
assert.deepEqual((await send({ user: FAN }, { text: "Бот молчит" })).body, { ok: true }, "saved without the bot");
assert.equal((await deliver()).length, 0);
broken = false;
assert.equal((await deliver()).length, 0, "not at once");
later(2);
dead.add(9500002);
got = await deliver();
assert.deepEqual(got.map((m) => m.chat_id), [9500001]);
later(10);
dead.clear();
assert.deepEqual((await deliver()).map((m) => m.chat_id), [9500002], "only the one who has not got it");
later(600);
assert.equal((await deliver()).length, 0);
await send({ user: FAN }, { text: "Два запуска сразу" });
await Promise.all([runFeedbackDelivery(env, { now: clock }), runFeedbackDelivery(env, { now: clock })]);
assert.equal(sent.length, 2, "two ticks at once do not send twice");
sent = [];
await send({ user: FAN }, { text: "Админа сняли" });
raw.exec("DELETE FROM app_admins WHERE telegram_user_id=9500002");
assert.deepEqual((await deliver()).map((m) => m.chat_id), [9500001], "a former admin gets nothing");

// the spare copy has no schedule: it sends at once or says that it could not
const spare = { over: { SPARE_MODE: "1" }, user: NONICK };
assert.equal((await send(spare)).status, 200);
assert.equal(sent.length, 1);
sent = [];
broken = true;
const before = count("SELECT COUNT(*) FROM app_feedback");
assert.equal((await send(spare)).status, 502);
assert.equal(count("SELECT COUNT(*) FROM app_feedback"), before);
broken = false;

// ---- 7) who may read ------------------------------------------------------------------------------------------------------------------
for (const [user, status] of [[null, 401], [FAN, 403], [SMM, 403], [ADMIN, 200]]) assert.equal((await call("/list", { user })).status, status);
for (const [user, status] of [[null, 401], [FAN, 403], [SMM, 403]]) assert.equal((await call("/done", { method: "POST", user, body: { id: 1, done: true } })).status, status);
assert.equal(count("SELECT COUNT(*) FROM app_feedback WHERE status='done'"), 0);
let list = (await call("/list", { user: ADMIN }));
assert.doesNotMatch(list.text, /9100001|9100002|950000|telegram_user|client_/, "no numbers of Telegram");
assert.equal(list.body.items.length, 30);
assert.equal(list.body.more, true);
const next = (await call(`/list?before=${list.body.items[29].id}`, { user: ADMIN })).body;
assert.ok(next.items[0].id < list.body.items[29].id);
assert.equal((await call("/done", { method: "POST", user: ADMIN, body: { id: 1, done: true } })).status, 200);
list = (await call("/list?state=done", { user: ADMIN })).body;
assert.deepEqual([list.items.length, list.items[0].id, list.items[0].nick, list.counts.done], [1, 1, "anna_fan", 1]);
assert.equal((await call("/done", { method: "POST", user: ADMIN, body: { id: 1, done: false } })).status, 200);
assert.equal((await call("/done", { method: "POST", user: ADMIN, body: { id: 99999, done: true } })).status, 404);
for (const body of [{ id: "x", done: true }, { id: 1 }, null]) assert.equal((await call("/done", { method: "POST", user: ADMIN, body })).status, 400);

// ---- 8) the screen ----------------------------------------------------------------------------------------------------------------------
const shell = await (await handleTeamCurrentRequest(new Request("https://x.test/app"), env, "/app")).text();
assert.ok(shell.includes("/telegram-app/v54-feedback.js?build="));
const script = await (await handleTelegramCenterV54(new Request(`https://x.test${SCRIPT_PATH}`), env, SCRIPT_PATH)).text();
const open = (api, { stored = null, init = "" } = {}) => {
  const dom = new JSDOM('<!DOCTYPE html><html data-v42-tab="matches"><body><div class="app"><main id="view"><p>a</p></main></div><nav id="v42Nav"></nav></body></html>', { url: "https://x.test/app", runScripts: "outside-only", pretendToBeVisual: true });
  const w = dom.window;
  if (stored) w.localStorage.setItem("hoh-feedback-v1", JSON.stringify(stored));
  w.Telegram = { WebApp: { initData: init } };
  w.HOHV15 = { api, state: { profile: false } };
  w.eval(script);
  const $ = (s) => w.document.querySelector(s);
  return { w, $, type: (s, v) => { $(s).value = v; $(s).dispatchEvent(new w.Event("input", { bubbles: true })); }, press: async (s) => { assert.ok($(s), s); $(s).click(); await tick(5); } };
};
{
  const calls = [];
  let fail = "Failed to fetch";
  const { w, $, type, press } = open(async (url, o) => { calls.push(JSON.parse(o.body)); if (fail) throw new Error(fail); return { ok: true }; });
  assert.equal($("#view").nextElementSibling.className, "v54End");
  $("#view").innerHTML = "<p>b</p>";
  await tick();
  assert.equal(w.document.querySelectorAll(".v54End").length, 1);
  // a page over the app: at the end of it, again after its redraw, above the stuck button
  const page = w.document.createElement("div");
  page.id = "v52Page";
  w.document.body.appendChild(page);
  for (let i = 0; i < 2; i += 1) {
    page.innerHTML = '<div class="v52In"><h2>Ваш вопрос</h2><div class="v52D"></div></div>';
    await tick();
    assert.equal($(".v52D").previousElementSibling.className, "v54End");
  }
  await press("#v52Page [data-v54-open]");
  assert.equal(w.HOHV54.state.screen, "Комментаторы: Ваш вопрос");
  w.HOHV54.close();
  page.remove();
  await press("[data-v54-open]");
  assert.ok($("#v54Contact"), "a guest may leave a contact");
  await press("[data-v54-send]");
  assert.match($(".v54Bad").textContent, /тему/);
  await press('[data-v54-topic="wish"]');
  await press("[data-v54-send]");
  assert.match($(".v54Bad").textContent, /хотя бы/);
  assert.equal(calls.length, 0);
  type("#v54Text", "Хочу <b>тёмный</b> фон");
  type("#v54Contact", "@nick");
  await press("[data-v54-send]");
  assert.match($(".v54Bad").textContent, /Текст сохранён/);
  assert.equal($("#v54Text").value, "Хочу <b>тёмный</b> фон");
  w.HOHV54.close();
  assert.equal($("#v54Page"), null);
  await press("[data-v54-open]");
  assert.equal($("#v54Text").value, "Хочу <b>тёмный</b> фон", "the text waits");
  assert.equal(JSON.parse(w.localStorage.getItem("hoh-feedback-v1")).topic, "wish", "after a restart too");
  fail = "too_many";
  await press("[data-v54-send]");
  assert.match($(".v54Bad").textContent, /Слишком много/);
  assert.equal(calls[0].key, calls[1].key, "the same text, the same key");
  type("#v54Text", "Хочу другой фон");
  fail = "";
  await press("[data-v54-send]");
  assert.notEqual(calls[2].key, calls[1].key);
  assert.deepEqual({ ...calls[2], key: 0 }, { topic: "wish", text: "Хочу другой фон", contact: "@nick", screen: "Матчи", where: "browser", version: "54.0", key: 0 });
  assert.match($("#v54Page").textContent, /Спасибо/);
  assert.equal(w.localStorage.getItem("hoh-feedback-v1"), null);
  await press(".v54Go");
  assert.equal($("#v54Page"), null);
}
{
  const { $, press } = open(async () => ({ ok: true }), { init: "x", stored: { topic: "bug", text: "С прошлого раза" } });
  await press("[data-v54-open]");
  assert.equal($("#v54Contact"), null, "a signed-in fan is known");
  assert.equal($("#v54Text").value, "С прошлого раза");
}
{
  const { $, press } = open(async () => ({ ok: true }), { init: `user=x&auth_date=${Math.floor(Date.now() / 1000) - 25 * 3600}` });
  await press("[data-v54-open]");
  assert.ok($("#v54Contact"), "a sign-in older than a day is a guest for the server: the contact is asked");
}
// «Админка»: the tab is for the full admins only
for (const role of ["admin", "smm"]) {
  const item = (id) => ({ id, topic: "Проблема", text: `Текст ${id} <i>`, name: null, nick: null, contact: "@x", login_failed: true, screen: "Матчи", phone: "iPhone", version: "54.0", time: "сегодня", done: false }), calls = [];
  const { w, $, press } = open(async (url, o) => {
    calls.push([url, o && o.body]);
    if (url.endsWith("/me")) return { role, signed_in: true };
    if (url.endsWith("/week")) return { questions: [], xp: 1 };
    return url.endsWith("/done") ? { ok: true } : { state: "new", counts: { new: 2, done: 0 }, more: false, items: [item(2), item(1)] };
  }, { init: "x" });
  w.eval(`(${adminApp.toString()})()`);
  w.HOHV51.open();
  await tick(20);
  assert.equal(Boolean($('[data-v51-tab="feedback"]')), role === "admin");
  if (role === "smm") continue;
  await press('[data-v51-tab="feedback"]');
  await tick(20);
  assert.match($("#v51Page").textContent, /Текст 2 <i>[\s\S]*Гость, вход не сработал, @x/);
  assert.equal($("#v51Page").querySelectorAll(".v54End").length, 1);
  await press('[data-v51-done="2"]');
  await tick(20);
  assert.deepEqual(calls.at(-1), ["/api/telegram-center-v54/done", '{"id":2,"done":true}']);
  assert.doesNotMatch($("#v51Page").textContent, /Текст 2/);
  assert.match($("#v51Page").textContent, /Новые 1Разобрано 1/);
  // the loaded page is cleared, there are more: they can still be opened
  w.HOHV51.state.fb.more = true;
  await press('[data-v51-done="1"]');
  await tick(20);
  await press("[data-v51-older]");
  await tick(20);
  assert.match(calls.at(-1)[0], /state=new&before=0$/);
  assert.match($("#v51Page").textContent, /Текст 2/);
}
console.log("v54 feedback: ok");
process.exit(0);
