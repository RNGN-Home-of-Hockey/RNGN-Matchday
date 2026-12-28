// Who commentates a game (telegram-center-v55-hosts*.js): the sheet, the replacements, the profiles, the line on the cards.
import assert from "node:assert/strict";
import fs from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { JSDOM } from "jsdom";
import { cleanName, commentatorsPayload, namesFor, nextKept, parseCsv, profileFinder, readSheet, sheetUrl, syncCommentators } from "../cloudflare-worker/src/telegram-center-v55-hosts-data.js";
import { SCRIPT_PATH, handleTelegramCenterV55, runCommentators } from "../cloudflare-worker/src/telegram-center-v55-hosts.js";

const HEAD = '" ","Время","Лига","Дома","На выезде","Комментатор 1","Комментатор 2"';
const csv = (...rows) => [HEAD, ...rows.map((r) => r.split(";").map((x) => `"${x}"`).join(","))].join("\n");
const at = (s) => Date.parse(s);

// ---- the sheet --------------------------------------------------------------------------------------------------------------------------------
{
  assert.deepEqual(parseCsv('"a ""b""","c,d"\r\n"",""'), [['a "b"', "c,d"], ["", ""]]);
  const rows = readSheet(csv("28.12.2026;3:00;НХЛ;Нью-Йорк Рейнджерс;Нью-Йорк Айлендерз;Иван Петров;", "28.12.2026;04:30;МЧМ;Германия;Финляндия;Семён Иванов;Иван Петров",
    "02.01.2027;21:00;МЧМ;1/4 ФИНАЛА;1/4 ФИНАЛА;Иван Петров;", "28.12.2026;3:00;КХЛ;Спартак;ЦСКА;Иван Петров;", "28.12.2026;3:00;НХЛ;Неизвестные;Даллас Старз;Иван Петров;", ";;НХЛ;Даллас Старз;Бостон Брюинз;Иван Петров;"));
  assert.deepEqual(rows.map((r) => [r.league, r.pair, new Date(r.at).toISOString(), r.names]), [
    ["НХЛ", "NYI-NYR", "2026-12-28T00:00:00.000Z", ["Иван Петров"]],
    ["МЧМ", "FIN-GER", "2026-12-28T01:30:00.000Z", ["Семён Иванов", "Иван Петров"]],
    ["МЧМ", null, "2027-01-02T18:00:00.000Z", ["Иван Петров"]],
  ]);
  assert.equal(readSheet('" ","Время","Лига","Дома","На выезде","Ключ потока","Комментатор 2"\n"28.12.2026","3:00","НХЛ","Даллас Старз","Бостон Брюинз","x","y"'), null, "a moved column is never shown as a name");
  assert.equal(readSheet("<html>sign in</html>"), null);
  for (const bad of ["", "СТУДИЯ", "?", "нет", "Иван Петров +7 900 000-00-00", "Иван", "иван петров", "live_abcd-1234", "https://x.test"]) assert.equal(cleanName(bad), null, bad);
  assert.deepEqual(["  Анна-Мария  О'Нил ", "Семён Иванов"].map(cleanName), ["Анна-Мария О'Нил", "Семён Иванов"]);
}

// ---- which row belongs to which game -----------------------------------------------------------------------------------------------------------
{
  const row = (pair, t, names, league = "НХЛ") => ({ league, pair, at: at(t), names });
  const game = { league: "НХЛ", start: at("2026-12-28T00:00:00Z"), home: "DAL", away: "BOS" };
  assert.deepEqual(namesFor([row("BOS-DAL", "2026-12-28T00:30:00Z", ["А Б"])], game), ["А Б"], "a start moved by half an hour");
  assert.deepEqual(namesFor([row("BOS-DAL", "2026-12-29T00:00:00Z", ["А Б"])], game), [], "the next day is another game");
  assert.deepEqual(namesFor([row("BOS-CHI", "2026-12-28T00:00:00Z", ["А Б"])], game), []);
  assert.deepEqual(namesFor([row("BOS-DAL", "2026-12-28T00:00:00Z", ["А Б"], "МЧМ")], game), []);
  assert.deepEqual(namesFor([row("BOS-DAL", "2026-12-28T00:00:00Z", ["А Б"]), row("BOS-DAL", "2026-12-28T00:00:00Z", ["В Г"])], game), [], "two different answers: nobody");
  assert.deepEqual(namesFor([], game), []);
  const quarter = { league: "МЧМ", start: at("2027-01-02T18:00:00Z"), home: null, away: null }, stage = row(null, "2027-01-02T18:00:00Z", ["А Б"], "МЧМ");
  assert.deepEqual(namesFor([stage], quarter), ["А Б"]);
  assert.deepEqual(namesFor([stage], { ...quarter, home: "SWE", away: "CZE" }), ["А Б"], "the pair is known, the sheet still says 1/4");
  assert.deepEqual(namesFor([stage], { ...quarter, start: at("2027-01-02T20:30:00Z") }), [], "without the teams only the exact start");
}

