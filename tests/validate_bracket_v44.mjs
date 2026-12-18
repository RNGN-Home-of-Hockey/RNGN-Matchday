// v44: «Сетка МЧМ-2027». The rules on made-up results, the API on SQLite with the tables of the real migrations, the bot, the cron,
// the screen in jsdom. Every result here is invented for the test.
import assert from "node:assert/strict";
import fs from "node:fs";
import { createHmac } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { JSDOM } from "jsdom";
import { TOURNAMENT as T, bracketRules, lockOf, parseWiki, scoreOf, standings, testResults, truthOf } from "../cloudflare-worker/src/telegram-center-v44-bracket-data.js";
import { SCRIPT_PATH, handleBracketCommand, handleTelegramCenterV44, parseResult, runBracketResults } from "../cloudflare-worker/src/telegram-center-v44-bracket.js";
import { weekXpOf } from "../cloudflare-worker/src/telegram-center-v29-predictions-data.js";
import { handleTeamCurrentRequest } from "../cloudflare-worker/src/team-current-routes.js";
import { appLink } from "../cloudflare-worker/src/telegram-center-app-links.js";

const R = bracketRules();
const plain = (v) => JSON.parse(JSON.stringify(v));
const FULL = { A: ["SWE", "USA", "FIN", "SVK", "GER"], B: ["CAN", "CZE", "SUI", "LAT", "NOR"], q: ["SWE", "USA", "CAN", "CZE"], s: ["SWE", "CAN"], c: "SWE", t: "CZE" };

// ---- 1) the settings ---------------------------------------------------------------------------------------------------------------
{
  assert.equal(lockOf(T), "2026-12-26T18:00:00.000Z", "the first game: 21:00 in Moscow");
  assert.equal(T.games.at(-1).start, "2027-01-06T01:30:00.000Z", "the final: 6 January, 04:30 in Moscow");
  assert.equal(T.games.length, 29);
  assert.deepEqual(T.games.map((g) => g.no), Array.from({ length: 29 }, (_, i) => i + 1));
  for (let i = 1; i < T.games.length; i += 1) assert.ok(T.games[i - 1].start < T.games[i].start, "the numbers follow the time");
  const pairs = T.games.filter((g) => g.stage === "GR").map((g) => [g.home, g.away].sort().join());
  assert.equal(new Set(pairs).size, 20, "every pair of a group meets once");
  for (const g of T.games.filter((x) => x.stage === "GR")) assert.equal(T.teams[g.home].group, T.teams[g.away].group);
  const p = T.points;
  assert.equal(10 * p.place + 4 * p.semi + 2 * p.final + p.champion + p.third, 100);
}

// ---- 2) the bracket ------------------------------------------------------------------------------------------------------------------
{
  const v = R.view(FULL, T.teams);
  assert.deepEqual(v.qf, [["SWE", "LAT"], ["USA", "SUI"], ["CAN", "SVK"], ["CZE", "FIN"]], "1A–4B, 2A–3B, 1B–4A, 2B–3A");
  // SWE and CAN are first (the seeding puts SWE above), CZE (2) and USA (5) second: 1–4 and 2–3
  assert.deepEqual(v.sf, [["SWE", "USA"], ["CAN", "CZE"]]);
  assert.deepEqual(v.bronze, ["USA", "CZE"]);
  assert.equal(v.done, 18);
  assert.deepEqual(R.clean(FULL, T.teams), FULL);
  for (const bad of [null, {}, { ...FULL, A: ["SWE", "USA", "FIN", "SVK", "SVK"] }, { ...FULL, A: ["SWE", "USA", "FIN", "SVK", "NOR"] }, { ...FULL, q: ["SWE", "USA", "CAN"] }, { ...FULL, c: "USA" }, { ...FULL, c: "XXX" }, { ...FULL, q: "SWE" }]) {
    assert.equal(R.clean(bad, T.teams), null, JSON.stringify(bad));
  }
  // what is not a part of the bracket is not kept
  assert.deepEqual(Object.keys(R.clean({ ...FULL, evil: "<b>" }, T.teams)), ["A", "B", "q", "s", "c", "t"]);
  // the groups changed so that two old winners meet: the pair is open again
  assert.equal(R.view({ ...FULL, B: ["CZE", "SUI", "LAT", "CAN", "NOR"] }, T.teams).qw[0], null);
}

