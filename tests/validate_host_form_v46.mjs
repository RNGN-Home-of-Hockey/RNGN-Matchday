// v46: «Анкета комментатора» and the summary for the admins: the API and the bot on SQLite with the tables of the real migrations, the
// screen in jsdom. Every person here is invented for the test.
import assert from "node:assert/strict";
import fs from "node:fs";
import { createHmac } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { JSDOM } from "jsdom";
import { ABOUT_MAX, SCRIPT_PATH, cleanName, cleanPhone, handleTelegramCenterV46 } from "../cloudflare-worker/src/telegram-center-v46-hosts.js";
import { handleAdminCallback, handleAdminMessage } from "../cloudflare-worker/src/telegram-center-admin-bot.js";
import { handleTelegramCenterV35 } from "../cloudflare-worker/src/telegram-center-v35-hosts.js";
import { appLink, startMessage } from "../cloudflare-worker/src/telegram-center-app-links.js";
import { handleTeamCurrentRequest } from "../cloudflare-worker/src/team-current-routes.js";

const tick = (ms = 0) => new Promise((r) => setTimeout(r, ms));

// ---- 1) the rules ----------------------------------------------------------------------------------------------------------------
assert.equal(cleanName("  Иван   Петров "), "Иван Петров");
for (const good of ["Анна-Мария О'Нил", "Ivan Petrov", "Пётр Ильич Сёмин"]) assert.equal(cleanName(good), good);
for (const bad of ["", null, "Иван", "Иван 2", "<b>Иван</b> Петров", "x".repeat(70)]) assert.equal(cleanName(bad), null, String(bad));
assert.equal(cleanPhone("8 (900) 000-00-01"), "+79000000001");
assert.equal(cleanPhone("9000000001"), "+79000000001");
assert.equal(cleanPhone("+375 29 000 00 01"), "+375290000001");
assert.equal(cleanPhone(""), "", "the phone is optional");
for (const bad of ["12", "abc", "+7900", "+7 900 000 00 01 <b>"]) assert.equal(cleanPhone(bad), null, bad);
assert.deepEqual([appLink("host"), appLink("hosts"), appLink("host_1")], ["host", "hosts", ""]);
assert.match(startMessage("host").text, /Анкета комментатора/);
assert.equal(startMessage("bracket"), null, "the other links keep the usual words");

// ---- 2) the API on SQLite ----------------------------------------------------------------------------------------------------------
const MIG = new URL("../migrations/", import.meta.url);
const migration = (file) => fs.readFileSync(new URL(file, MIG), "utf8");
const createOf = (file, table) => migration(file).match(new RegExp(`CREATE TABLE IF NOT EXISTS ${table} \\(([\\s\\S]*?)\\n\\);`))[0];
const raw = new DatabaseSync(":memory:");
for (const t of ["teams", "games", "telegram_users"]) raw.exec(createOf("0001_hoh_data_core.sql", t));
raw.exec(createOf("0010_data_core_meta.sql", "data_core_meta"));
raw.exec(createOf("0028_user_profiles_and_exact_player_news.sql", "app_user_profiles"));
for (const f of ["0029_user_profile_username_norm", "0030_user_profile_no_spoilers", "0048_fan_predictions", "0050_fan_prediction_scores", "0052_fan_streaks_privacy", "0049_player_names_admin", "0053_fan_onboarding_activity",
  "0055_hosts_questions", "0059_week_questions", "0062_tournament_brackets", "0065_host_profiles", "0070_host_talks", "0071_user_public_ids"]) raw.exec(migration(`${f}.sql`));
