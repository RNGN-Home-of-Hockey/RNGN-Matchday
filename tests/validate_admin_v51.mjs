// v51: «Админка» for the SMM: who may see it, the question of the week, the numbers and the brackets on SQLite with the tables of the
// real migrations; the screen in jsdom. Every person here is invented for the test.
import assert from "node:assert/strict";
import fs from "node:fs";
import { createHmac } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { JSDOM } from "jsdom";
import { SCRIPT_PATH, handleTelegramCenterV51 } from "../cloudflare-worker/src/telegram-center-v51-admin.js";
import { gameStats, plural } from "../cloudflare-worker/src/telegram-center-v51-admin-data.js";
import { handleAdminMessage } from "../cloudflare-worker/src/telegram-center-admin-bot.js";
import { handleTelegramCenterV46 } from "../cloudflare-worker/src/telegram-center-v46-hosts.js";
import { SCRIPT_PATH as WEEK_SCRIPT, checkWeek, handleTelegramCenterV37, parseWeek } from "../cloudflare-worker/src/telegram-center-v37-week.js";
import { appLink } from "../cloudflare-worker/src/telegram-center-app-links.js";
import { handleTeamCurrentRequest } from "../cloudflare-worker/src/team-current-routes.js";

const tick = (ms = 0) => new Promise((r) => setTimeout(r, ms));

// ---- 1) the rules ----------------------------------------------------------------------------------------------------------------
assert.deepEqual([1, 2, 5, 11, 21, 112].map((n) => plural(n, "а", "б", "в")), ["а", "б", "в", "в", "а", "в"]);
assert.equal(appLink("admin"), "admin");
assert.equal(appLink("admin_1"), "");
for (const [raw, error] of [[null, "invalid_text"], [{ text: "Кто?" }, "invalid_text"], [{ text: "x".repeat(201) }, "invalid_text"], [{ text: "Кто победит?", options: ["Да"] }, "invalid_options"], [{ text: "Кто победит?", options: "Да; Нет" }, "invalid_options"],
  [{ text: "Кто победит?", options: Array.from({ length: 9 }, (_, i) => `в${i}`) }, "invalid_options"], [{ text: "Кто победит?", options: ["Да", "x".repeat(41)] }, "option_too_long"], [{ text: "Кто победит?", options: ["Да", " да! "] }, "same_options"],
  [{ text: "Кто победит?", kind: "team", options: ["1", "2", "3", "4", "5"] }, "invalid_options"]]) assert.equal(checkWeek(raw).error, error, JSON.stringify(raw));
assert.deepEqual(checkWeek({ text: "  Кто   победит? ", options: ["Да", "", " Нет "] }), { text: "Кто победит?", kind: "options", options: ["Да", "Нет"] });
assert.deepEqual(parseWeek("Куда обменяют? | команда | Останется"), { text: "Куда обменяют?", kind: "team", options: ["Останется"] }, "the command of the bot works as before");
{
  const s = gameStats([{ side: "l", host: 0, n: 2, l: 3, r: 1 }, { side: "l", host: 1, n: 1, l: null, r: null }, { side: "r", host: 0, n: 1, l: 1, r: 2 }], { l: 1, r: 2 });
  assert.deepEqual([s.total, s.lp, s.rp, s.fans.lp, s.fans.rp, s.hosts.lp, s.popular, s.right, s.exact], [4, 75, 25, 67, 33, 100, { scores: ["3:1"], n: 2 }, 1, 1]);
  const none = gameStats([], { l: 1, r: 2 });
  assert.deepEqual([none.total, none.lp, none.rp, none.popular, none.right, none.exact], [0, 0, 0, null, 0, 0]);
}