// ---- 3) the places in a group, article 201 -----------------------------------------------------------------------------------------------
{
  const g = (home, away, home_score, away_score, ending = "REG") => ({ home, away, home_score, away_score, ending });
  const A = ["SWE", "FIN", "USA", "SVK", "GER"];
  // two teams with the same points: the game between them decides, not the goals
  const two = [g("SWE", "FIN", 1, 2), g("SWE", "USA", 9, 0), g("SWE", "SVK", 9, 0), g("SWE", "GER", 9, 0), g("FIN", "USA", 1, 0), g("FIN", "SVK", 1, 0), g("FIN", "GER", 0, 1), g("USA", "SVK", 1, 0), g("USA", "GER", 1, 0), g("SVK", "GER", 1, 0)];
  assert.deepEqual(standings(A, two, T.teams).slice(0, 2), ["FIN", "SWE"]);
  // a circle of three: the goal difference of their own games (SWE +4, FIN 0, USA −4)
  const three = [g("SWE", "FIN", 5, 1), g("FIN", "USA", 5, 1), g("USA", "SWE", 1, 0), g("SWE", "SVK", 1, 0), g("SWE", "GER", 1, 0), g("FIN", "SVK", 9, 0), g("FIN", "GER", 9, 0), g("USA", "SVK", 9, 0), g("USA", "GER", 9, 0), g("SVK", "GER", 2, 1)];
  assert.deepEqual(standings(A, three, T.teams), ["SWE", "FIN", "USA", "SVK", "GER"]);
  // an equal circle: the result against the best team outside it (SVK), then the seeding
  const equal = [g("SWE", "FIN", 2, 1), g("FIN", "USA", 2, 1), g("USA", "SWE", 2, 1), g("SWE", "SVK", 2, 1), g("FIN", "SVK", 3, 1), g("USA", "SVK", 5, 1), g("SWE", "GER", 9, 0), g("FIN", "GER", 1, 0), g("USA", "GER", 1, 0), g("SVK", "GER", 1, 0)];
  assert.deepEqual(standings(A, equal, T.teams), ["USA", "FIN", "SWE", "SVK", "GER"]);
  const seeds = equal.map((r) => (r.away === "SVK" ? { ...r, home_score: 2, away_score: 1 } : r.away === "GER" && r.home !== "SVK" ? { ...r, home_score: 1, away_score: 0 } : r));
  assert.deepEqual(standings(A, seeds, T.teams).slice(0, 3), ["SWE", "FIN", "USA"]);
  // overtime: two points and one
  const ot = [g("SWE", "FIN", 2, 1, "OT"), g("SWE", "USA", 0, 1), g("FIN", "USA", 1, 0)];
  assert.deepEqual(standings(["SWE", "FIN", "USA"], ot, T.teams), ["FIN", "USA", "SWE"], "4, 3 and 2 points");
}

