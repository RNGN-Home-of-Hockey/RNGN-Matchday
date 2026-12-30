// v44: the goals of the last game day of МЧМ (the owner, 2026-12-27). The reader of Wikipedia, the day, the API and the 🔥 on SQLite with
// the tables of the real migrations, the feed on the page in jsdom. The names and the scores here are invented for the test.
import assert from "node:assert/strict";
import fs from "node:fs";
import { createHmac } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { JSDOM } from "jsdom";
import { TOURNAMENT as T, parseWiki, truthOf } from "../cloudflare-worker/src/telegram-center-v44-bracket-data.js";
import { SCRIPT_PATH, handleTelegramCenterV44, runBracketResults } from "../cloudflare-worker/src/telegram-center-v44-bracket.js";
import { cleanClips, cleanGames, clipFor, dayTitle, fillGoals, lastDay, nameFinder, parseGoalKey, readGoals } from "../cloudflare-worker/src/telegram-center-v44-goals.js";
import { handleTelegramCenterV43 } from "../cloudflare-worker/src/telegram-center-v43-votes.js";
import { homeScreenApp } from "../cloudflare-worker/src/telegram-center-v27-home-ui.js";
import { votesApp } from "../cloudflare-worker/src/telegram-center-v43-votes-ui.js";

const plain = (v) => JSON.parse(JSON.stringify(v));
const row = (o) => ({ home: "SWE", away: "FIN", home_score: 0, away_score: 0, ending: "REG", ...o });

// ---- 1) reading a box ----------------------------------------------------------------------------------------------------------------
{
  const one = "[[Adam Ek (ice hockey)|Ek]] ([[Bo Dahl]], [[Carl Lind|Lind]]) (PP2) – 05:10 / Ek (Lind, EN) – 59:30<ref>x</ref>";
  const two = "19:59 – [[Ilmo Aho|Aho]] / 20:00 — I. Aho (''unknown'', SH)".replace("''unknown'', ", "");
  const goals = readGoals(row({ home_score: 2, away_score: 2 }), "SWE", "FIN", one, two);
  assert.deepEqual(goals.map((g) => [g.n, g.team, g.second, g.scorer, g.assists, g.tag, `${g.home_score}:${g.away_score}`]), [
    [1, "SWE", 310, "Adam Ek", ["Bo Dahl", "Carl Lind"], "PP", "1:0"],
    [2, "FIN", 1199, "Ilmo Aho", [], null, "1:1"],
    [3, "FIN", 1200, "I. Aho", [], "SH", "1:2"],
    [4, "SWE", 3570, "Adam Ek", ["Carl Lind"], "EN", "2:2"],
  ]);
  // the box has the guests first: the score still follows the schedule
  assert.deepEqual(readGoals(row({ home_score: 1, away_score: 0 }), "FIN", "SWE", "", "Ek – 01:00").map((g) => [g.team, g.home_score, g.away_score]), [["SWE", 1, 0]]);
  // never half of a game, and nothing made up
  assert.equal(readGoals(row({ home_score: 2 }), "SWE", "FIN", "Ek – 01:00", ""), null);
  assert.equal(readGoals(row({ home_score: 1 }), "SWE", "FIN", "", ""), null);
  // the winning shot of a shootout is in the score only; an overtime goal is a goal
  assert.equal(readGoals(row({ home_score: 2, away_score: 1, ending: "SO" }), "SWE", "FIN", "Ek – 01:00", "Aho – 02:00").length, 2);
  assert.equal(readGoals(row({ home_score: 1, away_score: 0, ending: "OT" }), "SWE", "FIN", "Ek – 61:05", "")[0].second, 3665);
  const ru = nameFinder([{ team: "NOR", name_en: "Tor Elis Viking Hansson", name_ru: "Ханссон" }, { team: "NOR", name_en: "Bø Ås", name_ru: "Б. Ос" }, { team: "NOR", name_en: "Per Ås", name_ru: "П. Ос" }]);
  assert.deepEqual([ru("NOR", "Tor Elis Hansson"), ru("NOR", "Ås"), ru("NOR", "P. As"), ru("SWE", "Hansson")], ["Ханссон", null, "П. Ос", null], "two players fit: no guess");
}