// ---- 2) the API on SQLite ----------------------------------------------------------------------------------------------------------
const MIG = new URL("../migrations/", import.meta.url);
const migration = (file) => fs.readFileSync(new URL(file, MIG), "utf8");
const createOf = (file, table) => migration(file).match(new RegExp(`CREATE TABLE IF NOT EXISTS ${table} \\(([\\s\\S]*?)\\n\\);`))[0];
const raw = new DatabaseSync(":memory:");
for (const t of ["teams", "games", "telegram_users"]) raw.exec(createOf("0001_hoh_data_core.sql", t));
raw.exec(createOf("0010_data_core_meta.sql", "data_core_meta"));
raw.exec(createOf("0028_user_profiles_and_exact_player_news.sql", "app_user_profiles"));
for (const f of ["0029_user_profile_username_norm", "0030_user_profile_no_spoilers", "0048_fan_predictions", "0050_fan_prediction_scores", "0052_fan_streaks_privacy", "0049_player_names_admin", "0053_fan_onboarding_activity",
  "0055_hosts_questions", "0059_week_questions", "0062_tournament_brackets", "0065_host_profiles", "0069_app_smm"]) raw.exec(migration(`${f}.sql`));
const stmt = (sql, args = []) => ({
  bind: (...a) => stmt(sql, a),
  all: async () => ({ results: raw.prepare(sql).all(...args).map((x) => ({ ...x })) }),
  first: async () => { const x = raw.prepare(sql).get(...args); return x ? { ...x } : null; },
  run: async () => { const r = raw.prepare(sql).run(...args); return { meta: { changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid) } }; },
});
const TOKEN = "123456:TEST";
const env = { DB: { prepare: (sql) => stmt(sql), batch: async (l) => { const out = []; for (const s of l) out.push(await s.run()); return out; } }, TELEGRAM_CENTER_BOT_TOKEN: TOKEN };
const initDataFor = (user) => {
  const params = new URLSearchParams({ auth_date: String(Math.floor(Date.now() / 1000)), user: JSON.stringify(user) });
  const check = [...params.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => `${k}=${v}`).join("\n");
  params.set("hash", createHmac("sha256", createHmac("sha256", "WebAppData").update(TOKEN).digest()).update(check).digest("hex"));
  return params.toString();
};
let NOW = Date.parse("2026-12-26T12:00:00Z"); // before the first game of the tournament
const API = "/api/telegram-center-v51";
const request = (url, { method = "GET", user = null, body, init } = {}) => new Request(`https://x.test${url}`, { method, headers: { ...(user || init ? { "X-Telegram-Init-Data": init || initDataFor(user) } : {}) }, body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body) });
const call = async (path, o) => {
  const res = await handleTelegramCenterV51(request(API + path, o), env, `${API}${path.split("?")[0]}`, { now: () => NOW });
  return { status: res.status, body: await res.json() };
};
const ADMIN = { id: 9500, first_name: "Босс", username: "boss" }, SMM = { id: 9600, first_name: "Эсэмэм", username: "Smm_Nick" }, HOST = { id: 9001, first_name: "Кирилл" }, FAN = { id: 9101, first_name: "Фан", username: "fan" };
const user = (id, nick, host = null, hidden = false) => {
  raw.prepare("INSERT INTO telegram_users(telegram_user_id,username) VALUES(?,?)").run(id, nick);
  if (host) raw.prepare("INSERT INTO app_hosts(telegram_user_id,display_name) VALUES(?,?)").run(id, host);
  if (nick) raw.prepare("INSERT INTO app_user_profiles(telegram_user_id,display_username) VALUES(?,?)").run(id, nick);
  if (hidden) raw.prepare("INSERT INTO fan_profiles(telegram_user_id,public_board) VALUES(?,0)").run(id);
};
user(9500, "boss"); user(9001, null, "Кирилл Тестов"); user(9002, null, "Анна Пробная"); user(9101, "fan"); user(9102, "secret_fan", null, true); user(9103, null);
raw.prepare("INSERT INTO host_profiles(telegram_user_id,full_name,phone,status,consent_at) VALUES(9001,'Кирилл Тестов','+79000000001','approved','x')").run();
raw.prepare("INSERT INTO app_admins(telegram_user_id) VALUES(9500)").run();