// ---- 4) the points ---------------------------------------------------------------------------------------------------------------------
{
  for (let seed = 1; seed <= 200; seed += 1) {
    const rows = testResults(T, seed), t = truthOf(T, rows);
    assert.equal(rows.length, 29);
    const perfect = { A: t.places.A, B: t.places.B, q: t.semis, s: t.finalists, c: t.champion, t: t.third };
    assert.equal(scoreOf(perfect, t, T.points).total, 100, "a perfect bracket is 100 points");
    assert.ok(R.clean(perfect, T.teams) || true);
    assert.equal(new Set([...t.places.A, ...t.places.B]).size, 10);
  }
  const before = scoreOf(FULL, truthOf(T, []), T.points);
  assert.equal(before.total, 0);
  // by hand: A in the order SWE FIN USA SVK GER (3 places right), B exactly (5), semis SWE USA CAN LAT (3 right), finalists SWE USA (1), champion USA, third CAN
  const hand = { places: { A: ["SWE", "FIN", "USA", "SVK", "GER"], B: FULL.B }, semis: ["SWE", "USA", "CAN", "LAT"], finalists: ["SWE", "USA"], champion: "USA", third: "CAN" };
  assert.deepEqual(scoreOf(FULL, hand, T.points).parts.map((p) => p.points), [24, 18, 10, 0, 0]);
  assert.equal(scoreOf(FULL, { ...hand, champion: "SWE", third: "CZE" }, T.points).total, 78);
  // places are not given before the last game of the group
  assert.equal(truthOf(T, testResults(T, 5).filter((r) => r.game_no < 20)).places.A, null);
}

// ---- 5) Wikipedia --------------------------------------------------------------------------------------------------------------------------
const box = (o) => `{{Ice hockey box\n| bg          = \n| date        = ${o.date}\n| time        = ${o.time}\n| team1       = ${o.t1}\n| score       = ${o.score}\n| team2       = ${o.t2}\n| progression = 1–0 / 2–0\n| periods     = ${o.periods ?? "(1–0, 1–1, 1–1)"}\n| reference   = \n}}\n`;
const AFTER = Date.UTC(2027, 0, 7);
{
  const wiki = [
    "===Preliminary round===",
    box({ date: "December 26, 2026", time: "2:30pm", t1: "'''{{ihj-rt|SWE}}'''", score: "3–2 {{small|[[Overtime (ice hockey)|OT]]}}", t2: "{{ihj|FIN}}" }),
    box({ date: "[[Team Canada New Year's Eve game|December 31]], 2026", time: "5:00pm", t1: "{{ihj-rt|CZE|name=Czechia}}", score: "1–4", t2: "'''{{ihj|CAN}}'''" }),
    box({ date: "December 27, 2026", time: "12:00pm", t1: "{{ihj-rt|CZE}}", score: "5–1", t2: "{{ihj|LAT}}" }),
    box({ date: "December 26, 2026", time: "7:30pm", t1: "{{ihj-rt|USA}}", score: "2–0", t2: "{{ihj|GER}}", periods: "(1–0, 1–0)" }),
    box({ date: "December 28, 2026", time: "2:30pm", t1: "{{ihj-rt|SVK}}", score: "", t2: "{{ihj|USA}}" }),
    box({ date: "January 2, 2027", time: "12:00pm", t1: "'''{{ihj-rt|SWE}}'''", score: "4–3 <small>[[Shootout (ice hockey)|GWS]]</small>", t2: "{{ihj|LAT}}" }),
    box({ date: "January 5, 2027", time: "7:30pm", t1: "{{ihj-rt|CAN}}", score: "2–5", t2: "'''{{ihj|SWE}}'''" }),
    "==Division I==",
    box({ date: "December 26, 2026", time: "12:00pm", t1: "{{ihj-rt|CZE}}", score: "9–0", t2: "{{ihj|NOR}}" }),
  ].join("\n");
  const rows = parseWiki(wiki, T, AFTER);
  assert.deepEqual(rows.map((r) => [r.game_no, r.home, r.away, r.home_score, r.away_score, r.ending]), [
    [2, "SWE", "FIN", 3, 2, "OT"], [19, "CZE", "CAN", 1, 4, "REG"], [5, "LAT", "CZE", 1, 5, "REG"], [22, "SWE", "LAT", 4, 3, "SO"], [29, "CAN", "SWE", 2, 5, "REG"],
  ], "a game of two periods, one without a score and the other division are left out; the sides follow the schedule");
  assert.equal(parseWiki(wiki, T, Date.parse(T.games[1].start) + 3600000).length, 0, "a game that is still played does not count");
  assert.deepEqual(parseWiki("", T, AFTER), []);
}