const stmt = (sql, args = []) => ({
  bind: (...a) => stmt(sql, a),
  all: async () => ({ results: raw.prepare(sql).all(...args).map((x) => ({ ...x })) }),
  first: async () => { const x = raw.prepare(sql).get(...args); return x ? { ...x } : null; },
  run: async () => { const r = raw.prepare(sql).run(...args); return { meta: { changes: Number(r.changes) } }; },
});
const TOKEN = "123456:TEST";
const env = { DB: { prepare: (sql) => stmt(sql), batch: async (l) => { const out = []; for (const s of l) out.push(await s.run()); return out; } }, TELEGRAM_CENTER_BOT_TOKEN: TOKEN };
const NOW = Date.now();
const day = (n) => new Date(NOW + 3 * 3600000 - n * 86400000).toISOString().slice(0, 10);
const initDataFor = (user) => {
  const params = new URLSearchParams({ auth_date: String(Math.floor(NOW / 1000)), user: JSON.stringify(user) });
  const check = [...params.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => `${k}=${v}`).join("\n");
  params.set("hash", createHmac("sha256", createHmac("sha256", "WebAppData").update(TOKEN).digest()).update(check).digest("hex"));
  return params.toString();
};
const call = async (path, { method = "GET", user = null, body } = {}) => {
  const headers = { ...(user ? { "X-Telegram-Init-Data": initDataFor(user) } : {}), ...(body === undefined ? {} : { "Content-Type": "application/json" }) };
  const url = `/api/telegram-center-v46${path}`;
  const res = await handleTelegramCenterV46(new Request(`https://x.test${url}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }), env, url, { now: () => NOW });
  return { status: res.status, body: await res.json() };
};
// what the bot sends
const sent = [];
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, o) => { assert.match(String(url), /^https:\/\/api\.telegram\.org\/bot123456:TEST\/sendMessage$/); sent.push(JSON.parse(o.body)); return new Response("{}"); };

const HOST = { id: 9001, first_name: "Кирилл" }, STRANGER = { id: 9102, first_name: "Незнакомец", username: "stranger" }, ADMIN = { id: 9500, first_name: "Босс" };
const FORM = { full_name: "Кирилл Тестов", city: "Казань", favorite_team_tri: "UTA", about: "Комментирую с 2019 года", phone: "8 900 000-00-01", consent: true };
raw.prepare("INSERT INTO teams(tri_code,name_en,name_ru) VALUES('UTA','Utah Mammoth','Юта Маммот')").run();
raw.prepare("INSERT INTO telegram_users(telegram_user_id,first_name) VALUES(9500,'Босс')").run();
raw.prepare("INSERT INTO app_admins(telegram_user_id) VALUES(9500)").run();
// in the registry before the first visit, as the chat of the commentators was added
raw.prepare("INSERT INTO app_hosts(telegram_user_id,display_name) VALUES(9001,'Кирилл'),(9002,'Не Заходил')").run();

assert.deepEqual((await call("/me")).body, { ok: true, signed_in: false }, "a guest sees the sign-in");
assert.equal((await call("/me", { method: "POST", body: FORM })).status, 401);
{
  // a person of the registry fills in the form at once
  const me = (await call("/me", { user: HOST })).body;
  assert.deepEqual([me.status, me.filled, me.admin, me.form.full_name, me.teams.length], ["host", false, false, "Кирилл", 1]);
  for (const [bad, error] of [[{ full_name: "Кирилл" }, "invalid_name"], [{ phone: "12" }, "invalid_phone"], [{ consent: false }, "no_consent"], [{ consent: "yes" }, "no_consent"], [{ about: "x".repeat(ABOUT_MAX + 1) }, "about_too_long"],
    [{ favorite_team_tri: "XXX" }, "invalid_favorite_team"], [{ avatar_data_url: "data:text/html;base64,AAAA" }, "invalid_avatar_format"]]) {
    const r = await call("/me", { method: "POST", user: HOST, body: { ...FORM, ...bad } });
    assert.deepEqual([r.status, r.body.error], [400, error]);
  }
  assert.equal(raw.prepare("SELECT COUNT(*) n FROM host_profiles").get().n, 0, "nothing is saved with an error");
  const photo = `data:image/jpeg;base64,${Buffer.alloc(300, 7).toString("base64")}`;
  const saved = (await call("/me", { method: "POST", user: HOST, body: { ...FORM, avatar_data_url: photo } })).body;
  assert.deepEqual([saved.status, saved.filled, saved.form.full_name, saved.form.phone, saved.form.city, saved.form.favorite_team_tri], ["host", true, "Кирилл Тестов", "+79000000001", "Казань", "UTA"]);
  assert.match(saved.form.avatar_url, /^\/api\/telegram-center-photos\/[0-9a-f]{16}\/[0-9a-f]{24}\.jpg$/);
  assert.equal(raw.prepare("SELECT display_name n FROM app_hosts WHERE telegram_user_id=9001").get().n, "Кирилл Тестов", "the full name goes to the registry");
  assert.equal(sent.length, 0, "a known commentator disturbs nobody");
  // saved again without a photo: the photo stays
  await call("/me", { method: "POST", user: HOST, body: FORM });
  assert.equal(raw.prepare("SELECT avatar_bytes n FROM app_user_profiles WHERE telegram_user_id=9001").get().n, 300);
}
{
  // anybody else sends a request; nobody becomes a commentator without an admin
  const r = (await call("/me", { method: "POST", user: STRANGER, body: { ...FORM, full_name: "Пётр Чужой", phone: "" } })).body;
  assert.equal(r.status, "pending");
  assert.equal(raw.prepare("SELECT COUNT(*) n FROM app_hosts WHERE telegram_user_id=9102").get().n, 0);
  assert.deepEqual([sent.length, sent[0].chat_id], [1, 9500]);
  assert.match(sent[0].text, /Пётр Чужой \(@stranger\)/);
  assert.deepEqual(sent[0].reply_markup.inline_keyboard[0].map((b) => b.callback_data), ["hr:ok:9102", "hr:no:9102"]);
  await call("/me", { method: "POST", user: STRANGER, body: { ...FORM, full_name: "Пётр Чужой" } });
  assert.equal(sent.length, 1, "a corrected request does not write to the admins again");

  for (const path of ["/summary", "/decide", "/registry"]) {
    const o = path === "/summary" ? {} : { method: "POST", body: { id: 9102, accept: true, active: true } };
    assert.equal((await call(path, { ...o, user: STRANGER })).status, 403, path);
    assert.equal((await call(path, { ...o, user: HOST })).status, 403, path);
    assert.equal((await call(path, o)).status, 401, path);
  }
  const answers = [], said = [];
  const press = (from, data) => handleAdminCallback(env, { id: "q", from: { id: from }, data, message: { chat: { id: from } } }, async (m) => { said.push(m.text); }, async (_, t) => { answers.push(t); });
  await press(9102, "hr:ok:9102");
  assert.equal(raw.prepare("SELECT status s FROM host_profiles WHERE telegram_user_id=9102").get().s, "pending", "only an admin decides");
  await press(9500, "hr:no:9102");
  assert.equal((await call("/me", { user: STRANGER })).body.status, "declined");
  assert.deepEqual([(await call("/me", { method: "POST", user: STRANGER, body: FORM })).status, sent.length], [403, 1], "a declined person cannot ask again and again");
  await call("/me", { method: "DELETE", user: STRANGER });
  assert.deepEqual({ ...raw.prepare("SELECT status,phone,about FROM host_profiles WHERE telegram_user_id=9102").get() }, { status: "declined", phone: null, about: null });
  await press(9500, "hr:ok:9102");
  await press(9500, "hr:ok:9102");
  assert.deepEqual(answers, ["Только для админов", "Отклонён", "Принят", "Уже решено"]);
  assert.equal((await call("/me", { user: STRANGER })).body.status, "host");
  assert.equal(sent.at(-1).chat_id, 9102, "the accepted person gets a message");
  assert.match(sent.at(-1).reply_markup.inline_keyboard[0][0].web_app.url, /go=bracket$/);
  assert.deepEqual(await handleAdminCallback(env, { id: "q", from: { id: 9500 }, data: "zz:1" }, null, null), { handled: false });
}
{
  // the summary counts days, not taps
  const act = raw.prepare("INSERT INTO fan_activity(telegram_user_id,day,opens,streams,news) VALUES(9001,?,?,0,0)");
  for (const n of [0, 2, 6, 7, 29, 30]) act.run(day(n), 1);
  act.run(day(3), 0); // read a news without opening: not a visit
  raw.prepare("INSERT INTO week_questions(text) VALUES('Кто?')").run();
  raw.prepare("INSERT INTO week_answers(question_id,telegram_user_id,answer) VALUES(1,9001,'UTA')").run();
  raw.prepare("INSERT INTO week_answers(question_id,telegram_user_id,answer,entered_by) VALUES(1,9102,'UTA',9500)").run();
  const s = (await call("/summary", { user: ADMIN })).body;
  const one = s.hosts.find((h) => h.id === 9001), typed = s.hosts.find((h) => h.id === 9102), never = s.hosts.find((h) => h.id === 9002);
  assert.deepEqual([one.last_day, one.week, one.month, one.answers, one.phone, one.filled], [day(0), 3, 5, 1, "+79000000001", true]);
  assert.equal(typed.answers, 0, "an answer typed by an admin is not a visit of the commentator");
  assert.deepEqual([never.last_day, never.started, never.filled, never.week], [null, false, false, 0]);
  assert.equal(s.hosts[0].id, 9001, "those who come are above");
  assert.equal(s.invite, "https://t.me/HOH_NHL_Center_bot?start=host");

  const off = (await call("/registry", { method: "POST", user: ADMIN, body: { id: 9002, active: false } })).body;
  assert.equal(off.hosts.find((h) => h.id === 9002).active, false, "an account the bot has never seen can be taken out");
  assert.equal((await call("/registry", { method: "POST", user: ADMIN, body: { id: "x", active: false } })).status, 400);
  assert.equal((await call("/decide", { method: "POST", user: ADMIN, body: { id: 9102 } })).status, 400);
  assert.equal((await call("/me", { method: "PUT", user: HOST, body: {} })).status, 405);
  assert.equal((await call("/nope", { user: HOST })).status, 404);
}
{
  // the public list shows the photo and the words, never the phone
  raw.prepare("INSERT INTO fan_predictions(telegram_user_id,game_pk,pick,pick_tri,game_date,season_id,result,xp,settled_at) VALUES(9001,100,'home','UTA',?,'20262027','win',11,'x')").run(day(1));
  const url = "/api/telegram-center-v35/hosts", res = await handleTelegramCenterV35(new Request(`https://x.test${url}`), env, url), text = await res.text();
  const h = JSON.parse(text).hosts[0];
  assert.deepEqual([h.name, h.about, h.city], ["Кирилл Тестов", "Комментирую с 2019 года", "Казань"]);
  assert.match(h.avatar_url, /^\/api\/telegram-center-v52\/hosts\/[0-9a-f]{16}\/photo\?v=\d+$/);
  assert.ok(!text.includes("9001"), "the number of the Telegram account stays on the server");
  assert.ok(!text.includes("79000000001"), "the phone stays with the admins");
  const replies = [];
  await handleAdminMessage(env, { from: { id: 9500 }, chat: { id: 9500, type: "private" }, text: "/hosts" }, async (m) => { replies.push(m); });
  assert.match(replies[0].reply_markup.inline_keyboard[0][0].web_app.url, /go=hosts$/, "/hosts opens the summary");
}
{
  const gone = (await call("/me", { method: "DELETE", user: HOST })).body;
  assert.deepEqual([gone.status, gone.filled, gone.form.phone], ["host", false, ""], "the form goes away, the place in the registry stays");
}
globalThis.fetch = realFetch;

// ---- 3) the screen --------------------------------------------------------------------------------------------------------------------
{
  const page = await (await handleTeamCurrentRequest(new Request("https://x.test/app"), {}, "/app")).text();
  assert.match(page, /\/telegram-app\/v46-hosts\.js\?build=/, "the app loads the script");
  const script = await (await handleTelegramCenterV46(new Request(`https://x.test${SCRIPT_PATH}`), {}, SCRIPT_PATH)).text();
  const w = new JSDOM("<!doctype html><body></body>", { runScripts: "outside-only", url: "https://x.test/app" }).window;
  const calls = [];
  const TEAMS = [{ tri: "UTA", name: "Юта Маммот" }];
  let me = { ok: true, signed_in: true, admin: false, status: "new", filled: false, form: { full_name: `Гость "><img src=x>`, about: "", phone: "", city: "", favorite_team_tri: "", avatar_url: null }, teams: TEAMS };
  const person = (id, name, more) => ({ id, name, username: null, active: true, started: false, filled: false, phone: null, about: null, city: null, team: null, last_day: null, week: 0, month: 0, picks: 0, bracket: false, answers: 0, ...more });
  const all = { ok: true, today: "2026-12-21", invite: "https://t.me/test_bot?start=host", requests: [{ id: 5, name: "Пётр Чужой", username: "p", about: null, phone: null, status: "pending" }],
    hosts: [person(1, "Иван Частый", { last_day: "2026-12-20", week: 4, month: 9, filled: true, started: true }), person(2, "Олег <b>Новый</b>"), person(3, "Старый Гость", { active: false })] };
  w.HOHV15 = { api: async (url, o = {}) => {
    calls.push([url.replace("/api/telegram-center-v46", ""), o.method || "GET", o.body ? JSON.parse(o.body) : null]);
    if (url.endsWith("/me")) { if (o.method === "POST") me = { ...me, status: "pending", filled: true, form: { ...me.form, ...JSON.parse(o.body) } }; return JSON.parse(JSON.stringify(me)); }
    return JSON.parse(JSON.stringify(all));
  } };
  w.eval(script);
  const $ = (s) => w.document.querySelector(s), text = () => $("#v46Page").textContent.replace(/\s+/g, " ");
  const press = async (s) => { assert.ok($(s), s); $(s).click(); await tick(5); };
  const type = (name, value) => { const el = $(`[data-v46-f="${name}"]`); if (el.type === "checkbox") el.checked = value; else el.value = value; el.dispatchEvent(new w.Event("input", { bubbles: true })); };

  w.HOHV46.open("me");
  await tick(5);
  assert.match(text(), /Вас пока нет в реестре/);
  assert.equal($("#v46Page img"), null, "a name is never markup");
  type("full_name", "Гость Один");
  await press("[data-v46-save]");
  assert.match(text(), /Поставьте галочку/);
  assert.equal($('[data-v46-f="full_name"]').value, "Гость Один", "what was typed stays");
  type("consent", true);
  type("favorite_team_tri", "UTA");
  await press("[data-v46-save]");
  assert.deepEqual(calls.at(-1), ["/me", "POST", { full_name: "Гость Один", city: "", favorite_team_tri: "UTA", about: "", phone: "", consent: true }]);
  assert.match(text(), /Заявка отправлена/);
  assert.equal($("[data-v46-view]"), null, "no summary for a commentator");
  await press("[data-v46-close]");
  assert.equal($("#v46Page"), null);

  me = { ...me, admin: true, status: "host" };
  w.HOHV46.open("all");
  await tick(10);
  assert.match(text(), /2в реестре1с анкетой1были за неделю/);
  assert.match(text(), /вчера/);
  assert.match(text(), /Олег <b>Новый<\/b>/);
  await press('[data-v46-row="1"]');
  assert.match(text(), /за неделю4 из 7/);
  await press('[data-v46-sure="1"]');
  assert.equal(calls.filter((c) => c[0] === "/registry").length, 0, "one tap does not remove a person");
  await press('[data-v46-reg="1,0"]');
  assert.deepEqual(calls.at(-1), ["/registry", "POST", { id: 1, active: false }]);
  await press('[data-v46-filter="never"]');
  assert.equal(w.document.querySelectorAll(".v46R").length, 1);
  await press('[data-v46-decide="5,1"]');
  assert.deepEqual(calls.at(-1), ["/decide", "POST", { id: 5, accept: true }]);

  // the sign-in for a guest of the website
  me = { ok: true, signed_in: false };
  w.HOHAuth = { signedIn: () => false, needLogin: (t) => `<p>${t}</p><button data-hoh-login>Войти</button>` };
  w.HOHV46.open("all");
  await tick(10);
  assert.match(text(), /Войдите через Telegram/);
  w.close();
}
console.log("host form v46: ok");