// the bot: the role is given by an admin only
const say = async (from, text) => { const out = []; const r = await handleAdminMessage(env, { from, chat: { id: from.id, type: "private" }, text }, async (m) => { out.push(m); }); return { handled: r.handled, text: out.map((m) => m.text).join("\n"), out }; };
assert.equal((await say(FAN, "/smm_add @fan")).handled, false);
raw.prepare("INSERT INTO app_admin_invites(username) VALUES('smm_nick')").run();
assert.match((await say(ADMIN, "/smm_add @Smm_Nick")).text, /ещё не открывал бота[\s\S]*приглашение в полные админы снято/);
assert.equal(raw.prepare("SELECT COUNT(*) n FROM app_admin_invites").get().n, 0, "the smaller role takes the place of the invitation of a full admin");
assert.equal((await call("/me", { user: SMM })).body.role, null, "an invitation alone opens nothing");
assert.equal((await say(FAN, "/admin")).handled, false);
{
  const r = await say(SMM, "/admin");
  assert.match(r.out[0].reply_markup.inline_keyboard[0][0].web_app.url, /go=admin$/);
  assert.ok(!/\/name|\/wjc|\/admin_add/.test(r.text), "the SMM does not get the commands");
}
// taken away before the app was ever opened, and by the number after the nick has changed
assert.match((await say(ADMIN, "/smm_del @smm_nick")).text, /больше не видит/);
assert.equal((await call("/me", { user: SMM })).body.role, null);
raw.prepare("INSERT INTO app_smm(telegram_user_id) VALUES(9600)").run();
raw.prepare("UPDATE telegram_users SET username=NULL WHERE telegram_user_id=9600").run();
assert.match((await say(ADMIN, "/smm")).text, /Эсэмэм, номер 9600/);
assert.match((await say(ADMIN, "/smm_del 9600")).text, /больше не видит/);
assert.equal((await call("/me", { user: SMM })).body.role, null);
raw.prepare("INSERT INTO app_smm(telegram_user_id) VALUES(9600)").run();
raw.prepare("UPDATE telegram_users SET username='Smm_Nick' WHERE telegram_user_id=9600").run();
assert.equal((await say(SMM, "/admin")).handled, true, "the door works again and again");
for (const c of ["/smm_add @fan", "/smm", "/admin_add @fan", "/admins", "/hosts", "/name Финни", "/wjc Чехия Норвегия 3:2", "/week Кто? | Да; Нет"]) assert.equal((await say(SMM, c)).handled, false, `${c} is for the admins`);
assert.equal(raw.prepare("SELECT COUNT(*) n FROM app_admins").get().n, 1, "the SMM is not an admin");
assert.match((await say(ADMIN, "/smm")).text, /• @Smm_Nick/);
assert.match((await say(ADMIN, "/smm_add @boss")).text, /уже полный админ/);
assert.match((await say(ADMIN, "/smm_add")).text, /Напишите так/);

// the server refuses everybody else on every address
const ROUTES = [["/week"], ["/week", { text: "Кто победит?", options: ["Да", "Нет"] }], ["/week/check", { text: "Кто победит?", options: ["Да", "Нет"] }], ["/week/close", { id: 1 }], ["/week/result", { id: 1, answer: "o1" }], ["/games"], ["/game?league=nhl&id=1"], ["/brackets"]];
for (const [path, body] of ROUTES) {
  const o = body ? { method: "POST", body } : {};
  assert.equal((await call(path, o)).status, 401, `${path}: a guest`);
  assert.equal((await call(path, { ...o, init: `${initDataFor(SMM)}0` })).status, 401, `${path}: a forged signature`);
  for (const who of [FAN, HOST]) { const r = await call(path, { ...o, user: who }); assert.deepEqual([r.status, r.body], [403, { ok: false, error: "staff_only" }], path); }
}
assert.equal(raw.prepare("SELECT COUNT(*) n FROM week_questions").get().n, 0, "nothing was asked by a stranger");
assert.deepEqual([(await call("/me")).body, (await call("/me", { user: FAN })).body.role, (await call("/me", { user: SMM })).body.role, (await call("/me", { user: ADMIN })).body.role], [{ ok: true, signed_in: false, role: null }, null, "smm", "admin"]);
{
  const url = "/api/telegram-center-v46/summary";
  assert.equal((await handleTelegramCenterV46(request(url, { user: SMM }), env, url)).status, 403, "the phones of the commentators stay with the admins");
}
assert.equal((await call("/nope", { user: SMM })).status, 404);
assert.equal((await call("/constructor", { user: SMM })).status, 404);
assert.equal((await call("/games", { user: SMM, method: "POST", body: {} })).status, 405);