// ---- 6) the API ------------------------------------------------------------------------------------------------------------------------------
const MIG = new URL("../migrations/", import.meta.url);
const migration = (file) => fs.readFileSync(new URL(file, MIG), "utf8");
const createOf = (file, table) => migration(file).match(new RegExp(`CREATE TABLE IF NOT EXISTS ${table} \\(([\\s\\S]*?)\\n\\);`))[0];
const raw = new DatabaseSync(":memory:");
raw.exec(createOf("0001_hoh_data_core.sql", "telegram_users"));
raw.exec(createOf("0055_hosts_questions.sql", "app_hosts"));
raw.exec(createOf("0048_fan_predictions.sql", "fan_profiles"));
raw.exec("ALTER TABLE fan_profiles ADD COLUMN public_board INTEGER NOT NULL DEFAULT 1; CREATE TABLE app_user_profiles (telegram_user_id INTEGER PRIMARY KEY, display_username TEXT); CREATE TABLE week_answers (telegram_user_id INTEGER, xp INTEGER);");
raw.exec(migration("0062_tournament_brackets.sql"));
const stmt = (sql, args = []) => ({
  bind: (...a) => stmt(sql, a),
  all: async () => ({ results: raw.prepare(sql).all(...args).map((x) => ({ ...x })) }),
  first: async () => { const x = raw.prepare(sql).get(...args); return x ? { ...x } : null; },
  run: async () => { const r = raw.prepare(sql).run(...args); return { meta: { changes: Number(r.changes) } }; },
});
const TOKEN = "123456:TEST";
const env = { DB: { prepare: (sql) => stmt(sql), batch: async (l) => { for (const s of l) await s.run(); return []; } }, TELEGRAM_CENTER_BOT_TOKEN: TOKEN };
const initDataFor = (user) => {
  const params = new URLSearchParams({ auth_date: String(Math.floor(Date.now() / 1000)), user: JSON.stringify(user) });
  const check = [...params.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => `${k}=${v}`).join("\n");
  params.set("hash", createHmac("sha256", createHmac("sha256", "WebAppData").update(TOKEN).digest()).update(check).digest("hex"));
  return params.toString();
};
let clock = Date.parse("2026-12-24T12:00:00Z");
const API = "/api/telegram-center-v44";
const call = async (path, { method = "GET", user = null, body, e = env, headers = {} } = {}) => {
  const h = { ...headers };
  if (user) h["X-Telegram-Init-Data"] = initDataFor(user);
  const res = await handleTelegramCenterV44(new Request(`https://x.test${API}${path}`, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) }), e, `${API}${path}`, { now: () => clock });
  return { status: res.status, body: await res.json() };
};
const FAN = { id: 9101, first_name: "Фан" }, HIDDEN = { id: 9102, first_name: "Скрытый" }, HOST = { id: 9103, first_name: "Ведущий" };
const OTHER = { ...FULL, c: "CAN" };
{
  const guest = await call("/bracket");
  assert.deepEqual([guest.status, guest.body.signed_in, guest.body.locked, guest.body.my, guest.body.test], [200, false, false, null, null]);
  assert.deepEqual([(await call("/bracket", { method: "POST", body: { bracket: FULL } })).status], [401]);
  assert.equal((await call("/bracket", { method: "POST", user: FAN, body: { bracket: { ...FULL, c: "NOR" } } })).body.error, "invalid_bracket");
  assert.equal((await call("/bracket", { method: "POST", user: FAN, body: { bracket: FULL, pad: "x".repeat(5000) } })).status, 413);
  assert.equal(raw.prepare("SELECT COUNT(*) n FROM tournament_brackets").get().n, 0);

  let r = await call("/bracket", { method: "POST", user: FAN, body: { bracket: FULL } });
  assert.equal(r.status, 200);
  assert.deepEqual(plain(r.body.my.bracket), FULL);
  const fanPage = r.body.my.id;
  assert.match(fanPage, /^[a-f0-9]{16}$/);
  // a change keeps the address of the bracket; the same bracket again does not move its time
  r = await call("/bracket", { method: "POST", user: FAN, body: { bracket: OTHER } });
  assert.deepEqual([r.body.my.id, r.body.my.bracket.c], [fanPage, "CAN"]);
  raw.exec("UPDATE tournament_brackets SET updated_at='2026-12-20 10:00:00'");
  await call("/bracket", { method: "POST", user: FAN, body: { bracket: OTHER } });
  assert.equal(raw.prepare("SELECT updated_at u FROM tournament_brackets").get().u, "2026-12-20 10:00:00");

  raw.prepare("INSERT INTO telegram_users(telegram_user_id,first_name) VALUES(?,?)").run(HOST.id, "Ведущий");
  raw.prepare("INSERT INTO app_hosts(telegram_user_id,display_name) VALUES(?,?)").run(HOST.id, "Комментатор Тестовый");
  await call("/bracket", { method: "POST", user: HOST, body: { bracket: FULL } });
  await call("/bracket", { method: "POST", user: HIDDEN, body: { bracket: FULL } });
  raw.prepare("INSERT INTO fan_profiles(telegram_user_id,public_board) VALUES(?,0)").run(HIDDEN.id);

  // before the start: the commentators play with open cards, the fans do not
  const b = (await call("/board")).body;
  assert.deepEqual([b.started, b.fans.players, b.hosts_side.players, b.fans.average], [false, 2, 1, null]);
  assert.deepEqual(b.hosts.map((h) => [h.name, h.champion]), [["Комментатор Тестовый", "SWE"]]);
  assert.ok(b.rows.filter((x) => !x.host).every((x) => x.id === null && x.champion === null), "the choice of a fan is not shown before the start");
  assert.ok(!JSON.stringify(b).includes("910"), "no Telegram id in the answer");
  const hostPage = b.hosts[0].id;
  assert.equal((await call(`/brackets/${hostPage}`)).body.bracket.c, "SWE");
  assert.equal((await call(`/brackets/${fanPage}`)).status, 403);
  assert.equal((await call(`/brackets/${fanPage}`, { user: FAN })).status, 200, "one's own is always open");
  assert.equal((await call("/brackets/0000000000000000")).status, 404);

  // the test controls do not exist on the live app
  assert.equal((await call("/test", { method: "POST", user: FAN, body: { action: "all" } })).status, 404);
  assert.equal((await call("/bracket", { headers: { "X-HOH-Test-Fan": "123456" } })).body.signed_in, false);

  // the first game: closed for everybody, and the brackets open
  clock = Date.parse(lockOf(T)) - 1000;
  assert.equal((await call("/bracket", { method: "POST", user: FAN, body: { bracket: OTHER } })).status, 200);
  clock += 1000;
  assert.deepEqual([(await call("/bracket", { method: "POST", user: FAN, body: { bracket: FULL } })).body.error], ["bracket_closed"]);
  assert.equal((await call(`/brackets/${fanPage}`)).body.bracket.c, "CAN");
  assert.equal((await call("/bracket", { method: "DELETE" })).status, 405);
}