// ---- 2) the game day --------------------------------------------------------------------------------------------------------------------
const played = (from, to) => T.games.slice(from - 1, to).map((g) => ({ game_no: g.no, home: g.home, away: g.away, home_score: 1, away_score: 0, ending: "REG" }));
{
  const at = (s) => Date.parse(s), DAY = "2026-12-26";
  assert.deepEqual(T.games.filter((g) => at(g.start) < at("2026-12-27T10:00:00Z")).map((g) => g.no), [1, 2, 3, 4], "the night in Moscow is one game day");
  assert.equal(lastDay([], at("2026-12-26T19:00:00Z")), null);
  assert.equal(lastDay(played(1, 3), at("2026-12-27T01:00:00Z")), null, "the night is not over");
  assert.equal(lastDay(played(1, 4), at("2026-12-27T03:30:00Z")), DAY);
  assert.equal(lastDay(played(1, 3), Date.parse(T.games[3].start) + 6 * 3600000), DAY, "one result is late: the rest is shown");
  assert.equal(lastDay(played(1, 6), at("2026-12-28T00:30:00Z")), DAY, "midnight in Moscow in the middle of the next night changes nothing");
  assert.equal(dayTitle(DAY, at("2026-12-27T04:00:00Z")), "Голы вчера");
  assert.equal(dayTitle(DAY, at("2026-12-28T07:59:59Z")), "Голы вчера");
  assert.equal(dayTitle(DAY, at("2026-12-28T08:00:00Z")), "Голы · 26 декабря");
  // a day without games: the goals of the last one stay, under their date
  const days = [...new Set(T.games.map((g) => new Date(at(g.start) - 8 * 3600000).toISOString().slice(0, 10)))];
  const gap = days.find((d, i) => days[i + 1] && at(days[i + 1]) - at(d) > 86400000);
  assert.ok(gap, "the schedule has days of rest");
  const until = T.games.filter((g) => new Date(at(g.start) - 8 * 3600000).toISOString().slice(0, 10) <= gap).length, rest = at(`${gap}T20:00:00Z`) + 86400000;
  assert.equal(lastDay(played(1, until), rest + 86400000 / 2), gap);
  assert.match(dayTitle(gap, rest + 86400000), /^Голы · \d+ (декабря|января)$/);
}

// ---- the video of a goal: by the second, else by the score after it ------------------------------------------------------------------------
{
  const game = { home: "USA", away: "SVK", start: "2026-12-28T20:30:00Z" };
  const clip = (o) => ({ day: "20261228", teams: ["SVK", "USA"], team: "SVK", second: 116, score: [1, 0], file: "20261228/svk-usa/a.mp4?v=1", ...o });
  const goal = { team: "SVK", second: 356, home_score: 0, away_score: 1 };
  assert.equal(clipFor(cleanClips({ clips: [clip()] }), game, goal)?.second, 116, "Wikipedia has another time: the score finds the clip");
  assert.equal(clipFor(cleanClips({ clips: [clip(), clip({ second: 356, score: [2, 0] })] }), game, goal).second, 356, "the exact second comes first");
  assert.equal(clipFor(cleanClips({ clips: [clip({ score: [2, 0] })] }), game, goal), null, "another goal is never taken");
  assert.equal(clipFor(cleanClips({ clips: [clip({ team: "USA" }), clip({ day: "20261231" }), clip({ score: undefined })] }), game, goal), null, "nor another team, day, or a clip without a score");
}