// ---- the profiles: only the whole name, only one person ------------------------------------------------------------------------------------------
{
  const find = profileFinder([{ public_id: "a", display_name: "Семен Иванов", full_name: "Иванов Семён" }, { public_id: "b", display_name: "Иванов", full_name: "Пётр Иванов" },
    { public_id: "c", display_name: "Олег Котов", full_name: "Олег Котов" }, { public_id: "d", display_name: "Олег Котов", full_name: "Олег Котов" }]);
  assert.deepEqual(["Семён Иванов", "Пётр Иванов", "Павел Иванов", "Сёма Иванов", "Олег Котов"].map(find), ["a", "b", null, null, null]);
}

// ---- the setting: only a Google sheet, only the columns we need -----------------------------------------------------------------------------------
const SHEET = "https://docs.google.com/spreadsheets/d/TEST_TEST_TEST_TEST_1/edit?gid=5#gid=5";
{
  const url = new URL(sheetUrl(SHEET));
  assert.equal(url.searchParams.get("tq"), "select A,C,E,F,G,H,I where E='МЧМ' or E='НХЛ'", "the columns with keys, links and notes are never asked for");
  assert.equal(url.searchParams.get("gid"), "5");
  for (const bad of ["", undefined, "https://x.test/spreadsheets/d/TEST_TEST_TEST_TEST_1/edit#gid=5", "http://docs.google.com/spreadsheets/d/TEST_TEST_TEST_TEST_1/edit#gid=5"]) assert.equal(sheetUrl(bad), null);
}

// ---- the whole way: the sheet → the app -----------------------------------------------------------------------------------------------------------
const migration = (file) => fs.readFileSync(new URL(`../migrations/${file}`, import.meta.url), "utf8");
const raw = new DatabaseSync(":memory:");
raw.exec("PRAGMA foreign_keys=OFF");
raw.exec(migration("0001_hoh_data_core.sql").match(/CREATE TABLE IF NOT EXISTS telegram_users \([\s\S]*?\n\);/)[0]);
for (const f of ["0010_data_core_meta.sql", "0055_hosts_questions.sql", "0062_tournament_brackets.sql", "0065_host_profiles.sql", "0070_host_talks.sql"]) raw.exec(migration(f));
raw.exec("CREATE TABLE games(game_pk INTEGER PRIMARY KEY, scheduled_start_utc TEXT, home_tri TEXT, away_tri TEXT); INSERT INTO games VALUES(2026020560,'2026-12-28T00:00:00Z','DAL','BOS'),(2026020561,'2026-12-28T00:00:00Z','CHI','STL')");
const stmt = (sql, args = []) => ({
  bind: (...a) => stmt(sql, a),
  all: async () => ({ results: raw.prepare(sql).all(...args) }),
  first: async () => raw.prepare(sql).get(...args) || null,
  run: async () => ({ meta: { changes: Number(raw.prepare(sql).run(...args).changes) } }),
});
const env = { DB: { prepare: (s) => stmt(s), batch: async (l) => { for (const s of l) await s.run(); return []; } }, COMMENTATORS_SHEET: SHEET };
const now = at("2026-12-27T12:00:00Z");
const sheet = (text, status = 200) => async () => new Response(text, { status });
const api = async () => (await handleTelegramCenterV55(new Request("https://x.test/api/telegram-center-v55/commentators"), env, "/api/telegram-center-v55/commentators")).json();
const DAL = "28.12.2026;3:00;НХЛ;Даллас Старз;Бостон Брюинз;";
{
  assert.deepEqual(await api(), { ok: true, games: {} }, "nothing is read yet");
  let asked = 0;
  assert.equal((await runCommentators({ DB: env.DB }, { now, load: async () => { asked += 1; } })).skipped, true);
  assert.equal(asked, 0, "no setting: the sheet is not asked");
  await runCommentators(env, { now, load: sheet(csv(`${DAL}Иван Петров;`, "28.12.2026;3:00;НХЛ;Чикаго Блэкхокс;Сент-Луис Блюз;;", "28.12.2026;04:30;МЧМ;Германия;Финляндия;Семён Иванов;")) });
  assert.deepEqual(await api(), { ok: true, games: { "nhl:2026020560": [{ name: "Иван Петров", host: null }], "wjc:8": [{ name: "Семён Иванов", host: null }] } }, "a game without a name is not in the answer");
  // the commentator is replaced at the last minute
  await runCommentators(env, { now, load: sheet(csv(`${DAL}Олег Котов;Иван Петров`)) });
  assert.deepEqual((await api()).games, { "nhl:2026020560": [{ name: "Олег Котов", host: null }, { name: "Иван Петров", host: null }] }, "replaced, and the emptied game has no name");
  // the sheet does not answer, is empty or closed: the names stay
  for (const load of [sheet("", 200), sheet(HEAD), sheet("<html>", 200), sheet("no", 403), async () => { throw new Error("offline"); }]) await assert.rejects(runCommentators(env, { now, load }));
  assert.equal((await api()).games["nhl:2026020560"].length, 2);
  // a profile
  raw.exec(`INSERT INTO telegram_users(telegram_user_id,first_name) VALUES(987654,'О'); INSERT INTO app_hosts(telegram_user_id,display_name,active) VALUES(987654,'Олег Котов',1);
    INSERT INTO host_profiles(telegram_user_id,full_name,phone,status,consent_at) VALUES(987654,'Олег Котов','+70000000000','approved','2026-12-01'); INSERT INTO host_settings(telegram_user_id,public_id) VALUES(987654,'abcdef0123456789')`);
  assert.equal((await api()).games["nhl:2026020560"][0].host, "abcdef0123456789");
  assert.ok(!/987654|7000000/.test(JSON.stringify(await commentatorsPayload(env.DB))), "no Telegram id, no phone");
  raw.exec("UPDATE app_hosts SET active=0");
  assert.equal((await api()).games["nhl:2026020560"][0].host, null, "a hidden commentator: the name without a profile");
  // a played game keeps its names for two weeks
  const kept = { "nhl:1": { at: now - 5 * 86400000, names: ["А Б"] }, "nhl:2": { at: now - 20 * 86400000, names: ["А Б"] } };
  assert.deepEqual(Object.keys(nextKept(kept, [], [], now)), ["nhl:1"]);
  // the log never has the address of the sheet
  await syncCommentators(env, { now, load: sheet("no", 403) }).catch((e) => assert.ok(!e.message.includes("TEST_TEST")));
}