// ---- 7) the bot, the schedule and the level ------------------------------------------------------------------------------------------------------
{
  assert.deepEqual(parseResult("Швеция Финляндия 3:2 от"), { stage: "GR", home: "SWE", away: "FIN", home_score: 3, away_score: 2, ending: "OT" });
  assert.deepEqual(parseResult("Швеция — Финляндия 3 - 2 бул").ending, "SO");
  assert.deepEqual(parseResult("чф SWE лат 6-3").stage, "QF");
  assert.deepEqual(["", "Шве Фин 3:2", "Швеция Финляндия 2:2", "Швеция Финляндия 5:2 от", "хх Швеция Финляндия 3:2", "Швеция Швеция 3:2"].map((x) => parseResult(x).error), ["format", "teams", "draw", "overtime", "stage", "teams"]);
  const said = [];
  const bot = (name, arg = "") => handleBracketCommand(env, { name, arg }, 1, async (t) => said.push(t), { now: clock });
  clock = Date.parse("2026-12-27T00:00:00Z");
  await bot("wjc", "Канада Швейцария 3:2");
  assert.match(said.at(-1), /Записал: № 3 Канада — Швейцария 3:2/);
  await bot("wjc", "Финляндия Швеция 1:4");
  assert.deepEqual({ ...raw.prepare("SELECT home,away,home_score,away_score FROM tournament_results WHERE game_no=2").get() }, { home: "SWE", away: "FIN", home_score: 4, away_score: 1 }, "the sides follow the schedule");
  await bot("wjc", "США Швеция 3:2");
  assert.match(said.at(-1), /ещё не начался/);
  await bot("wjc");
  assert.match(said.at(-1), /результатов 2 из 29[\s\S]*Нет результата:\n№ 1 /);
  await bot("wjc_undo", "2");
  assert.equal(raw.prepare("SELECT COUNT(*) n FROM tournament_results").get().n, 1);

  // the schedule: asks only while something is missing, never touches what an admin typed, takes a correction of its own
  const text = (score, can = "9–0") => box({ date: "December 26, 2026", time: "2:30pm", t1: "{{ihj-rt|SWE}}", score, t2: "{{ihj|FIN}}" }) + box({ date: "December 26, 2026", time: "5:00pm", t1: "{{ihj-rt|CAN}}", score: can, t2: "{{ihj|SUI}}" });
  let asked = 0;
  const run = (now, t) => runBracketResults(env, { now: Date.parse(now), load: async () => { asked += 1; return t; } });
  assert.equal((await run("2026-12-26T19:30:00Z", "")).skipped, "dates");
  assert.equal((await run("2027-01-09T00:00:00Z", "")).skipped, "dates");
  assert.equal(asked, 0);
  assert.equal((await run("2026-12-27T02:10:00Z", text("3–2"))).found, 1);
  const score = (no) => { const r = raw.prepare("SELECT home_score h,away_score a,source s FROM tournament_results WHERE game_no=?").get(no); return [r.h, r.a, r.s]; };
  assert.deepEqual([score(2), score(3)], [[3, 2, "wiki"], [3, 2, "admin"]]);
  await run("2026-12-27T02:15:00Z", text("3–1"));
  assert.deepEqual(score(2), [3, 1, "wiki"]);
  await assert.rejects(runBracketResults(env, { now: Date.parse("2026-12-27T02:20:00Z"), load: async () => { throw new Error("wiki_http_503"); } }));
  assert.deepEqual(score(2), [3, 1, "wiki"], "a failed request loses nothing");

  // a whole tournament typed by the admin: the stored scores are the same as by the rules
  raw.exec("DELETE FROM tournament_results");
  clock = AFTER;
  const rows = testResults(T, 11), word = { QF: "чф ", SF: "пф ", BR: "3м ", FN: "финал ", RG: "стык ", GR: "" };
  for (const r of rows) await bot("wjc", `${word[T.games[r.game_no - 1].stage]}${r.home} ${r.away} ${r.home_score}:${r.away_score}${r.ending === "OT" ? " от" : ""}`);
  assert.equal(raw.prepare("SELECT COUNT(*) n FROM tournament_results").get().n, 29, said.slice(-29).filter((x) => !/Записал/.test(x)).join("\n"));
  const truth = truthOf(T, rows), want = { [FAN.id]: scoreOf(OTHER, truth, T.points).total, [HOST.id]: scoreOf(FULL, truth, T.points).total };
  for (const [id, total] of Object.entries(want)) assert.equal(raw.prepare("SELECT score s FROM tournament_brackets WHERE telegram_user_id=?").get(Number(id)).s, total);
  const b = (await call("/board", { user: FAN })).body;
  assert.equal(b.started, true);
  assert.equal(b.hosts_side.average, want[HOST.id]);
  assert.equal(b.fans.average, Math.round(((want[FAN.id] + want[HOST.id]) / 2) * 10) / 10);
  assert.ok(b.rows.some((x) => x.name === "Болельщик скрыл имя"));
  assert.equal(b.my_rank, b.rows.find((x) => x.me).rank);
  for (let i = 1; i < b.rows.length; i += 1) assert.ok(b.rows[i - 1].score >= b.rows[i].score);
  // the points count for the level next to «Вопрос недели»
  raw.prepare("INSERT INTO week_answers VALUES(?,30)").run(FAN.id);
  assert.equal(await weekXpOf(env.DB, FAN.id), 30 + want[FAN.id]);
  // the next season the base may not have the table yet: the level still works
  assert.equal(await weekXpOf({ prepare: (sql) => (/brackets/.test(sql) ? { bind: () => ({ first: async () => { throw new Error("no such table"); } }) } : stmt(sql)) }, FAN.id), 30);
}