// the question of the week
{
  const ask = (body, path = "/week") => call(path, { method: "POST", user: SMM, body });
  const check = await ask({ text: "Кто победит в группе?", kind: "options", options: ["Швеция", "США", "Финляндия"] }, "/week/check");
  assert.deepEqual([check.body.question.status, check.body.question.options.length, check.body.question.results], ["open", 3, null]);
  assert.equal(raw.prepare("SELECT COUNT(*) n FROM week_questions").get().n, 0, "a preview saves nothing");
  assert.equal((await ask("{")).status, 400);
  assert.equal((await ask("null")).status, 400);
  assert.equal((await ask({ text: "x".repeat(5000) })).status, 413);
  assert.deepEqual([(await ask({ text: "Кто победит?", options: ["Да"] })).body.error], ["invalid_options"]);
  await ask({ text: "Первый вопрос?", options: ["Да", "Нет"] });
  const r = (await ask({ text: "Кто победит в группе?", kind: "options", options: ["Швеция", "США", "Финляндия"] })).body;
  assert.deepEqual(r.questions.map((q) => [q.text, q.status]), [["Кто победит в группе?", "open"], ["Первый вопрос?", "closed"]], "one question is open at a time");
  assert.equal((await ask({ text: "Кто победит в группе?", kind: "options", options: ["Швеция", "США", "Финляндия"] })).body.questions.length, 2, "sent twice, asked once");
  assert.equal(raw.prepare("SELECT created_by c FROM week_questions WHERE question_id=2").get().c, 9600);
  const vote = raw.prepare("INSERT INTO week_answers(question_id,telegram_user_id,answer) VALUES(2,?,?)");
  for (const [id, a] of [[9001, "o1"], [9002, "o2"], [9101, "o1"], [9102, "o1"], [9103, "o3"]]) vote.run(id, a);
  const q = (await call("/week", { user: SMM })).body.questions[0];
  assert.deepEqual([q.stats.all.total, q.stats.fans.total, q.stats.hosts.total, q.stats.fans.rows[0], q.people], [5, 3, 2, { key: "o1", label: "Швеция", count: 2, pct: 67 }, []]);
  assert.equal(q.post, "Кто победит в группе?\nБолельщики: Швеция 67%, Финляндия 33% (3 ответа)\nКомментаторы HOH: Швеция 50%, США 50% (2 ответа)");
  assert.equal((await ask({ id: 2 }, "/week/close")).body.questions[0].status, "closed");
  assert.equal((await ask({ id: 2 }, "/week/close")).status, 409);
  assert.equal((await ask({ id: 77 }, "/week/close")).status, 404);
  assert.equal((await ask({ id: 2, answer: "o9" }, "/week/result")).status, 400);
  const done = (await ask({ id: 2, answer: "o1" }, "/week/result")).body.questions.find((x) => x.id === 2);
  assert.deepEqual([done.status, done.answer_label, done.stats.all.right, done.stats.fans.right, done.stats.hosts.right], ["settled", "Швеция", 3, 2, 1]);
  assert.deepEqual(done.people, [{ name: "Кирилл Тестов", host: true }, { name: "@fan", host: false }], "a hidden fan is in the sums, not in the names");
  assert.match(done.post, /Верный ответ: Швеция\. Угадали 3 из 5$/);
  assert.deepEqual(raw.prepare("SELECT telegram_user_id id FROM week_answers WHERE xp=30 ORDER BY 1").all().map((x) => x.id), [9001, 9101, 9102]);
  assert.equal((await ask({ id: 2, answer: "o2" }, "/week/result")).status, 409, "the result is told once");
  assert.equal(raw.prepare("SELECT COUNT(*) n FROM week_answers WHERE xp=30").get().n, 3);
  // the bot of the admins goes the same way
  await say(ADMIN, "/week Будет овертайм? | Да; Нет");
  assert.match((await say(ADMIN, "/week_result Да")).text, /Угадали 0 из 0/);
  raw.prepare("UPDATE week_questions SET status='hidden' WHERE question_id=3").run();
  assert.equal((await call("/week", { user: SMM })).body.questions.length, 2);
  assert.equal((await ask({ id: 3 }, "/week/close")).status, 404);
  // the picture for the social networks in the card of «Трибуна» is for the SMM too
  const url = "/api/telegram-center-v37/week", card = async (u) => (await (await handleTelegramCenterV37(request(url, { user: u }), env, url)).json()).admin;
  assert.deepEqual([await card(SMM), await card(ADMIN), await card(FAN)], [true, true, false]);
}

