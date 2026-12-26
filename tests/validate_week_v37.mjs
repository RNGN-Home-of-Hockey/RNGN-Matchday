// v37: «Вопрос недели» (the owner, 2026-10-19: «куда обменяют Ларкина… напишите по одной команде… комментаторы подсвечивались бы
// отдельно… сделаем графику с прогнозов»), the admins invited by @nick, the commentators of HOH in the cards of the games and in «Мои».
// The API and the bot run on SQLite with the tables of the real migrations; the screen in jsdom.
import assert from "node:assert/strict";
import fs from "node:fs";
import { createHmac } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { JSDOM } from "jsdom";
import { SCRIPT_PATH, WEEK_XP, optionsOf, matchAnswer, parseWeek, weekPayload, handleTelegramCenterV37 } from "../cloudflare-worker/src/telegram-center-v37-week.js";
import { handleAdminMessage } from "../cloudflare-worker/src/telegram-center-admin-bot.js";
import { handleTelegramCenterV29 } from "../cloudflare-worker/src/telegram-center-v29-predictions.js";
import { weekXpOf } from "../cloudflare-worker/src/telegram-center-v29-predictions-data.js";
import { handleTelegramCenterV35 } from "../cloudflare-worker/src/telegram-center-v35-hosts.js";
import { handleTeamCurrentRequest } from "../cloudflare-worker/src/team-current-routes.js";
import { handleTelegramCenterV47, SCRIPT_PATH as V47_PATH } from "../cloudflare-worker/src/telegram-center-v47-voters.js";
import { handleTelegramCenterV48, SCRIPT_PATH as V48_PATH } from "../cloudflare-worker/src/telegram-center-v48-motion.js";

const tick = (ms = 0) => new Promise((r) => setTimeout(r, ms));
const text = (el) => String(el?.textContent || "").replace(/\s+/g, " ").trim();
const plain = (v) => JSON.parse(JSON.stringify(v));
const windows = []; // closed at the end: their timers would keep the test running

// ---- 1) the rules ---------------------------------------------------------------------------------------------------------------
assert.deepEqual(parseWeek("Куда обменяют Ларкина? | команда | Останется"), { text: "Куда обменяют Ларкина?", kind: "team", options: ["Останется"] });
assert.deepEqual(parseWeek("  Кто   возьмёт Кубок?  | Команды"), { text: "Кто возьмёт Кубок?", kind: "team", options: [] });
assert.deepEqual(parseWeek("Овечкин сыграет 1000-й матч? | Да; Нет; Не знаю"), { text: "Овечкин сыграет 1000-й матч?", kind: "options", options: ["Да", "Нет", "Не знаю"] });
assert.equal(parseWeek("Вопрос без вариантов?"), null, "the kind of the answer is required");
assert.equal(parseWeek("Да? | Да"), null, "too short, and one variant is not a question");
assert.equal(parseWeek("Сыграет ли он? | Да; да"), null, "the same variant twice");
assert.equal(parseWeek(`Вопрос недели? | ${Array.from({ length: 9 }, (_, i) => `в${i}`).join(";")}`), null, "up to 8 variants");
assert.equal(parseWeek(`${"x".repeat(201)} | Да; Нет`), null, "up to 200 letters");
const TQ = { kind: "team", options_json: JSON.stringify(["Останется"]) };
const opts = optionsOf(TQ);
assert.equal(opts.length, 33, "32 teams and «Останется»");
assert.deepEqual(plain(opts.slice(0, 2)), [{ key: "NYI", label: "Айлендерс", logo: "https://assets.nhle.com/logos/nhl/svg/NYI_light.svg" }, { key: "ANA", label: "Анахайм", logo: "https://assets.nhle.com/logos/nhl/svg/ANA_light.svg" }], "the teams by their short Russian names");
assert.deepEqual(plain(opts.at(-1)), { key: "x1", label: "Останется" });
assert.equal(matchAnswer(TQ, "Миннесота"), "MIN");
assert.equal(matchAnswer(TQ, "sjs"), "SJS");
assert.equal(matchAnswer(TQ, "сан хосе"), "SJS");
assert.equal(matchAnswer(TQ, "Миннесота Уайлд"), "MIN", "the full name of the club");
assert.equal(matchAnswer(TQ, "останется"), "x1");
assert.equal(matchAnswer(TQ, "Нью"), "NJD", "the only club that starts so");
assert.equal(matchAnswer(TQ, "Ва"), null, "Ванкувер or Вашингтон — not sure: nothing");
assert.equal(matchAnswer(TQ, "Мухосранск"), null);
const OQ = { kind: "options", options_json: JSON.stringify(["Да", "Нет"]) };
assert.deepEqual(plain(optionsOf(OQ)), [{ key: "o1", label: "Да" }, { key: "o2", label: "Нет" }]);
assert.equal(matchAnswer(OQ, "нет"), "o2");
{
  const q = { question_id: 7, text: "Куда?", kind: "team", options_json: "[]", status: "open", created_at: "2026-10-19 10:00:00" };
  const counts = [{ answer: "MIN", n: 3 }, { answer: "SJS", n: 1 }];
  const people = [{ pid: "a1", name: "Андрей Протасов", answer: "SJS" }, { pid: "b2", name: "Михаил Камнев", answer: "MIN" }];
  const guest = weekPayload(q, counts, people, null, false).question;
  assert.deepEqual([guest.total, guest.results, guest.commentators, guest.commentators_total], [4, null, null, 2], "before one's own answer: how many, not who");
  const me = weekPayload(q, counts, people, "MIN", true);
  assert.equal(me.admin, true);
  assert.equal(me.question.right, null, "no right or wrong before the answer is known");
  assert.deepEqual(plain(me.question.results.map((r) => [r.key, r.count, r.pct, r.commentators.map((c) => c.name)])), [["MIN", 3, 75, ["Михаил Камнев"]], ["SJS", 1, 25, ["Андрей Протасов"]]]);
  assert.deepEqual(plain(me.question.commentators), [{ id: "a1", name: "Андрей Протасов", verified: false, answer: "SJS", label: "Сан-Хосе" }, { id: "b2", name: "Михаил Камнев", verified: false, answer: "MIN", label: "Миннесота" }]);
  assert.ok(weekPayload({ ...q, status: "closed" }, counts, people, null, false).question.results, "a closed question shows the split to everybody");
  const settled = weekPayload({ ...q, status: "settled", answer: "MIN" }, counts, people, "MIN", false).question;
  assert.deepEqual([settled.answer, settled.answer_label, settled.right, settled.xp], ["MIN", "Миннесота", true, WEEK_XP]);
  const wrong = weekPayload({ ...q, status: "settled", answer: "MIN" }, counts, people, "SJS", false).question;
  assert.deepEqual([wrong.right, wrong.xp], [false, null]);
  assert.equal(weekPayload(null, [], [], null, true).question, null);
}