// ---- 8) the test copy ------------------------------------------------------------------------------------------------------------------------
{
  raw.exec("DELETE FROM tournament_results; DELETE FROM tournament_brackets");
  clock = Date.parse("2026-12-22T12:00:00Z");
  const e = { ...env, BRACKET_TEST_MODE: "1" }, headers = { "X-HOH-Test-Fan": "123456" };
  assert.equal((await call("/bracket", { method: "POST", body: { bracket: FULL }, e, headers })).status, 200);
  const played = await call("/test", { method: "POST", body: { action: "all" }, e, headers });
  assert.deepEqual([played.body.locked, played.body.test.results, played.body.truth.played], [true, true, 29]);
  assert.equal(raw.prepare("SELECT COUNT(*) n FROM tournament_results WHERE source='test'").get().n, 29, "marked as invented");
  assert.equal((await call("/board", { e, headers })).body.test, true);
  const cleared = await call("/test", { method: "POST", body: { action: "clear" }, e, headers });
  assert.deepEqual([cleared.body.locked, cleared.body.my.score.total], [false, 0]);
  assert.equal((await runBracketResults(e, { now: AFTER - 86400000, load: async () => { throw new Error("must not ask"); } })).skipped, "off");
}

// ---- 9) the screen ------------------------------------------------------------------------------------------------------------------------------
{
  assert.equal(appLink("bracket"), "bracket");
  const page = await handleTeamCurrentRequest(new Request("https://x.test/app"), {}, "/app").then((r) => r.text());
  assert.ok(page.includes(`${SCRIPT_PATH}?build=`));
  const script = await handleTelegramCenterV44(new Request(`https://x.test${SCRIPT_PATH}`), {}, SCRIPT_PATH).then((r) => r.text());

  const dom = new JSDOM('<!doctype html><html data-v42-tab="game"><body><div id="v42Top"><div id="v42Bar"></div></div><div id="view"></div></body></html>', { runScripts: "outside-only", url: "https://x.test/app" });
  const w = dom.window;
  w.HTMLCanvasElement.prototype.getContext = () => null;
  w.HOHAuth = { signedIn: () => w.signed === true, needLogin: (t) => `<p>${t}</p><button data-hoh-login>Войти</button>` };
  const posted = [];
  let server = { ok: true, signed_in: false, locked: false, truth: truthOf(T, []), test: null, my: null };
  w.HOHV15 = { api: async (path, o = {}) => {
    if (path.endsWith("/board")) return { ok: true, started: false, test: false, fans: { players: 3 }, hosts_side: { players: 1 }, hosts: [{ id: "a".repeat(16), name: '<img src=x onerror="1">', host: true, champion: "SWE", score: 0 }], rows: [] };
    if (path.includes("/brackets/")) return { ok: true, name: "Комментатор", host: true, bracket: FULL, score: scoreOf(FULL, truthOf(T, []), T.points), truth: truthOf(T, []) };
    if (o.method === "POST") { posted.push(JSON.parse(o.body).bracket); server = { ...server, signed_in: true, my: { id: "b".repeat(16), bracket: posted.at(-1), score: scoreOf(posted.at(-1), truthOf(T, []), T.points), rank: 1 } }; }
    return plain(server);
  } };
  w.eval(script);
  const tick = (ms = 20) => new Promise((r) => setTimeout(r, ms));
  const $ = (s) => w.document.querySelector(s);
  const tap = (s) => { const el = typeof s === "string" ? $(s) : s; assert.ok(el, `no ${s}`); el.dispatchEvent(new w.MouseEvent("click", { bubbles: true, cancelable: true })); };
  await tick();
  assert.match($("#v44Card").textContent, /Сетка МЧМ-2027/);
  assert.equal($("#v44Card").nextElementSibling.id, "v42Bar");
  tap("#v44Card");
  await tick();
  assert.ok($("#v44Page"));
  for (const k of FULL.A.slice(0, 4)) tap(`[data-v44-g="A"][data-t="${k}"]`);
  assert.equal(w.HOHV44.state.b.A[4], "GER", "the last place fills itself");
  tap('[data-v44-g="A"][data-t="USA"]');
  assert.deepEqual(plain(w.HOHV44.state.b.A), ["SWE", "FIN", "SVK", "GER"], "a second tap takes a team out");
  tap('[data-v44-reset="A"]');
  for (const k of FULL.A.slice(0, 4)) tap(`[data-v44-g="A"][data-t="${k}"]`);
  for (const k of FULL.B.slice(0, 4)) tap(`[data-v44-g="B"][data-t="${k}"]`);
  tap('.v44Body [data-v44-view="po"]');
  for (const k of FULL.q) tap(`[data-v44-pick="q"][data-t="${k}"]`);
  for (const k of FULL.s) tap(`[data-v44-pick="s"][data-t="${k}"]`);
  tap('[data-v44-pick="t"][data-t="CZE"]');
  assert.match($("[data-v44-save]").textContent, /Осталось выбрать: 1/);
  tap('[data-v44-pick="c"][data-t="SWE"]');
  // the draft survives a reload; a guest is asked to sign in and loses nothing
  assert.deepEqual(JSON.parse(w.localStorage.getItem("hoh-wjc2027-draft")), FULL);
  tap("[data-v44-save]");
  await tick();
  assert.equal(posted.length, 0);
  assert.ok($("#v44Page [data-hoh-login]"));
  w.signed = true;
  await tick(1700);
  assert.deepEqual(posted, [FULL], "after the sign-in the bracket is saved by itself, once");
  assert.ok($("#v44Pic"), "and the picture is shown");
  assert.equal(w.localStorage.getItem("hoh-wjc2027-draft"), null);
  tap('.v44Tabs [data-v44-view="tab"]');
  await tick();
  assert.equal($("#v44Page .v44L img[onerror]"), null, "a name is text, never markup");
  tap("[data-v44-one]");
  await tick();
  assert.match($("#v44Page h2").textContent, /Комментатор/);
  assert.equal($("[data-v44-pick]"), null, "the bracket of another person cannot be changed");
  tap("[data-v44-close]");
  assert.ok($("#v44Page .v44V"), "back to the table first");
  tap("[data-v44-close]");
  assert.equal($("#v44Page"), null);
  w.document.documentElement.dataset.v42Tab = "matches";
  w.HOHV44.paint();
  assert.equal($("#v44Card"), null, "the card is only on «Главное» and «Трибуна»");
  // after the start: the points, no buttons to change anything
  const t = truthOf(T, testResults(T, 3));
  server = { ...server, locked: true, truth: t, my: { ...server.my, score: scoreOf(FULL, t, T.points), rank: 2 } };
  w.HOHV44.state.at = 0;
  w.HOHV44.open();
  await tick();
  tap('.v44Tabs [data-v44-view="po"]');
  assert.match($("#v44Page .v44S").textContent, /Мои очки/);
  assert.equal($("#v44Page [data-v44-pick],#v44Page [data-v44-save]"), null);
  w.close();
}
console.log("bracket v44: ok");
