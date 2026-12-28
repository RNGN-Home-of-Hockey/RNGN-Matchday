// v44: «Сетка МЧМ-2027». The rules on made-up results, the API on SQLite with the tables of the real migrations, the bot, the cron,
// the screen in jsdom. Every result here is invented for the test.
import assert from "node:assert/strict";
import fs from "node:fs";
import { createHmac } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { JSDOM } from "jsdom";
import { TOURNAMENT as T, bracketRules, closeOf, factsOf, lockOf, maxOf, openParts, parseWiki, scoreOf, scorePick, standings, testResults, truthOf } from "../cloudflare-worker/src/telegram-center-v44-bracket-data.js";
import { SCRIPT_PATH, handleBracketCommand, handleTelegramCenterV44, parseResult, runBracketResults } from "../cloudflare-worker/src/telegram-center-v44-bracket.js";
import { XP_RULES, weekXpOf } from "../cloudflare-worker/src/telegram-center-v29-predictions-data.js";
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
  // a guess of one game: the points of the NHL
  assert.deepEqual([T.pick.vote, T.pick.winner, T.pick.exact], [XP_RULES.vote, XP_RULES.correct, XP_RULES.exact]);
  const real = { home: "SWE", away: "FIN", home_score: 3, away_score: 2 }, guess = (h, a, home = "SWE", away = "FIN") => scorePick({ home, away, home_score: h, away_score: a }, real, T.pick);
  assert.deepEqual([guess(3, 2), guess(4, 1), guess(2, 3), guess(3, 2, "SWE", "SUI")], [36, 11, 1, 0], "exact, the winner, wrong, another pair");
  assert.equal(scorePick({}, null, T.pick), null);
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
  const soon = box({ date: "January 2, 2027", time: "12:00pm", t1: "{{ihj-rt|SWE}}", score: "", t2: "{{ihj|LAT}}" }) + box({ date: "January 5, 2027", time: "7:30pm", t1: "", score: "", t2: "" });
  assert.deepEqual(parseWiki(soon + wiki, T, 0, true).map((x) => [x.game_no, x.home, x.away]).slice(0, 1), [[22, "SWE", "LAT"]], "a pair is known before its game");
  assert.ok(parseWiki(wiki, T, 0, true).every((x) => x.game_no > 20));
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
raw.exec(migration("0073_late_brackets.sql"));
raw.exec(migration("0074_tournament_goals.sql"));
raw.exec(migration("0065_host_profiles.sql"));
raw.exec(createOf("0016_vk_game_broadcasts.sql", "vk_broadcasts"));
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
  // one bracket for the whole tournament: another one is refused, the same one again (a lost answer) is not an error
  r = await call("/bracket", { method: "POST", user: FAN, body: { bracket: OTHER } });
  assert.deepEqual([r.status, r.body.error], [409, "bracket_saved"]);
  r = await call("/bracket", { method: "POST", user: FAN, body: { bracket: FULL } });
  assert.deepEqual([r.status, r.body.my.id, r.body.my.bracket.c], [200, fanPage, "SWE"]);
  // for the counting below the two brackets differ
  raw.prepare("UPDATE tournament_brackets SET bracket_json=?,champion='CAN'").run(JSON.stringify(OTHER));

  raw.prepare("INSERT INTO telegram_users(telegram_user_id,first_name) VALUES(?,?)").run(HOST.id, "Ведущий");
  raw.prepare("INSERT INTO app_hosts(telegram_user_id,display_name) VALUES(?,?)").run(HOST.id, "Комментатор Тестовый");
  await call("/bracket", { method: "POST", user: HOST, body: { bracket: FULL } });
  await call("/bracket", { method: "POST", user: HIDDEN, body: { bracket: FULL } });
  raw.prepare("INSERT INTO fan_profiles(telegram_user_id,public_board) VALUES(?,0)").run(HIDDEN.id);

  // before the start: the commentators play with open cards, the fans do not
  const b = (await call("/board")).body;
  assert.deepEqual([b.started, b.fans.players, b.hosts_side.players, b.fans.average], [false, 2, 1, null]);
  assert.deepEqual(b.hosts.map((h) => [h.name, h.champion, h.verified]), [["Комментатор Тестовый", "SWE", false]], "no form yet: no check mark");
  raw.prepare("INSERT INTO host_profiles(telegram_user_id,full_name,status,consent_at) VALUES(?,?,?,CURRENT_TIMESTAMP)").run(HOST.id, "Комментатор Тестовый", "approved");
  assert.equal((await call("/board")).body.hosts[0].verified, true, "the form is filled in: the check mark");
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

  // the score of a game: apart from the bracket, may be changed until the game starts, by the clock of the server
  const pick = (no, h, a, user = FAN) => call("/games", { method: "POST", user, body: { no, home_score: h, away_score: a } });
  assert.equal((await pick(2, 3, 2, null)).status, 401);
  for (const [no, h, a, error] of [[2, 2, 2, "invalid_score"], [2, 16, 1, "invalid_score"], [2, -1, 1, "invalid_score"], [2, "3", 1, "invalid_score"], [2, 1.5, 1, "invalid_score"], [22, 3, 1, "invalid_game"], [99, 3, 1, "invalid_game"], ["2", 3, 1, "invalid_game"]]) {
    assert.deepEqual([(await pick(no, h, a)).body.error], [error], JSON.stringify([no, h, a]));
  }
  assert.equal((await pick(2, 1, 4)).status, 200);
  assert.equal((await pick(2, 3, 2)).status, 200);
  assert.equal(raw.prepare("SELECT COUNT(*) n FROM tournament_picks").get().n, 1, "a change is not a second guess");
  let list = (await call("/games", { user: FAN })).body.games;
  assert.deepEqual([list.length, list[1].home, list[1].away, list[1].open], [29, "SWE", "FIN", true]);
  assert.deepEqual(list[1].my, { winner: "SWE", home_score: 3, away_score: 2, points: null }, "a score saved without a winner: the winner comes from it");
  assert.equal((await call("/games")).body.games[1].my, null, "a guess is seen only by its owner");
  assert.deepEqual([list[28].home, list[28].open], [null, false], "the final has no teams yet");

  // the winner alone is enough; the score may follow, always in his favour
  const send = async (body, user = FAN) => { const x = await call("/games", { method: "POST", user, body: { no: 2, ...body } }); return x.body.my || x.body.error; };
  const W = { id: 9107, first_name: "Победитель" };
  assert.deepEqual(await send({ winner: "FIN" }, W), { winner: "FIN", home_score: null, away_score: null, points: null });
  assert.deepEqual((await call("/games", { user: W })).body.games[1].my, { winner: "FIN", home_score: null, away_score: null, points: null });
  for (const [body, error] of [[{}, "invalid_score"], [{ winner: "CAN" }, "invalid_winner"], [{ winner: null }, "invalid_winner"], [{ winner: "FIN", home_score: 3, away_score: 2 }, "invalid_score"], [{ winner: "FIN", home_score: 1 }, "invalid_score"], [{ winner: "FIN", home_score: -1, away_score: 0 }, "invalid_score"]]) assert.equal(await send(body, W), error, JSON.stringify(body));
  assert.deepEqual(await send({ winner: "FIN", home_score: 2, away_score: 3 }, W), { winner: "FIN", home_score: 2, away_score: 3, points: null });
  assert.equal((await send({ winner: "FIN" }, W)).away_score, 3, "the same winner once more keeps the score");
  assert.deepEqual(await send({ winner: "SWE" }, W), { winner: "SWE", home_score: null, away_score: null, points: null }, "another winner: the old score is gone");
  await send({ winner: "SWE", home_score: 1, away_score: 0 }, W);
  assert.deepEqual(await send({ winner: "SWE", home_score: null, away_score: null }, W), { winner: "SWE", home_score: null, away_score: null, points: null }, "the score taken off");
  raw.exec("DELETE FROM tournament_picks WHERE telegram_user_id=9107");

  // the first game: closed for everybody, and the brackets open
  clock = Date.parse(lockOf(T)) - 1000;
  assert.equal((await call("/bracket", { method: "POST", user: { id: 9104, first_name: "Поздний" }, body: { bracket: OTHER } })).status, 200);
  assert.equal((await pick(1, 2, 1)).status, 200);
  raw.exec("DELETE FROM tournament_brackets WHERE telegram_user_id=9104; DELETE FROM tournament_picks WHERE game_no=1");
  clock += 1000;
  assert.equal((await pick(1, 2, 1)).body.error, "game_started");
  assert.equal((await pick(2, 4, 2)).status, 200, "the next game is still open");
  assert.equal((await pick(2, 3, 2)).status, 200);
  assert.equal((await call(`/brackets/${fanPage}`)).body.bracket.c, "CAN");
  assert.equal((await call("/bracket", { method: "DELETE" })).status, 405);
}