// the games of the NHL: the score of a guess is home and away in the base, guests — hosts on the screen
{
  const g = raw.prepare("INSERT INTO games(game_pk,season_id,game_type,scheduled_start_utc,game_state,home_tri,away_tri,home_score,away_score,period_type) VALUES(?,'20262027',2,?,?,?,?,?,?,?)");
  for (const [tri, en] of [["MIN", "Minnesota"], ["WPG", "Winnipeg"], ["NYR", "New York"], ["WSH", "Washington"]]) raw.prepare("INSERT INTO teams(tri_code,name_en) VALUES(?,?)").run(tri, en);
  g.run(101, "2026-12-26T18:00:00Z", "OFF", "MIN", "WPG", 4, 2, "REG");
  g.run(102, "2026-12-27T00:00:00Z", "FUT", "NYR", "WSH", 0, 0, null);
  g.run(103, "2026-12-27T02:00:00Z", "PPD", "MIN", "NYR", 0, 0, null);
  g.run(104, "2026-12-27T18:00:00Z", "FUT", "MIN", "NYR", 0, 0, null);
  const p = raw.prepare("INSERT INTO fan_predictions(telegram_user_id,game_pk,pick,pick_tri,game_date,season_id,score_home,score_away) VALUES(?,101,?,?,'2026-12-26','20262027',?,?)");
  p.run(9001, "home", "MIN", 4, 2); p.run(9002, "away", "WPG", null, null); p.run(9101, "home", "MIN", 4, 2); p.run(9102, "home", "MIN", 4, 2); p.run(9103, "away", "WPG", 1, 3);
  const day = (await call("/games?league=nhl&date=2026-12-26", { user: SMM })).body;
  assert.deepEqual(day.games.map((x) => [x.id, x.left.code, x.right.code, x.status, x.result, x.stats.total]), [[101, "WPG", "MIN", "final", { l: 2, r: 4, ending: "REG" }, 5], [102, "WSH", "NYR", "future", null, 0], [103, "NYR", "MIN", "void", null, 0]]);
  assert.deepEqual([day.prev, day.next, day.post], ["2026-12-25", "2026-12-27", "Виннипег — Миннесота 2:4\nВиннипег 40%, Миннесота 60% (5 голосов)"]);
  assert.equal((await call("/games?date=2026-02-31", { user: SMM })).body.date, "2026-12-26", "a wrong date is today");
  const one = (await call("/game?league=nhl&id=101", { user: SMM })).body.game;
  assert.deepEqual([one.stats.right, one.stats.exact, one.stats.popular, one.hosts], [3, 3, { scores: ["2:4"], n: 3 }, ["Кирилл Тестов"]]);
  assert.deepEqual(one.exact.map((x) => x.name), ["Кирилл Тестов", "@fan"]);
  assert.equal(one.post, "Виннипег — Миннесота 2:4\nБолельщики: Виннипег 33%, Миннесота 67% (3 голоса)\nКомментаторы HOH: Виннипег 50%, Миннесота 50% (2 голоса)\nПопулярный счёт: 2:4\nПобедителя угадали 3 из 5\nТочный счёт угадали: 3, среди них Кирилл Тестов");
  for (const [q, status] of [["league=nhl&id=999", 404], ["league=nba&id=1", 400], ["league=nhl&id=x", 400], ["league=wjc&id=25", 404]]) assert.equal((await call(`/game?${q}`, { user: SMM })).status, status, q);
}
// the tournament: a guess of the winner alone has −1 for the loser and is not a score; a guess for another pair does not count
{
  const p = raw.prepare("INSERT INTO tournament_picks(tournament,telegram_user_id,game_no,home,away,home_score,away_score) VALUES('wjc2027',?,?,?,?,?,?)");
  p.run(9001, 2, "SWE", "FIN", 3, 2); p.run(9101, 2, "SWE", "FIN", 0, -1); p.run(9102, 2, "SWE", "FIN", -1, 0); p.run(9103, 2, "SWE", "USA", 5, 0);
  const before = (await call("/games?league=wjc&date=2026-01-01", { user: SMM })).body;
  assert.deepEqual([before.date, before.prev, before.games.length, before.games[1].status], ["2026-12-26", null, 4, "future"]);
  raw.prepare("INSERT INTO tournament_results(tournament,game_no,home,away,home_score,away_score,ending,source) VALUES('wjc2027',2,'SWE','FIN',3,2,'OT','wiki')").run();
  const one = (await call("/game?league=wjc&id=2", { user: SMM })).body.game;
  assert.deepEqual([one.stats.total, one.stats.l, one.stats.popular, one.stats.right, one.stats.exact, one.exact.length], [3, 2, { scores: ["3:2"], n: 1 }, 2, 1, 1]);
  assert.match(one.post, /^Швеция — Финляндия 3:2 \(ОТ\)\n/);
  assert.deepEqual((await call("/games?league=wjc&date=2027-01-05", { user: SMM })).body.games, [], "a pair that is not known yet is not shown");
  raw.exec("DELETE FROM tournament_results");
}
// the brackets
{
  const A = ["SWE", "FIN", "USA", "SVK", "GER"], B = ["CZE", "CAN", "SUI", "LAT", "NOR"];
  const put = raw.prepare("INSERT INTO tournament_brackets(tournament,telegram_user_id,public_id,bracket_json,champion) VALUES('wjc2027',?,?,?,?)");
  const br = (id, c, s) => put.run(id, `p${id}`, JSON.stringify({ A, B, q: ["SWE", "CAN", "USA", "CZE"], s, c, t: "USA" }), c);
  br(9001, "SWE", ["SWE", "CAN"]); br(9101, "CAN", ["SWE", "CAN"]); br(9102, "CAN", ["CAN", "CZE"]);
  let d = (await call("/brackets", { user: SMM })).body;
  assert.deepEqual([d.locked, d.counts, d.stats.champion.map((x) => [x.code, x.pct]), d.stats.final[0].count, d.stats.semi.length], [false, { all: 3, fans: 2, hosts: 1 }, [["CAN", 67], ["SWE", 33]], 3, 4]);
  assert.deepEqual(d.rows.map((r) => Boolean(r.bracket)), [true, false, false], "before the first game the bracket of a fan is a secret");
  assert.equal(d.post, "МЧМ-2027: 3 сетки\nЧемпион: Канада 67%, Швеция 33%\nВ финале: Канада 100%, Швеция 67%, Чехия 33%\nВ полуфинале: Канада 100%, США 100%, Чехия 100%, Швеция 100%");
  NOW = Date.parse("2026-12-27T12:00:00Z");
  d = (await call(`/brackets?side=fans&q=${encodeURIComponent("FAN")}`, { user: SMM })).body;
  assert.deepEqual([d.stats.total, d.found, d.rows[0].name, d.rows[0].bracket.c], [2, 1, "@fan", "CAN"]);
  assert.equal((await call("/brackets?q=secret", { user: SMM })).body.found, 0, "a hidden name is not found");
  assert.equal((await call(`/brackets?q=${encodeURIComponent("кирилл")}`, { user: SMM })).body.found, 1);
}
// no phones, no hidden names and no Telegram ids in any answer
for (const path of ["/week", "/games?league=nhl&date=2026-12-26", "/game?league=nhl&id=101", "/game?league=wjc&id=2", "/brackets"]) {
  const text = JSON.stringify((await call(path, { user: SMM })).body);
  assert.ok(!/79000000001|secret_fan|\b9(001|002|101|102|103|500|600)\b/.test(text), path);
}
// the role is read on every request
assert.match((await say(ADMIN, "/smm_del @smm_nick")).text, /больше не видит/);
assert.equal((await call("/week", { user: SMM })).status, 403, "the access goes away at once");
assert.equal((await say(SMM, "/admin")).handled, false);
assert.match((await say(ADMIN, "/smm_add @smm_nick")).text, /теперь СММ/);
assert.equal((await call("/week", { user: SMM })).status, 200);