// ---- 3) the API ----------------------------------------------------------------------------------------------------------------------------
const migration = (file) => fs.readFileSync(new URL(`../migrations/${file}`, import.meta.url), "utf8");
const raw = new DatabaseSync(":memory:");
raw.exec(migration("0001_hoh_data_core.sql").match(/CREATE TABLE IF NOT EXISTS telegram_users \([\s\S]*?\n\);/)[0]);
for (const f of ["0061_goal_votes.sql", "0062_tournament_brackets.sql", "0063_tournament_players.sql", "0073_late_brackets.sql", "0074_tournament_goals.sql"]) raw.exec(migration(f));
const stmt = (sql, args = []) => ({
  bind: (...a) => stmt(sql, a),
  all: async () => ({ results: raw.prepare(sql).all(...args).map((x) => ({ ...x })) }),
  first: async () => { const x = raw.prepare(sql).get(...args); return x ? { ...x } : null; },
  run: async () => { const r = raw.prepare(sql).run(...args); return { meta: { changes: Number(r.changes) } }; },
});
const TOKEN = "123456:TEST";
const env = { DB: { prepare: (sql) => stmt(sql), batch: async (l) => { for (const s of l) await s.run(); return []; } }, TELEGRAM_CENTER_BOT_TOKEN: TOKEN };
const signed = (user) => {
  const p = new URLSearchParams({ auth_date: String(Math.floor(Date.now() / 1000)), user: JSON.stringify(user) });
  const check = [...p.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => `${k}=${v}`).join("\n");
  p.set("hash", createHmac("sha256", createHmac("sha256", "WebAppData").update(TOKEN).digest()).update(check).digest("hex"));
  return { "X-Telegram-Init-Data": p.toString() };
};
let clock = Date.parse("2026-12-27T06:00:00Z");
const goals = async () => (await handleTelegramCenterV44(new Request("https://x.test/api/telegram-center-v44/goals"), env, "/api/telegram-center-v44/goals", { now: () => clock })).json();
const box = (time, t1, t2, score, g1 = "", g2 = "") => `{{Ice hockey box\n| date        = December 26, 2026\n| time        = ${time}\n| team1       = {{ihj-rt|${t1}}}\n| score       = ${score}\n| team2       = {{ihj|${t2}}}\n| goals1      = ${g1}\n| goals2      = ${g2}\n| periods     = (1–0, 1–1, 1–1)\n}}\n`;
const night = (sui) => box("12:00pm", "CZE", "NOR", "1–0", "[[Jan Test|Test]] – 12:34") + box("2:30pm", "FIN", "SWE", "2–1", "[[Ilmo Aho|Aho]] – 00:09 / Aho (PP) – 41:00", "[[Adam Ek|Ek]] (Bo Dahl) – 20:01") + box("5:00pm", "CAN", "SUI", "2–1", "A. Bee – 10:00 / A. Bee – 11:00", sui) + box("7:30pm", "USA", "GER", "1–0", "C. Dee – 59:59");
const cron = (text, now = clock) => runBracketResults(env, { now, load: async () => text });
{
  assert.deepEqual(await goals(), { ok: true, day: null, items: [], waiting: [] }, "nothing is played yet");
  raw.prepare("INSERT INTO tournament_players(tournament,player_id,team,name_en,name_ru,name_ru_source,position,sources_json,updated_at) VALUES('wjc2027','x','FIN','Ilmo Aho','Илмо Ахо','transcription','F','[]','2026-12-20')").run();
  await cron(night(""));
  let d = await goals();
  assert.deepEqual([d.day, d.title, d.items.length, d.waiting], ["2026-12-26", "Голы вчера", 5, [["CAN", "SUI"]]], "the list of one game is not complete: it is named, not shown by half");
  assert.deepEqual(plain(d.items.at(-2)), { key: "w2:1", team: "FIN", scorer_ru: "Илмо Ахо", scorer_en: "Ilmo Aho", scorer_id: "x", assists: [], period_short: "1-й", time: "00:09", tag_ru: null, left: "SWE", right: "FIN", left_score: 0, right_score: 1, clip_url: null, poster_url: null, duration: null });
  assert.deepEqual([d.items[1].tag_ru, d.items[1].period_short, d.items[1].time, d.items[2].scorer_en, d.items[2].scorer_ru, d.items[2].assists], ["в большинстве", "3-й", "01:00", "Adam Ek", null, ["Bo Dahl"]]);
  assert.equal(d.items[0].key, "w4:1", "the newest first");
  assert.ok(d.items.every((x) => x.clip_url === null && x.poster_url === null), "no video, and none is promised");

  // the clip server knows the scorers of the game Wikipedia has none of: kept only when they make the score, and never over the list of Wikipedia
  const sent = (teams, ...list) => cleanGames({ games: [{ day: "20261226", teams, goals: list.map(([team, second, scorer]) => ({ team, second, scorer, assists: ["Gil Hay", "<b>"], tag: "PP" })) }] });
  const results = raw.prepare("SELECT * FROM tournament_results").all(), all = [["SUI", 700, "Eli Eff"], ["CAN", 600, "Al Bee"], ["CAN", 660, "Al Bee"]];
  assert.equal(await fillGoals(env.DB, results, sent(["CAN", "SUI"], ...all.slice(1))), 0, "half of a game is not shown");
  assert.equal(await fillGoals(env.DB, results, sent(["CZE", "NOR"], ["CZE", 5, "Jan Other"])), 0, "Wikipedia has this one");
  assert.deepEqual([sent(["CAN", "SUI"], ["CAN", 1, "<img src=x>"]), sent(["CAN", "SUI"], ["USA", 1, "Al Bee"]), cleanGames(null)], [[], [], []]);
  assert.equal(await fillGoals(env.DB, results, sent(["SUI", "CAN"], ...all)), 1);
  d = await goals();
  assert.deepEqual([d.items.length, d.waiting, d.items.filter((x) => x.key.startsWith("w3:")).map((x) => [x.scorer_en, x.assists, x.tag_ru])], [8, [], [["Eli Eff", ["Gil Hay"], "в большинстве"], ["Al Bee", ["Gil Hay"], "в большинстве"], ["Al Bee", ["Gil Hay"], "в большинстве"]]]);

  // the rest of the night comes later; the page with a broken list does not wipe what is kept
  await cron(night("E. Eff – 30:00"));
  d = await goals();
  assert.deepEqual([d.items.length, d.waiting], [8, []]);
  await cron(night(""));
  assert.equal((await goals()).items.length, 8);

  // the 🔥: one for one fan, apart from the NHL
  const v43 = async (path, o = {}) => { const r = await handleTelegramCenterV43(new Request(`https://x.test${path}`, o), env, path.split("?")[0], { goalsOf: async () => { throw new Error("the NHL must not be asked"); }, now: () => clock }); return { status: r.status, body: await r.json() }; };
  const vote = (goal, on, user) => v43("/api/telegram-center-v43/vote", { method: "POST", headers: user ? signed(user) : {}, body: JSON.stringify({ goal, on }) });
  const A = { id: 9201, first_name: "А" }, B = { id: 9202, first_name: "Б" };
  assert.equal((await vote("w2:1", true)).status, 401);
  assert.deepEqual((await vote("w2:1", true, A)).body, { ok: true, key: "w2:1", n: 1, mine: true });
  assert.equal((await vote("w2:1", true, A)).body.n, 1);
  assert.equal((await vote("w2:1", true, B)).body.n, 2);
  assert.deepEqual((await vote("w2:1", false, B)).body, { ok: true, key: "w2:1", n: 1, mine: false });
  assert.equal((await vote("w2:99", true, A)).status, 404);
  assert.deepEqual((await v43("/api/telegram-center-v43/votes?goals=w2:1,w4:1,w1x", { headers: signed(A) })).body.votes, { "w2:1": { n: 1, mine: true }, "w4:1": { n: 0, mine: false } });
  assert.deepEqual([raw.prepare("SELECT COUNT(*) n FROM goal_votes").get().n, raw.prepare("SELECT COUNT(*) n FROM goal_vote_goals").get().n], [0, 0], "the best goals of the week in the NHL know nothing of it");
  // a corrected time keeps the 🔥
  await cron(night("E. Eff – 30:00").replace("00:09", "00:11"));
  assert.equal((await goals()).items.find((x) => x.key === "w2:1").time, "00:11");
  assert.equal((await v43("/api/telegram-center-v43/votes?goals=w2:1")).body.votes["w2:1"].n, 1);
  assert.deepEqual([parseGoalKey("2025020500:1"), parseGoalKey("w1:2;")], [null, null]);
  assert.ok(!JSON.stringify(await goals()).includes("920"), "no Telegram id");

  // a trouble with the goals does not stop the results
  const broken = { ...env, DB: { ...env.DB, prepare: (sql) => { if (/tournament_goals/.test(sql)) throw new Error("no such table"); return stmt(sql); } } };
  raw.exec("UPDATE tournament_results SET home_score=9 WHERE game_no=1");
  const quiet = console.error;
  console.error = () => {};
  await runBracketResults(broken, { now: clock, load: async () => night("E. Eff – 30:00") });
  console.error = quiet;
  assert.equal(raw.prepare("SELECT home_score h FROM tournament_results WHERE game_no=1").get().h, 1);
}