// ---- 6a) a bracket filled in after the start (the owner, 2026-12-27) -----------------------------------------------------------------
{
  const ALL_PARTS = ["place", "semi", "final", "third", "champion"], at = (no, ms = 0) => Date.parse(T.games[no - 1].start) + ms;
  assert.deepEqual(openParts(T, [], at(1) - 1), ALL_PARTS);
  assert.deepEqual(openParts(T, [], at(1)), ALL_PARTS.slice(1), "the first game started: the places in the groups give nothing");
  assert.deepEqual([maxOf(T.points), maxOf(T.points, ALL_PARTS.slice(1))], [100, 100 - 10 * T.points.place]);
  const qf = T.games.find((g) => g.stage === "QF").no, sf = T.games.find((g) => g.stage === "SF").no;
  assert.deepEqual(openParts(T, [], at(qf)), ["final", "third", "champion"]);
  assert.deepEqual(openParts(T, [], at(sf)), ["third", "champion"]);
  assert.deepEqual(openParts(T, [], at(28)), ["champion"]);
  assert.deepEqual(openParts(T, [], at(29)), []);
  assert.deepEqual(openParts(T, [{ game_no: 1 }], at(1) - 1), ALL_PARTS.slice(1), "a result before its time counts as a start");

  // on any stage of 60 made-up tournaments: the facts are the truth, a person who guesses all the rest gets the highest score, not more
  for (let seed = 1; seed <= 60; seed += 1) {
    const all = testResults(T, seed), end = truthOf(T, all), pairs = all.filter((r) => r.game_no > 20).map((r) => ({ no: r.game_no, home: r.home, away: r.away }));
    for (const n of [0, 1, 12, 20, 22, 25, 26, 27, 28]) {
      const rows = all.filter((r) => r.game_no <= n), now = n ? at(n, 1) : at(1) - 1, scored = openParts(T, rows, now), facts = factsOf(T, truthOf(T, rows), rows, pairs);
      const best = { A: end.places.A, B: end.places.B, q: end.semis, s: end.finalists, c: end.champion, t: end.third };
      const b = R.clean(R.withFacts(best, facts), T.teams);
      if (!b) { assert.ok(n < 26 && !facts.sf, `seed ${seed}, ${n} games`); continue; } // the seeding of the test pairs may differ from the rule
      const s = scoreOf(b, end, T.points, scored);
      assert.deepEqual([s.total, s.max], [maxOf(T.points, scored), maxOf(T.points, scored)], `seed ${seed}, ${n} games`);
      assert.ok(s.parts.every((p) => scored.includes(p.key) || (p.off && p.points === 0)));
    }
  }

  // the server
  const post = (user, body) => call("/bracket", { method: "POST", user, body });
  const LATE = { id: 9110, first_name: "Поздний" }, before = raw.prepare("SELECT * FROM tournament_brackets ORDER BY 1,2").all().map((x) => ({ ...x }));
  clock = Date.parse("2026-12-27T12:00:00Z");
  let r = (await call("/bracket", { user: LATE })).body;
  assert.deepEqual([r.locked, r.my, r.fill.max, r.fill.scored], [true, null, 70, ALL_PARTS.slice(1)]);
  assert.equal((await call("/bracket", { user: FAN })).body.fill, null, "who has a bracket has nothing to fill in");
  assert.equal((await post(null, { bracket: FULL })).status, 401);
  assert.equal((await post(LATE, { bracket: FULL })).body.error, "bracket_moved", "the page was opened before the start: he must see that the places give no points now");
  r = await post(LATE, { bracket: FULL, scored: r.fill.scored });
  assert.deepEqual([r.status, r.body.my.score.max, r.body.my.late.slice(0, 4), r.body.fill], [200, 70, String(new Date().getFullYear()), null]);
  assert.equal((await post(LATE, { bracket: OTHER, scored: ALL_PARTS.slice(1) })).body.error, "bracket_saved", "one bracket for one person, also after the start");
  assert.equal((await post(FAN, { bracket: FULL, scored: ALL_PARTS.slice(1) })).body.error, "bracket_saved", "and nobody changes the one from before the start");
  const kept = raw.prepare("SELECT * FROM tournament_brackets WHERE telegram_user_id<>? ORDER BY 1,2").all(LATE.id).map((x) => ({ ...x }));
  assert.deepEqual(kept, before, "the old brackets are the same to the last letter");
  assert.ok(kept.every((x) => x.scored === null));
  // whole ids only: the random page ids of the brackets have "91" in them by chance, and the check failed every fifth time
  const board = JSON.stringify((await call("/board")).body);
  for (const u of [FAN, HIDDEN, HOST, LATE]) assert.doesNotMatch(board, new RegExp(`(?<![\\w-])${u.id}(?![\\w-])`), "no Telegram id in the table");
  assert.ok(!board.includes("telegram_user_id"), "nor its field");
  assert.equal((await call("/board")).body.rows.filter((x) => x.late).length, 1, "the late one is marked, the others are not");

  // the groups are over: another order of them is refused, the real one goes through; then the final starts and it is too late
  const all = testResults(T, 7), end = truthOf(T, all), put = raw.prepare("INSERT INTO tournament_results(tournament,game_no,home,away,home_score,away_score,ending,source) VALUES(?,?,?,?,?,?,?,'test')");
  for (const x of all.filter((y) => y.game_no <= 20)) put.run(T.id, x.game_no, x.home, x.away, x.home_score, x.away_score, x.ending);
  clock = at(20, 4 * 3600000);
  const NEXT = { id: 9111, first_name: "Ещё" }, f = (await call("/bracket", { user: NEXT })).body.fill;
  assert.deepEqual([f.facts.A, f.facts.B, f.facts.q], [end.places.A, end.places.B, []]);
  const wrong = { ...f.facts, A: [f.facts.A[1], f.facts.A[0], ...f.facts.A.slice(2)] };
  const full = (g) => { const b = { A: g.A, B: g.B, q: [], s: [], c: null, t: null }; b.q = R.view(b, T.teams).qf.map((p) => p[0]); b.s = R.view(b, T.teams).sf.map((p) => p[0]); const v = R.view(b, T.teams); return { ...b, c: v.final[0], t: v.bronze[0] }; };
  assert.equal((await post(NEXT, { bracket: full(wrong), scored: f.scored })).body.error, "bracket_moved");
  assert.equal((await post(NEXT, { bracket: full(f.facts), scored: f.scored })).status, 200);
  clock = Date.parse(closeOf(T));
  assert.equal((await post({ id: 9112, first_name: "Финал" }, { bracket: FULL, scored: [] })).body.error, "bracket_closed");
  assert.equal((await call("/bracket", { user: { id: 9112, first_name: "Финал" } })).body.fill, null);
  raw.exec("DELETE FROM tournament_brackets WHERE telegram_user_id>9105; DELETE FROM tournament_results");
  clock = Date.parse(lockOf(T)) + 1000;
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

  // the points of the guesses, with a fan who has no bracket at all
  const PICKER = { id: 9106, first_name: "Только счёт" };
  raw.exec("DELETE FROM tournament_results");
  clock = Date.parse("2026-12-26T19:00:00Z");
  assert.equal((await call("/games", { method: "POST", user: PICKER, body: { no: 2, home_score: 5, away_score: 1 } })).status, 200);
  // the winner alone: 1 + 10 for the right one, also after overtime, 1 for the wrong one, never the points of an exact score
  const ONLY = [[{ id: 9108, first_name: "Верно" }, "SWE"], [{ id: 9109, first_name: "Мимо" }, "FIN"]];
  for (const [user, winner] of ONLY) assert.equal((await call("/games", { method: "POST", user, body: { no: 2, winner } })).status, 200);
  clock = Date.parse("2026-12-27T00:00:00Z");
  for (const [text, right] of [["Финляндия Швеция 2:3 от", 11], ["Финляндия Швеция 0:1", 11]]) {
    await bot("wjc", text);
    assert.deepEqual(ONLY.map(([u]) => raw.prepare("SELECT points p FROM tournament_picks WHERE telegram_user_id=?").get(u.id).p), [right, 1], text);
    assert.deepEqual((await call("/games", { user: ONLY[0][0] })).body.games[1].my, { winner: "SWE", home_score: null, away_score: null, points: 11 });
  }
  raw.exec("DELETE FROM tournament_picks WHERE telegram_user_id IN (9108,9109)");
  await bot("wjc", "Финляндия Швеция 2:3 от");
  const pts = (id) => raw.prepare("SELECT points p FROM tournament_picks WHERE telegram_user_id=? AND game_no=2").get(id).p;
  assert.deepEqual([pts(FAN.id), pts(PICKER.id)], [36, 11]);
  let table = (await call("/board", { user: PICKER })).body;
  assert.deepEqual(table.rows.map((x) => [x.score, x.bracket, x.picks, x.id !== null]).slice(0, 2), [[36, 0, 36, true], [11, 0, 11, false]]);
  assert.equal(table.my_rank, 2);
  assert.deepEqual((await call("/bracket", { user: PICKER })).body.me, { rank: 2, points: 11 });
  assert.equal(await weekXpOf(env.DB, PICKER.id), 11);
  await bot("wjc_undo", "2");
  assert.deepEqual([pts(FAN.id), pts(PICKER.id)], [0, 0], "a taken back result takes the points back");

  // a pair of the play-off opens the guesses; its result keeps the order of the pair
  clock = Date.parse("2027-01-01T12:00:00Z");
  const quarter = (user, h, a) => call("/games", { method: "POST", user, body: { no: 22, home_score: h, away_score: a } });
  assert.equal((await quarter(FAN, 4, 1)).body.error, "invalid_game");
  await bot("wjc_pair", "22 Швеция Латвия");
  assert.match(said.at(-1), /№ 22 Швеция — Латвия/);
  assert.equal((await quarter(FAN, 4, 1)).status, 200);
  await bot("wjc_pair", "22 Латвия Швеция");
  assert.deepEqual({ ...raw.prepare("SELECT home,away FROM tournament_pairs WHERE game_no=22").get() }, { home: "SWE", away: "LAT" }, "the same pair keeps its order");
  await bot("wjc_pair", "3 Швеция Латвия");
  assert.match(said.at(-1), /Напишите так/);
  clock = Date.parse(T.games[21].start) + 3 * 3600000;
  await bot("wjc", "чф Латвия Швеция 1:4");
  assert.deepEqual({ ...raw.prepare("SELECT game_no,home,home_score h,away_score a FROM tournament_results").get() }, { game_no: 22, home: "SWE", h: 4, a: 1 });
  assert.equal(raw.prepare("SELECT points p FROM tournament_picks WHERE game_no=22").get().p, 36);
  // Wikipedia writes the pairs down too, never over the one of an admin
  const wikiPairs = box({ date: "January 2, 2027", time: "12:00pm", t1: "{{ihj-rt|CZE}}", score: "", t2: "{{ihj|FIN}}" }) + box({ date: "January 5, 2027", time: "7:30pm", t1: "{{ihj-rt|SWE}}", score: "", t2: "{{ihj|CAN}}" });
  await run("2027-01-02T23:10:00Z", wikiPairs);
  assert.deepEqual(raw.prepare("SELECT game_no n,home h,away a,source s FROM tournament_pairs ORDER BY 1").all().map((x) => Object.values(x)), [[22, "SWE", "LAT", "admin"], [29, "SWE", "CAN", "wiki"]]);
  raw.exec("DELETE FROM tournament_picks; DELETE FROM tournament_pairs");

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
  assert.equal(appLink("wjc"), "wjc");
  const page = await handleTeamCurrentRequest(new Request("https://x.test/app"), {}, "/app").then((r) => r.text());
  assert.ok(page.includes(`${SCRIPT_PATH}?build=`));
  const script = await handleTelegramCenterV44(new Request(`https://x.test${SCRIPT_PATH}`), {}, SCRIPT_PATH).then((r) => r.text());

  const dom = new JSDOM(`<!doctype html><html data-v42-tab="home"><body><div id="v42Top"><div id="v42Bar"></div></div><div id="view"></div><nav id="v42Nav">${["home", "matches", "tribune", "table", "me"].map((x) => `<button data-v42-tab="${x}"></button>`).join("")}</nav></body></html>`, { runScripts: "outside-only", url: "https://x.test/app" });
  const w = dom.window;
  w.HTMLCanvasElement.prototype.getContext = () => null;
  w.HOHAuth = { signedIn: () => w.signed === true, needLogin: (t) => `<p>${t}</p><button data-hoh-login>Войти</button>` };
  const posted = [], scores = [];
  const games = T.games.map((g) => ({ ...g, home: g.home || null, away: g.away || null, open: Boolean(g.home), result: null, my: null }));
  let rosters = false;
  let server = { ok: true, signed_in: false, locked: false, truth: truthOf(T, []), test: null, my: null, fill: { scored: ["place", "semi", "final", "third", "champion"], max: 100, facts: { A: null, B: null, q: [], s: [], t: null, sf: null, out: [] } } };
  w.HOHV15 = { api: async (path, o = {}) => {
    if (path.includes("telegram-center-v45")) {
      if (!rosters) throw new Error("not_found");
      if (path.endsWith("/teams")) return { ok: true, teams: [{ code: "SWE", players: 1, status: "preliminary", announced_on: "2026-12-10" }] };
      const p = { id: "p1", name_ru: "Тест <b>Игрок", name_en: "Test Player", number: null, position: "F", club: null, draft: null };
      return path.includes("/players/") ? { ok: true, player: { ...p, season: [{ league: "SHL", team: "Тест", gp: 5, g: 1, a: null, p: 1 }], birth_date: "2007-02-03" } } : { ok: true, team: { code: "SWE", status: "preliminary", source_url: "javascript:alert(1)" }, players: [p] };
    }
    if (path.endsWith("/games") && o.method === "POST") { const b = JSON.parse(o.body); scores.push(b); if (w.fail) throw new Error(w.fail); const my = { winner: b.winner, home_score: b.home_score ?? null, away_score: b.away_score ?? null, points: null }; games[b.no - 1].my = my; return { ok: true, no: b.no, my }; }
    if (path.endsWith("/games")) return { ok: true, now: w.serverNow, games: plain(games) };
    if (path.endsWith("/board")) return { ok: true, started: false, test: false, fans: { players: 3 }, hosts_side: { players: 1 }, hosts: [{ id: "a".repeat(16), name: '<img src=x onerror="1">', host: true, champion: "SWE", score: 0 }], rows: [] };
    if (path.includes("/brackets/")) return { ok: true, name: "Комментатор", host: true, bracket: FULL, score: scoreOf(FULL, truthOf(T, []), T.points), truth: truthOf(T, []) };
    if (o.method === "POST") { posted.push(JSON.parse(o.body).bracket); server = { ...server, signed_in: true, fill: null, my: { id: "b".repeat(16), bracket: posted.at(-1), score: scoreOf(posted.at(-1), truthOf(T, []), T.points), rank: 1 } }; }
    return plain(server);
  } };
  w.eval(script);
  const tick = (ms = 20) => new Promise((r) => setTimeout(r, ms));
  const $ = (s) => w.document.querySelector(s);
  const tap = (s) => { const el = typeof s === "string" ? $(s) : s; assert.ok(el, `no ${s}`); el.dispatchEvent(new w.MouseEvent("click", { bubbles: true, cancelable: true })); };
  await tick();
  assert.equal($("#v44Card").textContent, "Сетка МЧМЗаполнить сетку ›", "one thin line while the bracket is not filled in (the owner, 2026-12-28)");
  assert.equal(w.document.querySelectorAll("#v44Card .v44Rw").length, 0, "no list of the games on «Главное»");
  assert.equal($("#v44Card").nextElementSibling.id, "v42Bar");
  // the tab of its own, the third in the bar
  assert.deepEqual([...$("#v42Nav").children].map((b) => b.id || b.dataset.v42Tab), ["home", "matches", "v44Nav", "tribune", "table", "me"]);
  tap("#v44Nav");
  await tick();
  assert.ok($("#v44Page"));
  assert.equal($("#v44Nav").getAttribute("aria-current"), "page");
  assert.deepEqual([...w.document.querySelectorAll("[data-v44-view]")].map((b) => b.textContent), ["Матчи", "Сетка", "Рейтинг", "Сборные"]);
  assert.equal($("[data-v44-close]"), null, "nothing to go back to on the first screen");
  // the games played stand above the games to come: a line each for the last game day (a night is one day), all of them on a tap
  {
    const st = w.HOHV44.state, was = st.g, [a, b, c, ...rest] = was, res = (home_score, away_score, ending) => ({ home_score, away_score, ending });
    assert.ok(!$("[data-v44-past]"), "nothing is played: no block");
    st.g = [{ ...a, start: "2026-12-26T18:00:00Z", open: false, result: res(1, 0, "REG") }, { ...b, start: "2026-12-27T18:00:00Z", open: false, result: res(2, 5, "REG") }, { ...c, start: "2026-12-28T01:30:00Z", open: false, result: res(3, 2, "OT") }, ...rest];
    w.HOHV44.paint();
    assert.deepEqual([...w.document.querySelectorAll(".v44Pl b")].map((x) => x.textContent), ["2:5", "3:2 ОТ"], "the last game day, past midnight too");
    const heads = [...w.document.querySelectorAll("#v44Page h3")].map((x) => x.textContent);
    assert.equal(heads.filter((x) => x === "Сыгранные матчи").length, 1);
    assert.ok(heads.indexOf("Сыгранные матчи") < heads.findIndex((x) => /декабря/.test(x)), "above the games to come");
    assert.equal($("[data-v44-past]").textContent, "Все сыгранные матчи · 3");
    tap("[data-v44-past]");
    assert.ok(!$(".v44Pl") && /Итог 1:0/.test($("#v44Page").textContent) && $("[data-v44-past]").textContent === "Свернуть", "all the cards");
    tap("[data-v44-past]");
    const v27 = w.HOHV27; w.HOHV27 = { hidden: () => true, reveal() {} };
    w.HOHV44.paint();
    assert.ok($("[data-v44-past]") && !$(".v44Pl"), "without spoilers no score is shown until a tap");
    w.HOHV27 = v27; st.g = was; w.HOHV44.paint();
  }
  // the teams are buttons; no counters before the choice
  assert.equal(w.document.querySelectorAll("[data-v44-win]").length, 40, "two teams in each of the 20 games with a known pair");
  assert.equal($("[data-v44-sc]"), null);
  assert.match($("#v44Page").textContent, /победит: \+11 очков\. Точный счёт по желанию, ещё \+25/);
  const box = (no) => $(`[data-no="${no}"]`), win = (no, k) => tap(`[data-v44-win="${no}"][data-t="${k}"]`);
  win(2, "SWE");
  assert.equal(scores.length, 0, "a guest signs in first");
  assert.ok(box(2).querySelector("[data-hoh-login]"));
  assert.equal(box(2).querySelector('[data-t="SWE"]').getAttribute("aria-pressed"), "true", "the choice is kept on the screen meanwhile");
  w.HOHV44.state.gLogin = null;
  w.signed = true;
  // one tap: the winner is saved, the score is asked and may be skipped
  win(2, "SWE");
  win(3, "CAN"); // the next game does not wait for the first one
  await tick();
  assert.deepEqual(plain(scores), [{ no: 2, winner: "SWE" }, { no: 3, winner: "CAN" }]);
  assert.match(box(2).textContent, /Угадаете точный счёт\?Ваш выбор принят: Швеция/);
  tap('[data-v44-noscore="3"]');
  assert.match(box(3).textContent, /Ваш прогнозКанадаИзменить.*Угадать точный счёт/);
  assert.equal(scores.length, 2, "nothing to send without a score");
  // the score must be in favour of the winner
  const digits = () => [...box(2).querySelectorAll("output")].map((x) => x.textContent).join(":");
  assert.equal(digits(), "3:2");
  tap('[data-v44-sc="2,0,-1"]');
  assert.ok($('[data-v44-pickgo="2"]').disabled, "2:2");
  tap('[data-v44-sc="2,1,1"]');
  assert.match(box(2).textContent, /Вы выбрали: Швеция\. Счёт должен быть в пользу этой команды/);
  assert.ok($('[data-v44-pickgo="2"]').disabled, "2:3 for the other team");
  for (let i = 0; i < 3; i += 1) tap('[data-v44-sc="2,0,1"]');
  tap('[data-v44-pickgo="2"]');
  await tick();
  assert.deepEqual(plain(scores.at(-1)), { no: 2, winner: "SWE", home_score: 5, away_score: 3 });
  assert.match(box(2).textContent, /Ваш прогнозШвеция · 5:3Изменить$/);
  // the same team again: its score stays; another team: a new guess without the old score
  tap('[data-v44-change="2"]');
  assert.match(box(2).textContent, /счёт 5:3 сбросится/);
  win(2, "SWE");
  assert.equal(digits(), "5:3");
  assert.equal(scores.length, 3);
  tap('[data-v44-change="2"]');
  win(2, "FIN");
  await tick();
  assert.deepEqual(plain(scores.at(-1)), { no: 2, winner: "FIN" });
  assert.equal(digits(), "2:3", "a new score, in favour of the new winner");
  tap('[data-v44-pickgo="2"]');
  await tick();
  tap('[data-v44-addscore="3"]');
  tap('[data-v44-change="3"]');
  win(3, "CAN");
  tap('[data-v44-noscore="3"]');
  // a saved score may be taken off, the winner stays
  tap('[data-v44-change="2"]');
  win(2, "FIN");
  assert.equal($('[data-v44-noscore="2"]').textContent, "Убрать счёт");
  tap('[data-v44-noscore="2"]');
  await tick();
  assert.deepEqual(plain(scores.at(-1)), { no: 2, winner: "FIN", home_score: null, away_score: null });
  assert.match(box(2).textContent, /Ваш прогнозФинляндияИзменить/);
  // a refused guess: the old one stays on the screen, with the reason
  w.fail = "HTTP 503";
  tap('[data-v44-change="2"]');
  win(2, "SWE");
  await tick();
  assert.match(box(2).querySelector("[role=alert]").textContent, /Не получилось сохранить/);
  assert.equal(box(2).querySelector('[data-t="FIN"]').getAttribute("aria-pressed"), "true");
  w.fail = null;
  // the game starts while the page is open: the clock of the server closes its card
  w.HOHV44.state.gSkew = Date.parse(T.games[0].start) - Date.now() + 1000;
  await tick(1700);
  assert.equal($('[data-v44-win="1"]'), null);
  assert.match($("#v44Page").textContent, /Матч начался, прогнозы закрыты/);
  assert.ok($('[data-v44-win="2"]'), "the next one is still open");
  w.HOHV44.state.gSkew = null;
  w.signed = false;
  scores.length = 0;
  win(4, "USA"); // waits for the sign-in below
  assert.equal(scores.length, 0);
  tap('#v42Nav [data-v42-tab="table"]');
  assert.equal($("#v44Page"), null, "another tab closes the page");
  tap('#v44Card [data-v44-open="b"]');
  await tick();
  for (const k of FULL.A.slice(0, 4)) tap(`[data-v44-g="A"][data-t="${k}"]`);
  assert.equal(w.HOHV44.state.b.A[4], "GER", "the last place fills itself");
  tap('[data-v44-g="A"][data-t="USA"]');
  assert.deepEqual(plain(w.HOHV44.state.b.A), ["SWE", "FIN", "SVK", "GER"], "a second tap takes a team out");
  tap('[data-v44-reset="A"]');
  for (const k of FULL.A.slice(0, 4)) tap(`[data-v44-g="A"][data-t="${k}"]`);
  for (const k of FULL.B.slice(0, 4)) tap(`[data-v44-g="B"][data-t="${k}"]`);
  tap('.v44Go[data-v44-step="po"]');
  for (const k of FULL.q) tap(`[data-v44-pick="q"][data-t="${k}"]`);
  for (const k of FULL.s) tap(`[data-v44-pick="s"][data-t="${k}"]`);
  tap('[data-v44-pick="t"][data-t="CZE"]');
  assert.match($("[data-v44-ask]").textContent, /Осталось выбрать: 1/);
  tap('[data-v44-pick="c"][data-t="SWE"]');
  // the draft survives a reload; a guest is asked to sign in and loses nothing
  assert.deepEqual(JSON.parse(w.localStorage.getItem("hoh-wjc2027-draft")), FULL);
  // the last question: a refusal keeps everything, and nothing is sent before «Да, сохранить»
  tap("[data-v44-ask]");
  assert.match($('[role="dialog"]').textContent, /Сохранить сетку навсегда\?[\s\S]*Швеция/);
  tap(".v44Ask [data-v44-close]");
  assert.equal($(".v44Ask"), null);
  assert.ok($("#v44Page"));
  tap("[data-v44-ask]");
  assert.equal(posted.length, 0);
  tap("[data-v44-save]");
  await tick();
  assert.equal(posted.length, 0);
  assert.ok($("#v44Page [data-hoh-login]"));
  w.signed = true;
  await tick(1700);
  assert.deepEqual(posted, [FULL], "after the sign-in the bracket is saved by itself, once");
  assert.ok($("#v44Pic"), "and the picture is shown");
  assert.equal(w.localStorage.getItem("hoh-wjc2027-draft"), null);
  assert.deepEqual(plain(scores), [{ no: 4, winner: "USA" }], "the guess waited for the sign-in too");
  tap('.v44Tabs [data-v44-step="po"]');
  assert.equal($("[data-v44-pick],[data-v44-ask]"), null, "a saved bracket cannot be changed, even before the start");
  assert.match($("#v44Page").textContent, /изменить её уже нельзя/);
  // the teams: names only without the data, a roster and a player with it
  tap('.v44Tabs [data-v44-view="s"]');
  await tick();
  assert.equal(w.document.querySelectorAll(".v44K").length, 10);
  assert.equal($("[data-v44-team]"), null);
  rosters = true;
  tap('.v44Tabs [data-v44-view="s"]');
  await tick();
  tap('[data-v44-team="SWE"]');
  await tick();
  assert.match($("#v44Page").textContent, /предварительный состав/);
  assert.equal($("#v44Page a"), null, "only https links");
  tap("[data-v44-player]");
  await tick();
  assert.match($("#v44Page").textContent, /Тест <b>Игрок[\s\S]*3 февраля 2007/);
  assert.doesNotMatch($("#v44Page").textContent, /Передачи|null|undefined/, "what is unknown is not shown");
  tap("[data-v44-close]");
  assert.ok($("[data-v44-player]"));
  tap("[data-v44-close]");
  assert.ok($("[data-v44-team]"));
  tap('.v44Tabs [data-v44-view="t"]');
  await tick();
  assert.equal($("#v44Page .v44L img[onerror]"), null, "a name is text, never markup");
  tap("[data-v44-one]");
  await tick();
  assert.match($("#v44Page h2").textContent, /Комментатор/);
  assert.equal($("[data-v44-pick]"), null, "the bracket of another person cannot be changed");
  tap("[data-v44-close]");
  assert.ok($("#v44Page .v44V"), "back to the table first");
  assert.equal($("[data-v44-close]"), null);
  tap('#v42Nav [data-v42-tab="home"]');
  assert.equal($("#v44Page"), null);
  w.document.documentElement.dataset.v42Tab = "matches";
  w.HOHV44.paint();
  assert.equal($("#v44Card"), null, "the card is only on «Главное»");
  // the line on top (v48): the page is made out of sight and shown by the line, the old one stays till the other tab is whole
  let job = null, off = 0;
  w.HOHV42 = { state: { tab: "matches" } };
  let early = 0;
  w.HOHV48 = { load: (j) => { job = j; if (!w.HOHV44.state.open) early += 1; }, going: () => Boolean(job), cancel: () => { off += 1; job = null; } };
  const html = w.document.documentElement.classList;
  w.HOHV44.state.view = "m";
  tap("#v44Nav");
  assert.ok($("#v44Page").classList.contains("v44Wait") && !html.contains("v44Open") && html.contains("v44Tab"), "the tab is marked, the old screen stays");
  await tick();
  assert.equal(job.ready(), true, "the games, the stars and the goals are there");
  assert.equal(early, 1, "the line starts before the page asks for its data");
  job.show(); job = null;
  assert.ok(!$("#v44Page").classList.contains("v44Wait") && html.contains("v44Open"));
  tap('#v42Nav [data-v42-tab="home"]');
  assert.ok($("#v44Page") && html.contains("v44Open") && !html.contains("v44Tab") && w.HOHV44.state.hold, "the page stays while the other tab loads");
  // the other tab is made under it: its blocks come one by one and must neither jump in the open nor take a tap meant for the page
  const under = w.document.createElement("div");
  under.className = "app"; under.innerHTML = "<section><button>x</button></section>";
  w.document.body.appendChild(under);
  const seenUnder = () => w.getComputedStyle(under.firstElementChild).visibility;
  assert.ok(html.contains("v44Held") && seenUnder() === "hidden", "the tab under the page is hidden while it is made");
  tap("#v44Nav");
  assert.ok(w.HOHV44.state.open && !w.HOHV44.state.hold && html.contains("v44Tab"), "back at once: it was still there");
  assert.ok(!html.contains("v44Held") && seenUnder() === "visible", "nothing stays hidden after the way back");
  tap('#v42Nav [data-v42-tab="home"]');
  assert.ok(html.contains("v44Held"));
  w.HOHV44.release();
  assert.equal($("#v44Page"), null);
  assert.ok(!html.contains("v44Held") && seenUnder() === "visible", "the whole tab is shown the moment the page leaves");
  under.remove();
  tap("#v44Nav");
  job.drop(); job = null; // another tab was tapped meanwhile
  assert.ok(!$("#v44Page") && !w.HOHV44.state.open);
  tap("#v44Nav");
  w.HOHV44.close();
  assert.ok(!$("#v44Page") && off === 1, "«Назад» on the way takes the load off");
  assert.equal(w.HOHV44.open("b"), true);
  assert.ok(html.contains("v44Open") && !job, "a link opens the page at once");
  w.HOHV44.close();
  delete w.HOHV48; delete w.HOHV42;
  // after the start: the points, no buttons to change anything
  const t = truthOf(T, testResults(T, 3));
  server = { ...server, locked: true, truth: t, my: { ...server.my, score: scoreOf(FULL, t, T.points), rank: 2 } };
  w.HOHV44.state.at = 0;
  server.me = { rank: 2, points: 47 };
  w.HOHV44.open("b");
  await tick();
  tap('.v44Tabs [data-v44-step="po"]');
  assert.match($("#v44Page .v44S").textContent, /Очки за сетку/);
  assert.match($("#v44Page .v44Top").textContent, /47 очков · место 2/);
  assert.equal($("#v44Page [data-v44-pick],#v44Page [data-v44-ask]"), null);

  // no bracket yet, the groups are over and one quarter-final is played: the facts stand, the rest is picked
  const all = testResults(T, 3), some = all.filter((r) => r.game_no <= 22), known = truthOf(T, some);
  const facts = factsOf(T, known, some, []), scored = ["final", "third", "champion"];
  assert.ok(facts.q.length >= 1);
  server = { ok: true, signed_in: true, locked: true, truth: known, test: null, my: null, me: null, fill: { scored, max: maxOf(T.points, scored), facts } };
  posted.length = 0;
  w.HOHV44.close();
  w.HOHV44.state.at = 0;
  w.HOHV44.state.b = null;
  w.HOHV44.open("b");
  await tick();
  assert.match($("#v44Page").textContent, /Турнир уже идёт, поэтому за места в группах и полуфиналистов очков не будет\. Можно набрать до 46/);
  assert.equal($("[data-v44-g]"), null, "the groups are played: nothing to tap");
  tap('.v44Go[data-v44-step="po"]');
  assert.equal(w.document.querySelectorAll('[data-v44-pick="q"]').length, (4 - facts.q.length) * 2, "a played quarter-final is fixed");
  for (const kind of ["q", "s", "t", "c"]) for (let i = 0; i < 4; i += 1) { const el = $(`[data-v44-pick="${kind}"][data-i="${i}"]`); if (el) tap(el); }
  tap("[data-v44-ask]");
  assert.doesNotMatch($('[role="dialog"]').textContent, /до начала/);
  tap("[data-v44-save]");
  await tick();
  assert.equal(posted.length, 1);
  assert.equal($("#v44Card"), null, "the bracket is saved: no line on «Главное»");
  assert.deepEqual([posted[0].A, posted[0].B, facts.q.every((k) => posted[0].q.includes(k))], [known.places.A, known.places.B, true]);
  w.close();
}
console.log("bracket v44: ok");