// ---- the screen -------------------------------------------------------------------------------------------------------------------------------------
{
  const script = await (await handleTelegramCenterV55(new Request(`https://x.test${SCRIPT_PATH}`), {}, SCRIPT_PATH)).text();
  const dom = new JSDOM('<!doctype html><html><body><main id="view"><article class="v19Broadcast" data-v19-game="1"></article></main><div id="v44Page"><div class="v55" data-v55="wjc:7"></div><div class="v55" data-v55="wjc:8"></div></div></body></html>', { runScripts: "outside-only", url: "https://x.test/app" });
  const w = dom.window, $ = (s) => w.document.querySelector(s), tick = () => new Promise((r) => setTimeout(r, 20)), opened = [];
  let games = { "nhl:1": [{ name: "Иван Петров", host: "h1" }], "wjc:7": [{ name: "Олег <b>", host: "h1" }, { name: "Семён Иванов", host: null }], "nhl:5": [{ name: "Иван Петров", host: null }] };
  w.HOHV15 = { api: async () => ({ ok: true, games }) };
  w.HOHV52 = { open: (id) => opened.push(id) };
  w.eval(script);
  await tick();
  assert.equal($('[data-v55="wjc:7"]').textContent, "Олег <b>, Семён Иванов");
  assert.equal($('[data-v55="wjc:7"]').getAttribute("aria-label"), "Комментируют: Олег <b>, Семён Иванов");
  assert.equal($('[data-v55="wjc:8"]').innerHTML, "", "no commentator: nothing at all");
  assert.equal($(".v19Broadcast .v55").textContent, "Иван Петров");
  assert.equal($(".v19Broadcast button"), null, "the whole card is a link already");
  $("[data-v55-host]").dispatchEvent(new w.MouseEvent("click", { bubbles: true, cancelable: true }));
  assert.deepEqual(opened, ["h1"]);
  assert.ok(w.document.documentElement.classList.contains("v55Over"));
  // a card drawn later is filled without another request
  $("#view").insertAdjacentHTML("beforeend", '<div data-v55="nhl:5"></div>');
  await tick();
  assert.equal($('[data-v55="nhl:5"]').textContent, "Иван Петров");
  // on «Главное» the name stands next to «Кто победит?»: it says who this is (the owner, 2026-12-28)
  $("#view").insertAdjacentHTML("beforeend", '<div id="one" data-v55="nhl:5" data-word="1"></div><div id="two" data-v55="wjc:7" data-word="1"></div>');
  await tick();
  assert.equal($("#one").textContent, "Комментатор: Иван Петров");
  assert.ok($("#one svg"), "with the microphone");
  assert.match($("#two").textContent, /^Комментаторы: Олег/);
  games = {};
  await w.HOHV55.load();
  assert.equal($('[data-v55="wjc:7"]').innerHTML, "", "the name was taken away");
  w.close();
}
console.log("commentators v55: ok");