// ---- 4) the page: the feed of «Главное» itself ------------------------------------------------------------------------------------------------
{
  const script = await (await handleTelegramCenterV44(new Request(`https://x.test${SCRIPT_PATH}`), {}, SCRIPT_PATH)).text();
  const dom = new JSDOM('<!doctype html><html data-v42-tab="home"><body><div id="v42Top"><div id="v42Bar"></div></div><main id="view"></main><nav id="v42Nav"><button data-v42-tab="home"></button></nav></body></html>', { runScripts: "outside-only", url: "https://x.test/app", pretendToBeVisual: true });
  const w = dom.window, $ = (s) => w.document.querySelector(s), tick = (ms = 30) => new Promise((r) => setTimeout(r, ms));
  let answer = await goals(), hide = false;
  const posted = [];
  w.HTMLCanvasElement.prototype.getContext = () => null;
  w.HOHNoSpoilers = () => hide;
  w.HOHAuth = { signedIn: () => true, needLogin: (t) => t };
  w.HOHV15 = { state: {}, view: () => w.document.getElementById("view"), currentTab: () => "games", tabsVisible: () => {}, api: async (path, o = {}) => {
    if (path.endsWith("v44/goals")) return plain(answer);
    if (path.endsWith("v44/games") && o.method === "POST") { const b = JSON.parse(o.body); return { ok: true, no: b.no, my: { winner: b.winner, home_score: null, away_score: null, points: null } }; }
    if (path.endsWith("v44/games")) return { ok: true, now: "2026-12-27T06:00:00Z", games: T.games.map((g) => ({ ...g, home: g.home || null, away: g.away || null, open: Boolean(g.home) && g.no > 4, result: null, my: null })) };
    if (path.endsWith("v44/bracket")) return { ok: true, signed_in: true, locked: true, truth: truthOf(T, []), test: null, my: null, fill: null };
    if (path.includes("v43/votes")) return { ok: true, votes: { "w4:1": { n: 3, mine: false } } };
    if (path.includes("v43/vote")) { posted.push(JSON.parse(o.body)); return { ok: true, key: posted.at(-1).goal, n: 4, mine: true }; }
    throw new Error("not in this test");
  } };
  for (const f of [homeScreenApp, votesApp]) w.eval(`(function(){const __name=(t)=>t;(${f.toString()})();})();`);
  w.eval(script);
  await tick();
  const tap = (s) => { const el = typeof s === "string" ? $(s) : s; assert.ok(el, `no ${s}`); el.dispatchEvent(new w.MouseEvent("click", { bubbles: true, cancelable: true })); };
  tap("#v44Nav");
  await tick();
  const reel = $("#v44Goals .v27Reel");
  assert.ok(reel, "the feed is on the page");
  assert.equal(reel.querySelectorAll(".v27Slide").length, 8, "all the goals of the day");
  assert.match($("#v44Goals .v27Head").textContent, /Голы вчера8 голов/);
  assert.equal(reel.querySelector("video,[data-v27-play],[data-v27-open],.v27Stage"), null, "nothing to play and nothing that looks like a video");
  assert.equal(reel.querySelectorAll(".v27Txt").length, 8, "cards of text");
  assert.match(reel.children[1].textContent, /Германия|Швеция|Канада|США/);
  assert.match([...reel.children].map((x) => x.textContent).join("|"), /Передача: Dahl[\s\S]*Без передач/);
  assert.ok($("#v44Goals").compareDocumentPosition($("[data-v44-win]")) & 4, "above the guesses");
  // the 🔥 of v43 is there with its number
  w.HOHV43.paint();
  await tick();
  const fire = reel.children[0].querySelector(".v43Fire");
  assert.match(fire.textContent, /Топовый гол3/);
  tap(fire);
  await tick();
  assert.deepEqual(plain(posted), [{ goal: "w4:1", on: true }]);
  // the arrow moves the feed; a guess below repaints the page and the feed stays where it was
  Object.defineProperty(reel, "clientWidth", { value: 300 });
  reel.scrollTo = ({ left }) => { reel.scrollLeft = left; reel.dispatchEvent(new w.Event("scroll")); };
  tap(reel.children[0].querySelector(".v27Step.next"));
  assert.equal(reel.scrollLeft, 300);
  tap('[data-v44-win="5"]');
  await tick();
  assert.equal($("#v44Goals .v27Reel"), reel);
  assert.equal(reel.scrollLeft, 300);
  // «без спойлеров»
  hide = true;
  w.HOHV44.close();
  w.HOHV44.open("m");
  await tick();
  assert.equal($("#v44Goals .v27Slide"), null);
  tap("[data-v44-reveal]");
  assert.equal(w.document.querySelectorAll("#v44Goals .v27Slide").length, 8);
  // the video of a goal has come: the card of the NHL, it plays in the card and stops with the page
  hide = false;
  w.HTMLMediaElement.prototype.play = async () => {};
  w.HTMLMediaElement.prototype.pause = () => {};
  w.HTMLMediaElement.prototype.load = () => {};
  answer = { ...answer, items: answer.items.map((x, i) => (i === 2 ? { ...x, clip_url: "/wjc-clips/20261226/usa-ger/a.mp4", poster_url: "/wjc-clips/20261226/usa-ger/a.jpg", duration: 46.5 } : x)) };
  w.HOHV44.close();
  w.HOHV44.state.goalsAt = 0;
  w.HOHV44.open("m");
  await tick();
  assert.equal(w.document.querySelectorAll("#v44Goals .v27Txt").length, 7);
  assert.equal($("#v44Goals .v27Poster img.cover").getAttribute("src"), "/wjc-clips/20261226/usa-ger/a.jpg");
  tap("#v44Goals [data-v27-play]");
  assert.equal($("#v44Goals video").getAttribute("src"), "/wjc-clips/20261226/usa-ger/a.mp4");
  tap("#v44Goals [data-v27-full]");
  assert.match($("#v27Ov").textContent, /Гол 1 из 1/, "the goals without a video are not in the player");
  assert.equal($('#v27Ov [data-v27-ov="match"]'), null, "there is no page of the game");
  tap('#v27Ov [data-v27-ov="close"]');
  tap("#v44Goals [data-v27-play]");
  w.HOHV44.close();
  assert.equal(w.document.querySelector("video"), null);
  // no goals: no block at all
  answer = { ok: true, day: null, items: [], waiting: [] };
  w.HOHV44.close();
  w.HOHV44.state.goalsAt = 0;
  w.HOHV44.open("m");
  await tick();
  assert.equal($("#v44Goals"), null);
  w.close();
}
console.log("wjc goals v44: ok");