// ---- 2) the API and the bot on SQLite ---------------------------------------------------------------------------------------------
const MIG = new URL("../migrations/", import.meta.url);
const migration = (file) => fs.readFileSync(new URL(file, MIG), "utf8");
const createOf = (file, table) => migration(file).match(new RegExp(`CREATE TABLE IF NOT EXISTS ${table} \\(([\\s\\S]*?)\\n\\);`))[0];
const raw = new DatabaseSync(":memory:");
for (const t of ["teams", "games", "telegram_users", "winline_events", "winline_markets"]) raw.exec(createOf("0001_hoh_data_core.sql", t));
raw.exec(createOf("0010_data_core_meta.sql", "data_core_meta"));
raw.exec(createOf("0018_winline_market_snapshots.sql", "winline_market_snapshots"));
for (const f of ["0048_fan_predictions.sql", "0050_fan_prediction_scores.sql", "0052_fan_streaks_privacy.sql", "0049_player_names_admin.sql", "0055_hosts_questions.sql", "0059_week_questions.sql", "0065_host_profiles.sql", "0070_host_talks.sql"]) raw.exec(migration(f));
const stmt = (sql, args = []) => ({
  bind: (...a) => stmt(sql, a),
  all: async () => ({ results: raw.prepare(sql).all(...args).map((x) => ({ ...x })) }),
  first: async () => { const x = raw.prepare(sql).get(...args); return x ? { ...x } : null; },
  run: async () => { const r = raw.prepare(sql).run(...args); return { meta: { changes: Number(r.changes) } }; },
});
const TOKEN = "123456:TEST";
const env = { DB: { prepare: (sql) => stmt(sql), batch: async (l) => { for (const s of l) await s.run(); return []; } }, TELEGRAM_CENTER_BOT_TOKEN: TOKEN };
const NOW = Date.now();
const initDataFor = (user) => {
  const params = new URLSearchParams({ auth_date: String(Math.floor(NOW / 1000)), query_id: "AAE", user: JSON.stringify(user) });
  const check = [...params.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => `${k}=${v}`).join("\n");
  const secret = createHmac("sha256", "WebAppData").update(TOKEN).digest();
  params.set("hash", createHmac("sha256", secret).update(check).digest("hex"));
  return params.toString();
};
const call = async (handler, path, { method = "GET", user = null, body } = {}) => {
  const headers = {};
  if (user) headers["X-Telegram-Init-Data"] = initDataFor(user);
  if (body !== undefined) headers["Content-Type"] = "application/json";
  const res = await handler(new Request(`https://x.test${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }), env, path.split("?")[0]);
  return { status: res.status, body: await res.json() };
};
const week = (opt) => call(handleTelegramCenterV37, "/api/telegram-center-v37/week", opt);
const ADMIN = 9500, FAN = { id: 9101, first_name: "Фан", username: "fan_one" }, FAN2 = { id: 9102, first_name: "Два" };
for (const [id, nick] of [[ADMIN, "boss"], [9101, "fan_one"], [9102, null]]) raw.prepare("INSERT INTO telegram_users(telegram_user_id,first_name,username) VALUES(?,?,?)").run(id, "U", nick);
raw.prepare("INSERT INTO app_admins(telegram_user_id,note) VALUES(?,?)").run(ADMIN, "owner");
// the commentators of the chat: in app_hosts without having opened the bot (taken from the chat by their Telegram ids)
for (const [id, name] of [[7001, "Андрей Протасов"], [7002, "Михаил Камнев"], [7003, "Илья Бобров"], [7004, "Андрей Юртаев"]]) raw.prepare("INSERT INTO app_hosts(telegram_user_id,display_name,added_by) VALUES(?,?,?)").run(id, name, ADMIN);
const sent = [];
const bot = (from, msg, username) => handleAdminMessage(env, { from: { id: from, username }, chat: { id: from, type: "private" }, text: msg }, async (m) => { sent.push(m.text); });
{
  assert.deepEqual((await week()).body, { ok: true, question: null, admin: false }, "no question yet");
  // the admin asks
  assert.deepEqual(await bot(ADMIN, "/week Куда?"), { handled: true });
  assert.match(sent.pop(), /Напишите так:\n«Вопрос недели» в приложении:/, "the format when the question is wrong");
  await bot(ADMIN, "/week Старый вопрос недели? | Да; Нет");
  await bot(ADMIN, "/week Куда обменяют Ларкина? | команда | Останется");
  assert.match(sent.pop(), /^Вопрос недели #2 в приложении ✅\n«Куда обменяют Ларкина\?»\nОтвет: любая команда НХЛ или: Останется/);
  assert.equal(raw.prepare("SELECT status FROM week_questions WHERE question_id=1").get().status, "closed", "a new question closes the old one");
  // the commentators' answers typed in from the chat
  await bot(ADMIN, "/week_answer Протасов = Сан-Хосе");
  assert.equal(sent.pop(), "🎙 Андрей Протасов — Сан-Хосе ✅");
  await bot(ADMIN, "/week_answer Камнев = MIN");
  assert.equal(sent.pop(), "🎙 Михаил Камнев — Миннесота ✅");
  await bot(ADMIN, "/week_answer Андрей = Вегас");
  assert.match(sent.pop(), /Под «Андрей» подходят: (Андрей Протасов, Андрей Юртаев|Андрей Юртаев, Андрей Протасов)/, "two Андрей: ask to be precise");
  await bot(ADMIN, "/week_answer Петров = Вегас");
  assert.match(sent.pop(), /Комментатора «Петров» нет в списке/);
  await bot(ADMIN, "/week_answer Бобров = Мухосранск");
  assert.match(sent.pop(), /Не понял ответ «Мухосранск»/);
  // a guest: the question, the variants, how many commentators answered — not who
  const g = (await week()).body.question;
  assert.deepEqual([g.id, g.text, g.status, g.total, g.options.length, g.results, g.commentators, g.commentators_total], [2, "Куда обменяют Ларкина?", "open", 2, 33, null, null, 2]);
  // a fan answers
  assert.equal((await week({ method: "POST", body: { question_id: 2, answer: "MIN" } })).status, 401, "a guest cannot answer");
  assert.equal((await week({ method: "POST", user: FAN, body: { question_id: 2, answer: "XXX" } })).status, 400);
  assert.equal((await week({ method: "POST", user: FAN, body: { question_id: 1, answer: "o1" } })).status, 409, "the old question is closed");
  const a1 = await week({ method: "POST", user: FAN, body: { question_id: 2, answer: "MIN" } });
  assert.equal(a1.status, 200);
  assert.deepEqual(plain(a1.body.question.results.map((r) => [r.key, r.count, r.pct, r.commentators.map((c) => c.name)])), [["MIN", 2, 67, ["Михаил Камнев"]], ["SJS", 1, 33, ["Андрей Протасов"]]]);
  assert.equal(a1.body.question.my, "MIN");
  await week({ method: "POST", user: FAN2, body: { question_id: 2, answer: "x1" } });
  await week({ method: "POST", user: FAN, body: { question_id: 2, answer: "SJS" } });
  assert.equal(raw.prepare("SELECT COUNT(*) n FROM week_answers WHERE question_id=2").get().n, 4, "one answer per person, the last one counts");
  assert.equal((await week({ user: FAN })).body.question.my, "SJS");
  assert.equal((await week({ user: { id: ADMIN, first_name: "B" } })).body.admin, true, "the admin sees «Картинка для соцсетей»");
  // the stats in the bot
  await bot(ADMIN, "/week_stats");
  assert.match(sent.pop(), /«Куда обменяют Ларкина\?» \(идут ответы\)\nОтветов: 4\nСан-Хосе — 2 \(50%\) · 🎙 Андрей Протасов\nМиннесота — 1 \(25%\) · 🎙 Михаил Камнев\nОстанется — 1 \(25%\)/);
  // closed, then the answer is known
  await bot(ADMIN, "/week_close");
  assert.match(sent.pop(), /Ответы на «Куда обменяют Ларкина\?» закрыты/);
  assert.equal((await week({ method: "POST", user: FAN, body: { question_id: 2, answer: "MIN" } })).status, 409);
  assert.ok((await week()).body.question.results, "closed: the split for everybody");
  await bot(ADMIN, "/week_result Сан-Хосе");
  assert.equal(sent.pop(), `Ответ: Сан-Хосе ✅ Угадали 2 из 4, им +${WEEK_XP} XP.`);
  const s = (await week({ user: FAN })).body.question;
  assert.deepEqual([s.status, s.answer_label, s.right, s.xp], ["settled", "Сан-Хосе", true, WEEK_XP]);
  assert.equal((await week({ user: FAN2 })).body.question.right, false);
  assert.deepEqual([await weekXpOf(env.DB, 9101), await weekXpOf(env.DB, 7001), await weekXpOf(env.DB, 9102)], [WEEK_XP, WEEK_XP, 0], "the XP for the level");
  // hidden
  await bot(ADMIN, "/week_hide");
  assert.equal((await week()).body.question, null);
  // a non-admin: the commands are not his
  assert.deepEqual(await bot(9101, "/week Мой вопрос? | Да; Нет", "fan_one"), { handled: false });
}

// ---- 3) the admins invited by @nick (Ваня has not opened the bot yet) -------------------------------------------------------------
{
  await bot(ADMIN, "/admin_add @Bublik_Test");
  assert.equal(sent.pop(), "@Bublik_Test ещё не открывал бота. Как только он напишет этому боту /admin, он станет админом ✅");
  assert.equal(raw.prepare("SELECT username FROM app_admin_invites").get().username, "bublik_test");
  await bot(ADMIN, "/admins");
  assert.match(sent.pop(), /Ждём, когда откроют бота: @bublik_test/);
  assert.deepEqual(await bot(9900, "/admin", "someone_else"), { handled: false }, "another account gets nothing");
  assert.deepEqual(await bot(9901, "привет", "Bublik_Test"), { handled: false }, "not an admin command: nothing happens");
  assert.deepEqual(await bot(9901, "/admin", "Bublik_Test"), { handled: true }, "the first admin command makes him an admin");
  assert.match(sent.pop(), /🛠 Команды админа/);
  assert.equal(raw.prepare("SELECT COUNT(*) n FROM app_admins WHERE telegram_user_id=9901").get().n, 1);
  assert.equal(raw.prepare("SELECT COUNT(*) n FROM app_admin_invites").get().n, 0, "the invite is used up");
  assert.deepEqual(await bot(9901, "/week_stats", "Bublik_Test"), { handled: true }, "and the question of the week is his now");
  sent.length = 0;
}

// ---- 4) the commentators in the cards of the games and in «Мои» --------------------------------------------------------------------
{
  for (const tri of ["UTA", "EDM", "NYR", "TBL"]) raw.prepare("INSERT INTO teams(tri_code,name_en) VALUES(?,?)").run(tri, tri);
  const start = new Date(NOW + 5 * 3600000).toISOString();
  raw.prepare("INSERT INTO games(game_pk,season_id,game_type,scheduled_start_utc,game_state,home_tri,away_tri,home_score,away_score) VALUES(?,?,?,?,?,?,?,?,?)").run(300, "20262027", 2, start, "FUT", "EDM", "UTA", 0, 0);
  // the commentators who vote in the app have opened it: they are fans too
  for (const id of [7001, 7002, 7003]) raw.prepare("INSERT INTO telegram_users(telegram_user_id,first_name) VALUES(?,?)").run(id, "C");
  const pick = raw.prepare("INSERT INTO fan_predictions(telegram_user_id,game_pk,pick,pick_tri,game_date,season_id) VALUES(?,?,?,?,?,?)");
  pick.run(7001, 300, "away", "UTA", start.slice(0, 10), "20262027");
  pick.run(7002, 300, "home", "EDM", start.slice(0, 10), "20262027");
  pick.run(7003, 300, "home", "EDM", start.slice(0, 10), "20262027");
  const v29 = (opt) => call(handleTelegramCenterV29, "/api/telegram-center-v29/games?ids=300", opt);
  assert.deepEqual(plain((await v29()).body.games[0].hosts), { total: 3, list: null }, "before one's own pick: only how many commentators voted");
  pick.run(9101, 300, "home", "EDM", start.slice(0, 10), "20262027");
  const v29hosts = (await v29({ user: FAN })).body.games[0].hosts;
  const pid = (id) => raw.prepare("SELECT public_id p FROM host_settings WHERE telegram_user_id=?").get(id).p;
  assert.match(pid(7001), /^[0-9a-f]{16}$/);
  assert.deepEqual(plain(v29hosts), { total: 3, list: [{ id: pid(7001), name: "Андрей Протасов", pick: "away", verified: false }, { id: pid(7003), name: "Илья Бобров", pick: "home", verified: false }, { id: pid(7002), name: "Михаил Камнев", pick: "home", verified: false }] }, "after it: who is for whom");
  raw.prepare("UPDATE app_hosts SET active=0 WHERE telegram_user_id=7003").run();
  assert.equal((await v29({ user: FAN })).body.games[0].hosts.total, 2, "a commentator who was removed is not shown");
  raw.prepare("UPDATE app_hosts SET active=1 WHERE telegram_user_id=7003").run();
  // «Мои»: only the commentators who made picks are listed (the whole chat is in app_hosts)
  const hosts = await call(handleTelegramCenterV35, "/api/telegram-center-v35/hosts");
  assert.deepEqual(hosts.body.hosts.map((h) => h.name).sort(), ["Андрей Протасов", "Илья Бобров", "Михаил Камнев"], "Юртаев has no picks: not listed");
}

// ---- 5) the routes -------------------------------------------------------------------------------------------------------------
{
  const shell = await (await handleTeamCurrentRequest(new Request("https://x.test/telegram-app-v24"), {}, "/telegram-app-v24")).text();
  assert.ok(shell.includes("/telegram-app/v37-week.js?build=37.5"), "the script is in the app");
  assert.ok(shell.indexOf("/telegram-app/v37-week.js") > shell.indexOf("/telegram-app/v35-hosts.js"), "after the commentators");
  const script = await (await handleTeamCurrentRequest(new Request(`https://x.test${SCRIPT_PATH}`), {}, SCRIPT_PATH)).text();
  assert.match(script, /^\(function\(\)\{const __name=/, "wrapped like the other layers");
  assert.equal((await handleTeamCurrentRequest(new Request("https://x.test/api/telegram-center-v37/week"), {}, "/api/telegram-center-v37/week")).status, 503, "the API through the main router (no database here)");
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url) => new Response(`<svg data-url="${url}"></svg>`, { status: 200 });
  const logo = await handleTelegramCenterV37(new Request("https://x.test/api/telegram-center-v37/logo/MIN.svg"), {}, "/api/telegram-center-v37/logo/MIN.svg");
  assert.equal(logo.headers.get("content-type"), "image/svg+xml");
  assert.match(await logo.text(), /MIN_light\.svg/, "the official logo from our address");
  assert.equal((await handleTelegramCenterV37(new Request("https://x.test/api/telegram-center-v37/logo/XYZ.svg"), {}, "/api/telegram-center-v37/logo/XYZ.svg")).status, 404);
  globalThis.fetch = realFetch;
}

// ---- 5b) v47: the circles of who answered, the comments, /week_del, the first question of the migration ----------------------
{
  raw.exec(createOf("0028_user_profiles_and_exact_player_news.sql", "app_user_profiles"));
  raw.exec(migration("0067_telegram_photos.sql"));
  raw.exec(migration("0071_user_public_ids.sql"));
  raw.exec(createOf("0066_week_comments.sql", "week_comments"));
  const OVI_TEXT = "Забьёт ли Овечкин 10 голов до конца сезона?";
  await bot(ADMIN, `/week ${OVI_TEXT} | Да; Нет`);
  sent.pop();
  // 9101 has a photo in the profile; 9102 none; 7001 is a commentator with a Telegram photo; 9103 hid the name
  raw.prepare("INSERT INTO app_user_profiles(telegram_user_id,display_username,avatar_mime,avatar_base64) VALUES(?,?,?,?)").run(9101, "fan_one", "image/webp", "AAAA");
  raw.prepare("INSERT OR IGNORE INTO telegram_users(telegram_user_id,first_name,last_name) VALUES(?,?,?)").run(7001, "Андрей", "Протасов");
  raw.prepare("INSERT INTO app_user_tg_photos(telegram_user_id,version,photo_mime,photo_base64,checked_at) VALUES(?,?,?,?,?)").run(7001, "tg:abc", "image/jpeg", "AAAA", "2026-12-22T10:00:00Z");
  raw.prepare("INSERT OR IGNORE INTO telegram_users(telegram_user_id,first_name,last_name) VALUES(?,?,?)").run(9103, "Скрытый", "Фан");
  raw.prepare("INSERT INTO fan_profiles(telegram_user_id,public_board) VALUES(?,0)").run(9103);
  const H1 = { id: 7001, first_name: "Андрей", last_name: "Протасов" }, HID = { id: 9103, first_name: "Скрытый" };
  for (const u of [FAN, H1, HID]) assert.equal((await week({ method: "POST", user: u, body: { question_id: (await week()).body.question.id, answer: "o1" } })).status, 200);
  const mine = (await week({ method: "POST", user: FAN2, body: { question_id: (await week()).body.question.id, answer: "o2" } })).body.question;
  const yes = mine.results.find((r) => r.key === "o1"), no = mine.results.find((r) => r.key === "o2");
  assert.equal(yes.voters.n, 3);
  assert.deepEqual(plain(yes.voters.circles.map((c) => [Boolean(c.photo_url), c.initials, c.host, c.me])), [[true, null, true, false], [true, null, false, false]], "the commentator first; the hidden fan counted, never drawn");
  assert.match(yes.voters.circles[0].photo_url, /^\/api\/telegram-center-photos\/[0-9a-f]{16}\/[0-9a-f]{24}\.jpg$/, "the Telegram photo by a signed link");
  assert.match(yes.voters.circles[1].photo_url, /^\/api\/telegram-center-photos\/[0-9a-f]{16}\/[0-9a-f]{24}\.jpg$/, "the photo of the profile");
  assert.equal(yes.voters.rest, 1);
  assert.deepEqual(plain(no.voters.circles), [{ photo_url: null, initials: "Д", host: false, me: true }], "few voters: the initials too");
  assert.equal((await week()).body.question.results, null, "a guest before the answer: no split, no circles");
  // the comments
  const qid = mine.id;
  const cm = (opt) => call(handleTelegramCenterV37, opt?.method === "POST" ? "/api/telegram-center-v37/comments" : `/api/telegram-center-v37/comments?q=${qid}`, opt);
  assert.equal((await cm({ method: "POST", body: { question_id: qid, body: "привет" } })).status, 401, "a guest cannot write");
  assert.equal((await cm({ method: "POST", user: FAN, body: { question_id: qid, body: " " } })).status, 400, "an empty one");
  assert.equal((await cm({ method: "POST", user: FAN, body: { question_id: qid, body: "x".repeat(301) } })).status, 400, "up to 300 letters");
  const c1 = await cm({ method: "POST", user: FAN, body: { question_id: qid, body: "Забьёт <b>точно</b>" } });
  assert.equal(c1.status, 200);
  assert.equal((await cm({ method: "POST", user: FAN, body: { question_id: qid, body: "ещё" } })).status, 429, "one comment in 15 seconds");
  await cm({ method: "POST", user: H1, body: { question_id: qid, body: "Не забьёт" } });
  await cm({ method: "POST", user: HID, body: { question_id: qid, body: "тайно" } });
  const list = (await cm()).body.comments;
  assert.deepEqual(plain(list.map((c) => [c.author, c.host, Boolean(c.photo_url), c.body, c.id])), [["@fan_one", false, true, "Забьёт <b>точно</b>", null], ["Андрей Протасов", true, true, "Не забьёт", null], ["Болельщик скрыл имя", false, false, "тайно", null]], "the names, the commentator marked, the hidden fan without name or photo, no numbers for a fan");
  const adminList = (await cm({ user: { id: ADMIN, first_name: "B" } })).body.comments;
  assert.ok(adminList.every((c) => Number.isInteger(c.id)), "the admin sees the numbers");
  await bot(ADMIN, `/week_del ${adminList[2].id}`);
  assert.match(sent.pop(), /^Комментарий №\d+ скрыт: «тайно»/);
  assert.deepEqual((await cm()).body.comments.map((c) => c.body), ["Забьёт <b>точно</b>", "Не забьёт"]);
  await bot(ADMIN, "/week_del 99999");
  assert.match(sent.pop(), /нет или он уже скрыт/);
  // the migration asks the first question on a database without an open one, and only once
  const fresh = new DatabaseSync(":memory:");
  fresh.exec(migration("0059_week_questions.sql"));
  fresh.exec(migration("0066_week_comments.sql"));
  fresh.exec(migration("0066_week_comments.sql"));
  assert.deepEqual(fresh.prepare("SELECT text,kind,options_json,status FROM week_questions").all().map((x) => ({ ...x })), [{ text: OVI_TEXT, kind: "options", options_json: '["Да","Нет"]', status: "open" }]);
  fresh.close();
}

// ---- 6) the screen ---------------------------------------------------------------------------------------------------------------
const SCRIPT = await (await handleTelegramCenterV37(new Request(`https://x.test${SCRIPT_PATH}`), {}, SCRIPT_PATH)).text();
const V47 = await (await handleTelegramCenterV47(new Request(`https://x.test${V47_PATH}`), {}, V47_PATH)).text();
const V48 = await handleTelegramCenterV48(new Request(`https://x.test${V48_PATH}`), V48_PATH).text();
const CIRCLES = { n: 5, rest: 3, circles: [{ photo_url: "/api/telegram-center-photos/00000000000000a1/aaaaaaaaaaaaaaaaaaaaaaaa.jpg", initials: null, host: true, me: false }, { photo_url: null, initials: "ИП", host: false, me: true }] };
function makeApp({ tab = "follows", signedIn = true, admin = false, question, html, comments = [] } = {}) {
  const dom = new JSDOM(`<!doctype html><html class="v15Light"><body><main id="view">${html ?? '<section id="v29Me"></section><section id="v35Hosts"></section>'}</main></body></html>`, { url: "https://x.test/telegram-app", runScripts: "outside-only", pretendToBeVisual: true });
  const { window } = dom;
  windows.push(window);
  window.HTMLCanvasElement.prototype.getContext = () => null; // no canvas in jsdom (quietly)
  const box = { calls: [], q: question ? JSON.parse(JSON.stringify(question)) : null, comments: JSON.parse(JSON.stringify(comments)) };
  if (signedIn) window.Telegram = { WebApp: { initData: "query_id=AAE&hash=x" } };
  window.HOHAuth = { signedIn: () => signedIn, needLogin: (t) => `<div class="hohNeedLogin"><p>${t}</p><button>Войти через Telegram</button></div>` };
  window.HOHV15 = {
    state: { profile: false },
    currentTab: () => tab,
    api: async (url, opt = {}) => {
      box.calls.push({ url, method: opt.method || "GET", body: opt.body ? JSON.parse(opt.body) : null });
      if (url.includes("/comments")) {
        if (opt.method === "POST") box.comments.push({ author: "@me", host: false, photo_url: null, body: JSON.parse(opt.body).body, created_at: new Date().toISOString() });
        return { ok: true, comments: box.comments };
      }
      if (opt.method === "POST") {
        const b = JSON.parse(opt.body);
        box.q.my = b.answer;
        box.q.total += 1;
        box.q.results = box.q.kind === "options"
          ? [{ key: "o1", label: "Да", logo: null, count: 3, pct: 60, commentators: [], voters: CIRCLES }, { key: "o2", label: "Нет", logo: null, count: 2, pct: 40, commentators: [], voters: null }]
          : [{ key: b.answer, label: "Миннесота", logo: "https://l.test/MIN.svg", count: 2, pct: 67, commentators: [], voters: CIRCLES }, { key: "SJS", label: "Сан-Хосе", logo: "https://l.test/SJS.svg", count: 1, pct: 33, commentators: [{ id: 7001, name: "Андрей Протасов" }], voters: null }];
      }
      return { ok: true, admin, question: box.q };
    },
  };
  window.eval(V47);
  window.eval(V48);
  window.eval(SCRIPT);
  return { window, document: window.document, box, V: window.HOHV37 };
}
const OPEN = { id: 2, text: "Куда обменяют Ларкина?", kind: "team", status: "open", total: 4, answer: null, answer_label: null, options: plain(optionsOf(TQ)), commentators_total: 2, commentators: null, results: null, my: null, right: null, xp: null };
const OVI = { id: 5, text: "Забьёт ли Овечкин 10 голов до конца сезона?", kind: "options", status: "open", total: 0, answer: null, answer_label: null, options: [{ key: "o1", label: "Да" }, { key: "o2", label: "Нет" }], commentators_total: 1, commentators: null, results: null, my: null, right: null, xp: null };
{
  // «Трибуна»: the first thing on it; not on the home screen any more (the owner, 2026-12-22)
  const home = makeApp({ tab: "games", question: OPEN, html: '<section class="v27Home"><div class="v27Sec" data-sec="hero"></div></section>' });
  await tick(60);
  assert.equal(home.document.getElementById("v37Week"), null, "not on the home screen");
  const { document, box } = makeApp({ question: OPEN });
  await tick(60);
  const card = document.getElementById("v37Week");
  assert.ok(card, "the card of the question");
  assert.equal(document.getElementById("view").firstElementChild, card, "at the very top of «Трибуна»");
  assert.equal(text(card.querySelector(".v37Tag")), "🗳 ВОПРОС НЕДЕЛИ");
  assert.equal(card.querySelector(".v37Count"), null, "no count of the answers");
  assert.ok(!/Ответили комментаторы|Проголосовали/.test(text(card)), "no counts of the commentators");
  assert.equal(text(card.querySelector(".v37Q")), "Куда обменяют Ларкина?");
  card.querySelector("[data-v37-open]").click();
  await tick(20);
  assert.equal(document.querySelectorAll("#v37Week .v37Grid .v37Team").length, 32);
  assert.equal(text(document.querySelector('#v37Week .v37Var[data-v37-answer="x1"]')), "Останется");
  document.querySelector('#v37Week [data-v37-answer="MIN"]').click();
  await tick(30);
  assert.deepEqual(box.calls.filter((c) => c.method === "POST").map((c) => c.body), [{ question_id: 2, answer: "MIN" }]);
  const after = document.getElementById("v37Week");
  assert.deepEqual([...after.querySelectorAll(".v37Row")].map((r) => [r.dataset.v37Row, text(r.querySelector("strong")), r.classList.contains("mine")]), [["MIN", "67%", true], ["SJS", "33%", false]]);
  assert.equal(after.querySelectorAll('[data-v37-row="MIN"] .v47Av').length, 2, "the circles of who chose it");
  assert.equal(text(after.querySelector('[data-v37-row="MIN"] .v47More')), "+3");
  assert.ok(!/Протасов/.test(text(after)), "no names under the answers (owner 22.12.2026)");
  assert.equal(after.querySelector("[data-v37-hosts]"), null, "no list of the commentators with names");
  assert.ok(after.querySelector("[data-v37-change]"), "the answer can be changed while the question is open");
  assert.ok(!after.querySelector("[data-v37-picture]"), "the picture is for the admins");
  after.querySelector("[data-v37-change]").click();
  await tick(20);
  assert.ok(document.querySelector('#v37Week [data-v37-answer="MIN"]').classList.contains("mine"), "the answer is marked");
}
{
  // «Да / Нет»: two big buttons, after the answer the shares and the circles under them; a long press does not vote
  const { document, box, window } = makeApp({ question: OVI, comments: [{ id: 3, author: "Андрей Протасов", host: true, photo_url: null, body: "Забьёт <b>точно</b>", created_at: new Date(NOW).toISOString() }] });
  await tick(60);
  const card = document.getElementById("v37Week");
  assert.deepEqual([...card.querySelectorAll(".v37Duo .v37Pick b")].map(text), ["Да", "Нет"]);
  assert.equal(card.querySelector(".v37Pick small"), null, "no shares before one's own answer");
  // v49 (the owner, 2026-12-22): an even scale under the buttons before the answer, no numbers
  assert.equal(card.querySelectorAll(".v37Tally i b").length, 2, "an even scale, one part per answer");
  assert.equal(text(card.querySelector(".v37Tally small")), "Доли откроются после вашего ответа", "no number of answers");
  card.querySelector('[data-v37-answer="o1"]').click();
  await tick(30);
  const after = document.getElementById("v37Week");
  // v48 «кнопки-шкалы»: the buttons fill to their share (mine orange), the numbers count up from 0, the circles come in one by one
  assert.deepEqual([...after.querySelectorAll(".v37Pick .v48Fill")].map((f) => [f.style.width, f.classList.contains("me"), f.classList.contains("go")]), [["60%", true, true], ["40%", false, true]]);
  assert.deepEqual([...after.querySelectorAll(".v37Pick [data-v48-n]")].map((n) => n.dataset.v48N), ["60", "40"]);
  assert.ok(Number(text(after.querySelector(".v37Pick [data-v48-n]")).replace("%", "")) < 60, "the number starts low and counts up");
  assert.ok(after.querySelector(".v37Pick .v48Rise").getAttribute("style").startsWith("--v48d:-"), "the circles come in after the fill");
  await tick(1100);
  assert.deepEqual([...document.getElementById("v37Week").querySelectorAll(".v37Pick")].map((b) => [text(b.querySelector("b")), text(b.querySelector("small")), b.classList.contains("mine")]), [["Да✓", "60%", true], ["Нет", "40%", false]]);
  window.HOHV37.paint(true);
  await tick(700);
  window.HOHV37.paint(true);
  assert.equal(document.querySelector(".v37Pick .v48Fill.go"), null, "later it is simply there, it does not move again");
  const yes = document.querySelector('[data-v37-answer="o1"]');
  assert.ok(yes.hasAttribute("data-v47-hold") && yes.querySelector(".v47Av.host img"), "the circles, the commentator ringed");
  assert.equal(text(yes.querySelector(".v47Av.me")), "ИП", "no photo: the initials");
  // held down: the circles run apart, the press does not vote
  const posts = () => box.calls.filter((c) => c.method === "POST" && !c.url.includes("comments")).length;
  const before = posts();
  yes.dispatchEvent(new window.PointerEvent("pointerdown", { bubbles: true, clientX: 10, clientY: 10, pointerId: 1 }));
  await tick(300);
  assert.ok(yes.classList.contains("v47Hold") && yes.querySelector(".v47Av").style.transform, "the circles ran apart");
  document.dispatchEvent(new window.PointerEvent("pointerup", { bubbles: true, pointerId: 1 }));
  yes.click();
  await tick(20);
  assert.equal(posts(), before, "a long press does not vote");
  assert.equal(yes.querySelector(".v47Av").style.transform, "", "and the circles come back");
  // the comments: text, never markup; a new one is sent and shown
  assert.equal(text(after.querySelector(".v37C p")), "Забьёт <b>точно</b>");
  assert.ok(after.querySelector(".v37CAv.host"));
  const area = document.getElementById("v37CmText");
  area.value = "Да, к марту";
  document.querySelector("[data-v37-cm-form]").dispatchEvent(new window.Event("submit", { bubbles: true, cancelable: true }));
  await tick(30);
  assert.deepEqual(box.calls.filter((c) => c.url.includes("comments") && c.method === "POST").map((c) => c.body), [{ question_id: 5, body: "Да, к марту" }]);
  assert.deepEqual([...document.querySelectorAll("#v37Week .v37C p")].map(text), ["Забьёт <b>точно</b>", "Да, к марту"]);
}
{
  // a guest: the sign-in instead of the answer and of the comment
  const { document, box, window } = makeApp({ question: OPEN, signedIn: false });
  await tick(60);
  document.querySelector("[data-v37-open]").click();
  await tick(20);
  document.querySelector('#v37Week [data-v37-answer="EDM"]').click();
  await tick(20);
  assert.equal(box.calls.filter((c) => c.method === "POST").length, 0);
  assert.match(text(document.querySelector("#v37Week .hohNeedLogin")), /Войдите через Telegram, чтобы ответить на вопрос недели/);
  document.getElementById("v37CmText").value = "Привет";
  document.querySelector("[data-v37-cm-form]").dispatchEvent(new window.Event("submit", { bubbles: true, cancelable: true }));
  await tick(20);
  assert.equal(box.calls.filter((c) => c.method === "POST").length, 0);
  assert.match(text(document.getElementById("v37Week")), /Войдите через Telegram, чтобы написать комментарий/);
}
{
  // an admin, a question with the answer known
  const settled = { ...OPEN, status: "settled", answer: "SJS", answer_label: "Сан-Хосе", my: "SJS", right: true, xp: 30, total: 6, commentators: [{ id: 7001, name: "Андрей Протасов", answer: "SJS", label: "Сан-Хосе" }], results: [{ key: "SJS", label: "Сан-Хосе", logo: "x", count: 4, pct: 67, commentators: [{ id: 7001, name: "Андрей Протасов" }] }, { key: "MIN", label: "Миннесота", logo: "y", count: 1, pct: 17, commentators: [] }, { key: "x1", label: "Останется", logo: null, count: 1, pct: 17, commentators: [] }] };
  const { document, V } = makeApp({ admin: true, question: settled, comments: [{ id: 12, author: "@fan", host: false, photo_url: null, body: "спам", created_at: new Date(NOW).toISOString() }] });
  await tick(60);
  const card = document.getElementById("v37Week");
  assert.equal(text(card.querySelector(".v37Line")), "Ответ: Сан-Хосе · ✅ Вы угадали! +30 XP");
  assert.ok(card.querySelector('[data-v37-row="SJS"]').classList.contains("right"));
  assert.equal(text(card.querySelector('[data-v37-row="x1"] .v37Dot')), "О", "a variant without a logo");
  assert.ok(!card.querySelector("[data-v37-change]"), "no changes once the answer is known");
  assert.match(text(card.querySelector(".v37C b i")), /№12/, "the admin sees the number of a comment for /week_del");
  assert.ok(card.querySelector("[data-v37-picture]"), "the admin gets the picture");
  assert.equal(await V.picture(), null, "no canvas in this test browser: no picture");
  card.querySelector("[data-v37-picture]").click();
  await tick(30);
  assert.equal(text(document.querySelector("#v37Week .v37Note")), "Не получилось нарисовать картинку");
}
{
  // no question: no card; a player's page: no card
  const none = makeApp({ question: null });
  await tick(60);
  assert.equal(none.document.getElementById("v37Week"), null);
  const inside = makeApp({ question: OPEN });
  await tick(60);
  inside.window.HOHV15.state.profile = true;
  inside.V.paint(true);
  assert.equal(inside.document.getElementById("v37Week"), null, "inner pages keep their own content");
}

// ---- 7) the cards of the games (v29 screen): no names, no counts, the circles and the donut ------------------------------------
{
  const { predictionsApp } = await import("../cloudflare-worker/src/telegram-center-v29-predictions-ui.js");
  const dom = new JSDOM('<!doctype html><html class="v15Light"><body><main id="view"></main></body></html>', { url: "https://x.test/telegram-app", runScripts: "outside-only" });
  const { window } = dom;
  windows.push(window);
  window.HOHV15 = { esc: (v) => String(v), state: { profile: false }, currentTab: () => "games", tabsVisible: () => true, view: () => window.document.getElementById("view"), api: async () => ({ ok: true, games: [] }) };
  window.eval(V47);
  window.eval(`(function(){const __name=(t)=>t;(${predictionsApp.toString()})();})();`);
  const S = window.HOHV29;
  const team = (tri) => ({ tri, name_ru: tri, logo: "" });
  const g = (extra) => ({ game_pk: 1, start: new Date(NOW + 3600000).toISOString(), open: true, away: team("UTA"), home: team("EDM"), votes: { total: 3, home: null, away: null }, my: null, settled: null, ...extra });
  const html = (game, mode = "card") => { const d = window.document.createElement("div"); d.innerHTML = S.voteHtml(game, mode); return d; };
  const list = [{ id: 1, name: "Андрей Протасов", pick: "away", verified: true }, { id: 2, name: "Михаил Камнев", pick: "home" }];
  assert.ok(!/комментатор|Проголосовали/i.test(text(html(g({ hosts: { total: 3, list: null } })))), "no «Проголосовали комментаторы HOH: N»");
  const closed = html(g({ open: false, my: { pick: "home" }, votes: { total: 6, home: 4, away: 2 }, hosts: { total: 2, list }, voters: { away: CIRCLES, home: null } }));
  assert.ok(!/Протасов|Камнев/.test(text(closed)), "no surnames (owner 22.12.2026)");
  assert.equal(closed.querySelectorAll('[data-v29-pick="away"] .v47Av').length, 2, "the circles under the team");
  assert.equal(closed.querySelector(".hohCheck"), null);
  assert.equal(html(g({ open: false, my: { pick: "home" }, votes: { total: 6, home: 4, away: 2 }, voters: { away: CIRCLES } }), "list").querySelector(".v47Av"), null, "the narrow list of «Матчи»: no circles");
  // after one's own pick (v48): the buttons stay as bars, filled to their share, the circles of each side under the name
  S.state.stage.set(1, "done");
  const done = html(g({ my: { pick: "home" }, votes: { total: 6, home: 4, away: 2 }, voters: { away: CIRCLES, home: null } }), "full");
  assert.ok(!done.querySelector(".v47Pie"), "no donut any more");
  assert.equal(text(done.querySelector(".v29Split")), "UTA33%EDM✓67%");
  assert.equal(done.querySelectorAll(".v29ScaleWho .v29ScaleSide:first-child .v47Av").length, 2, "the circles of UTA under its button");
  assert.ok(done.querySelector(".v29Scale.mine .v29Share"), "without v48 the share is the old plain bar");
}

for (const w of windows) w.close();
console.log("week v37 validation passed");