// ---- 3) the screen --------------------------------------------------------------------------------------------------------------------
{
  const page = await (await handleTeamCurrentRequest(new Request("https://x.test/app"), {}, "/app")).text();
  assert.match(page, /\/telegram-app\/v51-admin\.js\?build=/, "the app loads the script");
  const script = await (await handleTelegramCenterV51(new Request(`https://x.test${SCRIPT_PATH}`), {}, SCRIPT_PATH)).text();
  const week = await (await handleTelegramCenterV37(new Request(`https://x.test${WEEK_SCRIPT}`), {}, WEEK_SCRIPT)).text();
  const screen = async (who) => {
    const w = new JSDOM('<!doctype html><body><div id="v42Top"><button data-v42-spoilers></button></div></body>', { runScripts: "outside-only", url: "https://x.test/app" }).window;
    const calls = [], hold = { on: false, fail: false, list: [] };
    w.HOHAuth = { signedIn: () => Boolean(who), needLogin: (t) => `<p>${t}</p><button data-hoh-login>Войти</button>` };
    w.HOHV15 = { state: {}, currentTab: () => "follows", api: async (url, o = {}) => {
      if (!url.startsWith(API)) return { ok: true, question: null };
      calls.push([url.slice(API.length), o.method || "GET", o.body ? JSON.parse(o.body) : null]);
      if (hold.on) await new Promise((go) => hold.list.push(go));
      if (hold.fail) throw new Error("offline");
      const r = await call(url.slice(API.length), { method: o.method, user: who, body: o.body });
      if (r.status >= 400) throw new Error(r.body.error);
      return r.body;
    } };
    w.eval(week);
    w.eval(script);
    await tick(120);
    const $ = (s) => w.document.querySelector(s);
    return { w, $, calls, hold, text: () => $("#v51Page").textContent.replace(/\s+/g, " "), press: async (s) => { assert.ok($(s), s); $(s).click(); await tick(20); }, type: (s, v) => { $(s).value = v; $(s).dispatchEvent(new w.Event("input", { bubbles: true })); } };
  };
  for (const who of [null, FAN, HOST]) {
    const s = await screen(who);
    assert.equal(s.$("[data-v51-door]"), null, "no door for a guest or a fan");
    assert.equal(s.calls.length, who ? 1 : 0, "a guest does not even ask");
    s.w.HOHV51.open();
    await tick(20);
    assert.match(s.text(), who ? /только для команды Home of Hockey/ : /Войдите через Telegram/);
    assert.ok(s.calls.every((c) => c[0] === "/me"));
    s.w.close();
  }
  const { w, $, calls, hold, text, press, type } = await screen(SMM);
  await press("[data-v51-door]");
  assert.match(text(), /Прошлые/);
  await press("[data-v51-new]");
  type("[data-v51-text]", "Кто <b>забьёт</b> первым?");
  type('[data-v51-opt="0"]', "Овечкин");
  await press("[data-v51-check]");
  assert.match(text(), /Нужно от двух до восьми ответов/);
  assert.equal($("[data-v51-text]").value, "Кто <b>забьёт</b> первым?", "what was typed stays");
  type('[data-v51-opt="1"]', "Капризов");
  // the two kinds of answers keep their own lists
  await press('[data-v51-kind="team"]');
  assert.equal($("[data-v51-opt]"), null);
  await press('[data-v51-kind="options"]');
  assert.equal($('[data-v51-opt="1"]').value, "Капризов");
  // typed while the check is on its way: no jump to a preview of the older words
  hold.on = true;
  await press("[data-v51-check]");
  type("[data-v51-text]", "Кто <b>забьёт</b> первым? Да");
  hold.on = false; hold.list.splice(0).forEach((go) => go());
  await tick(20);
  assert.equal($(".v51Pre"), null);
  type("[data-v51-text]", "Кто <b>забьёт</b> первым?");
  await press("[data-v51-check]");
  assert.ok($(".v51Pre .v37Week"), "the preview is the very card of the fans");
  assert.equal($(".v51Pre b b"), null, "a question is never markup");
  assert.equal($("#v51Page [data-v37-answer]"), null, "a tap on the preview is not an answer");
  assert.ok(!/Комментарии/.test(text()));
  assert.equal(raw.prepare("SELECT COUNT(*) n FROM week_questions WHERE status='open'").get().n, 0);
  await press("[data-v51-publish]");
  assert.match(text(), /Идут ответы/);
  assert.equal(raw.prepare("SELECT text t FROM week_questions WHERE status='open'").get().t, "Кто <b>забьёт</b> первым?");
  // a load that started before the question was closed comes back later than the answer about closing
  const late = await (async () => { const r = (await call("/week", { user: SMM })).body; const was = w.HOHV15.api; let go; w.HOHV15.api = () => new Promise((ok) => { go = () => ok(r); }); await press('[data-v51-tab="week"]'); w.HOHV15.api = was; return go; })();
  await press("[data-v51-close]");
  assert.match(text(), /Точно закрыть\?/);
  assert.equal(calls.filter((c) => c[0] === "/week/close").length, 0, "one tap does not close it");
  await press("[data-v51-close]");
  assert.match(text(), /Ответы закрыты/);
  late();
  await tick(20);
  assert.match(text(), /Ответы закрыты/, "an older load does not bring the open question back");
  await press("[data-v51-settle]");
  assert.equal($("[data-v51-finish]").disabled, true);
  await press('[data-v51-answer="o2"]');
  await press("[data-v51-finish]");
  assert.match(text(), /Верный ответКапризов/);
  await press("[data-v51-back]");
  await press('[data-v51-tab="games"]');
  w.HOHV51.state.date = "2026-12-26";
  await press('[data-v51-league="nhl"]');
  assert.match(text(), /Виннипег40%2Миннесота60%4/);
  let copied = "";
  w.navigator.clipboard = { writeText: async (t) => { copied = t; } };
  await press('[data-v51-game="101"]');
  await press('[data-v51-copy="game"]');
  assert.match(copied, /^Виннипег — Миннесота 2:4\n/);
  assert.match(text(), /Скопировано/);
  await press("[data-v51-back]");
  await press('[data-v51-league="wjc"]');
  assert.match(text(), /Швеция67%/);
  await press('[data-v51-tab="brackets"]');
  assert.match(text(), /ЧемпионКанада67%/);
  hold.fail = true;
  await press('[data-v51-side="hosts"]');
  assert.match(text(), /Не загрузилось/);
  assert.ok(!/Канада/.test(text()), "no old numbers under a new filter");
  hold.fail = false;
  await press("[data-v51-retry]");
  assert.match(text(), /ЧемпионШвеция100%/);
  await press('[data-v51-side="all"]');
  type("[data-v51-find]", "кирилл");
  await tick(360);
  assert.equal(w.document.querySelectorAll("[data-v51-bracket]").length, 1);
  assert.equal($("[data-v51-find]").value, "кирилл");
  await press('[data-v51-bracket="0"]');
  assert.match(text(), /Кирилл ТестовЧемпионШвеция/);
  await press("[data-v51-back]");
  await press("[data-v51-back]");
  assert.equal($("#v51Page"), null);
  w.close();
}
console.log("admin v51: ok");
