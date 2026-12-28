// «Главное» in the evening and in the morning (telegram-center-v56-home*.js): which blocks, in which order, what they say.
import assert from "node:assert/strict";
import fs from "node:fs";
import { JSDOM } from "jsdom";
import { SCRIPT_PATH, BUILD, handleTelegramCenterV56 } from "../cloudflare-worker/src/telegram-center-v56-home.js";
import { DatabaseSync } from "node:sqlite";
import { airOf, broadcastsNow, onAirNow } from "../cloudflare-worker/src/telegram-center-v44-air.js";
import { TOURNAMENT as T } from "../cloudflare-worker/src/telegram-center-v44-bracket-data.js";
import { predictionsApp } from "../cloudflare-worker/src/telegram-center-v29-predictions-ui.js";

const script = await handleTelegramCenterV56(new Request("https://x.test" + SCRIPT_PATH), SCRIPT_PATH).text();
assert.equal(handleTelegramCenterV56(new Request("https://x.test/x"), "/x"), null);
assert.equal(handleTelegramCenterV56(new Request("https://x.test" + SCRIPT_PATH, { method: "POST" }), SCRIPT_PATH).status, 405);
const routes = fs.readFileSync(new URL("../cloudflare-worker/src/team-current-routes.js", import.meta.url), "utf8");
assert.match(routes, /classicLook \? \[\] : \[`\/telegram-app\/v42-shell[^\]]*v56-home\.js\?build=\$\{V56_BUILD\}/, "after the shell, and only with it");
assert.match(BUILD, /^56\./);

const team = (tri, name_ru) => ({ tri, name_ru, logo: `https://x.test/${tri}_light.svg` });
const settle = () => new Promise((r) => setTimeout(r, 30));
// at = the local time of the phone, "2026-12-28T20:00"; the games are given in the same local time
async function page({ at, featured, games = [], slate = [], wjc = [], spoilers = false, wjcOn = true, broken = false }) {
  const dom = new JSDOM(`<div id="v42Top"><section id="v44Card">МЧМ</section></div><div id="view"><section class="v27Home"><section id="v39Me" class="v39Me guest">Войти</section>${["days", "strip", "hero", "goals", "russians", "news", "videos"].map((s) => `<div class="v27Sec" data-sec="${s}"></div>`).join("")}</section></div>${wjcOn ? '<button id="v44Nav"></button>' : ""}`, { runScripts: "outside-only", url: "https://x.test/app" });
  const w = dom.window, shift = new Date(at).getTime() - Date.now(), opened = [];
  w.eval(`{const R=Date;window.Date=class extends R{constructor(...a){a.length?super(...a):super(R.now()+${shift})}static now(){return R.now()+${shift}}}}`);
  w.HOHV27 = { state: { data: { featured, games } } };
  w.HOHNoSpoilers = () => spoilers;
  w.HOHV15 = { api: async (u) => { if (broken) throw new Error("503"); return u.includes("v44") ? { games: wjc } : { games: slate }; } };
  w.HOHV44 = { nm: (k) => T.teams[k].name, open: (x) => opened.push("wjc:" + x) };
  w.HOHV42 = { go: (x) => opened.push(x) };
  w.HOHV29 = { give: (list) => { w.given = list.map((x) => x.game_pk); } };
  w.eval(script);
  await settle();
  const $ = (s) => w.document.querySelector(s);
  const text = (s) => ($(s) ? $(s).textContent.replace(/\s+/g, " ").trim() : null);
  return { w, $, text, opened, close: () => w.close() };
}
const iso = (local) => new Date(local).toISOString();
const g = (game_pk, away, home, local, state = "FUT", more = {}) => ({ game_pk, away, home, start: iso(local), scheduled_start_utc: iso(local), state, game_state: state, ...more });
const TBL = team("TBL", "Тампа-Бэй Лайтнинг"), CAR = team("CAR", "Каролина Харрикейнз"), NYR = team("NYR", "Нью-Йорк Рейнджерс"), STL = team("STL", "Сент-Луис Блюз");
const next = g(1, TBL, CAR, "2026-12-29T03:00"), early = g(2, NYR, STL, "2026-12-28T22:00");
const wjc = [{ no: 8, home: "SVK", away: "USA", start: iso("2026-12-28T23:30") }];

// ---- the evening -----------------------------------------------------------------------------------------------------------------
{
  const p = await page({ at: "2026-12-28T20:00", featured: next, slate: [early, next], wjc });
  assert.ok(p.$(".v27Home").classList.contains("v56") && !p.$(".v27Home").classList.contains("v56Am"));
  assert.equal(p.$("#v56Live"), null, "nothing on air");
  assert.match(p.text("#v56Ask"), /^Кто победит\?ночью 03:00$/, "the names are only on the buttons");
  assert.equal(p.$("#v56Ask .v29Slot").dataset.v29Game, "1");
  assert.equal(p.$("#v56Ask .v55").dataset.v55, "nhl:1");
  assert.equal(p.$("#v56Ask .v55").dataset.word, "1", "with the word «Комментатор»");
  const tiles = [...p.w.document.querySelectorAll(".v56Tile")].map((x) => [...x.children].map((c) => c.textContent).join("|"));
  assert.deepEqual(tiles, ["НХЛ сегодня ночью|2 матча|первый в 22:00", "МЧМ сегодня|Словакия — США|23:30"]);
  p.w.document.querySelectorAll(".v56Tile").forEach((b) => b.click());
  assert.deepEqual(p.opened, ["matches", "wjc:m"]);
  assert.equal(p.$("#v44Card").parentNode, p.$(".v27Home"), "the line about the bracket goes under the tiles");
  const css = p.$("#v56css").textContent;
  assert.match(css, /\[data-sec="hero"\],\.v27Home\.v56>#v39Me\.guest\{display:none!important\}/, "no request to sign in, no second card of the same game");
  assert.deepEqual([...p.w.given], [2, 1], "the vote gets the games without a request of its own");
  assert.ok(css.includes("#v56Ask:has(.v29Slot:empty){display:none!important}"), "never a question without the buttons");
  assert.ok(css.includes(".v56>:is(#v56Day,#v44Card){order:3!important}"), "the evening the owner approved: the question, the tiles, the line, the goals");
  const node = p.$("#v56Ask .v29Slot");
  p.w.HOHV56.paint();
  assert.equal(p.$("#v56Ask .v29Slot"), node, "a repaint keeps the vote on the screen");
  p.close();
}

// ---- on air ----------------------------------------------------------------------------------------------------------------------
{
  const on = g(1, TBL, CAR, "2026-12-28T19:00", "LIVE", { away_score: 1, home_score: 2, vk_url: "https://vk.test/1" }), on2 = g(3, STL, NYR, "2026-12-28T19:00", "CRIT");
  const p = await page({ at: "2026-12-28T20:00", featured: on, games: [on2, on], slate: [early] });
  assert.match(p.text("#v56Live"), /^Сейчас в эфире1:2Тампа-Бэй — КаролинаСмотреть трансляциюЕщё 1 матч в эфире ›$/);
  assert.equal(p.$("#v56Live a").getAttribute("href"), "https://vk.test/1");
  assert.equal(p.$("#v56Ask .v29Slot").dataset.v29Game, "2", "the vote is about a game that is still open");
  assert.equal(p.$(".v56Tile.wjc"), null, "no games of the tournament: no tile");
  p.close();
  const hidden = await page({ at: "2026-12-28T20:00", featured: on, games: [on], spoilers: true });
  assert.match(hidden.text("#v56Live"), /• : •/);
  assert.ok(!/1:2/.test(hidden.text("#v56Live")), "no score with «без спойлеров»");
  hidden.close();
  const am = await page({ at: "2026-12-28T06:00", featured: on, games: [on], slate: [early] });
  assert.ok(!am.$(".v27Home").classList.contains("v56Am"), "a game on air in the morning stays first");
  am.close();
}

// ---- a game of МЧМ on air ---------------------------------------------------------------------------------------------------------
{
  const on = { no: 9, home: "SVK", away: "USA", start: iso("2026-12-28T23:30"), broadcast: { url: "https://vkvideo.ru/video-1_9", live: true, over: false } };
  const after = { no: 10, home: "CAN", away: "LAT", start: iso("2026-12-29T02:00") };
  const p = await page({ at: "2026-12-28T23:50", featured: next, slate: [next], wjc: [on, after] });
  assert.equal(p.text("#v56Live"), "Сейчас в эфиреМЧМСловакия — СШАСмотреть трансляцию", "no score: nobody gives it");
  assert.equal(p.$("#v56Live a").getAttribute("href"), "https://vkvideo.ru/video-1_9");
  assert.deepEqual([p.$("#v56Live .v55").dataset.v55, p.$("#v56Live .v55").dataset.word], ["wjc:9", "1"]);
  assert.equal(p.$("#v56Live [data-game]"), null, "not a game of the НХЛ");
  assert.equal(p.text(".v56Tile.wjc"), "МЧМ ночьюКанада — Латвия02:00", "the tile names the next game, not the same one");
  p.$("#v56Live a").addEventListener("click", (e) => e.preventDefault());
  p.$("#v56Live a").click();
  assert.deepEqual(p.opened, [], "the link is only a link");
  p.$("#v56Live .v56Pair").click();
  assert.deepEqual(p.opened, ["wjc:m"]);
  p.close();

  // no link that is known to work: the page of the streams of the channel; the last game of the day: no tile
  const bare = await page({ at: "2026-12-28T23:50", featured: next, slate: [next], wjc: [{ ...on, broadcast: { url: null, live: false, over: false } }] });
  assert.equal(bare.$("#v56Live a").getAttribute("href"), "https://vkvideo.ru/@nhl_home_of_hockey/lives");
  assert.equal(bare.$(".v56Tile.wjc"), null);
  bare.close();

  const nhl = [g(1, TBL, CAR, "2026-12-28T23:00", "LIVE", { away_score: 1, home_score: 2 }), g(3, STL, NYR, "2026-12-28T23:00", "LIVE")];
  const both = await page({ at: "2026-12-28T23:50", featured: nhl[0], games: nhl, wjc: [on] });
  const cards = [...both.w.document.querySelectorAll("#v56Live>.v56Card")];
  assert.deepEqual(cards.map((c) => c.classList.contains("v56Small")), [false, true], "МЧМ is big, the НХЛ is short under it");
  assert.equal(cards[1].textContent, "НХЛ в эфире1:2Тампа-Бэй — КаролинаСмотретьЕщё 1 матч в эфире ›");
  assert.equal(both.$(".v27Hero[data-game]"), cards[1], "the line of the partner (v32) finds the game of the НХЛ");
  both.close();
  const hidden = await page({ at: "2026-12-28T23:50", featured: nhl[0], games: nhl, wjc: [on], spoilers: true });
  assert.match(hidden.text("#v56Live .v56Small"), /• : •/);
  hidden.close();

  const am = await page({ at: "2026-12-29T06:00", featured: g(5, NYR, STL, "2026-12-29T22:00"), wjc: [{ ...on, start: iso("2026-12-29T04:30") }] });
  assert.ok(am.$("#v56Live") && !am.$(".v27Home").classList.contains("v56Am"), "in the morning it stays first");
  am.close();
  const alone = await page({ at: "2026-12-28T23:50", featured: null, wjc: [on] });
  assert.ok(alone.$(".v27Home").classList.contains("v56") && alone.$("#v56Live"), "also on a day without the НХЛ");
  alone.close();
  const off = await page({ at: "2026-12-28T23:50", featured: next, wjc: [on], wjcOn: false });
  assert.equal(off.$("#v56Live"), null, "without the tab of МЧМ there is no card");
  off.close();

  // when it ends
  const live = async (at, wjc) => { const q = await page({ at, featured: next, wjc }); const n = [...q.w.document.querySelectorAll("#v56Live .v55")].map((x) => x.dataset.v55).join() + (q.$("#v56Live .v56More") ? "+more" : ""); q.close(); return n; };
  const quiet = { ...on, broadcast: undefined };
  assert.equal(await live("2026-12-28T23:29", [on]), "", "not before the start");
  assert.equal(await live("2026-12-29T01:40", [{ ...on, result: { home_score: 1, away_score: 2, ending: "REG" } }]), "");
  assert.equal(await live("2026-12-29T01:40", [{ ...on, broadcast: { url: null, live: false, over: true } }]), "");
  assert.equal(await live("2026-12-29T03:20", [on]), "wjc:9", "a long overtime: VK says it is on");
  assert.equal(await live("2026-12-29T03:20", [quiet]), "");
  assert.equal(await live("2026-12-29T02:10", [quiet, after]), "wjc:10", "the next one has started: the one before is not kept");
  assert.equal(await live("2026-12-29T02:10", [on, after]), "wjc:10+more", "both are really on");
}

// ---- which video is the game (telegram-center-v44-air.js) -----------------------------------------------------------------------------
{
  const G = { no: 9, home: "SVK", away: "USA", start: "2026-12-28T20:30:00.000Z", result: null }, start = Date.parse(G.start), MIN = 60000;
  const row = (status, more = {}) => ({ title: "Словакия — США | Групповой этап МЧМ 2027 | 28.12.2026", status, web_url: `https://vk.test/${status}`, duration_seconds: 0, updated_at: "2026-12-28 21:00:00", published_at: "2026-12-26T10:00:00.000Z", ...more });
  const at = start + 31 * MIN, air = (rows, now = at) => airOf(rows, G, T.teams, now), none = { url: null, live: false, over: false };
  assert.deepEqual(air([row("upcoming"), row("started")]), { url: "https://vk.test/started", live: true, over: false });
  assert.deepEqual(air([row("upcoming")]), { url: "https://vk.test/upcoming", live: false, over: false });
  assert.deepEqual(air([row("upcoming", { updated_at: "2026-12-28 18:02:05" })]), none, "a deleted stream is not updated any more: no link to it");
  for (const title of ["Словакия — США | Групповой этап МЧМ 2027 | 27.12.2026", "Словакия — США | Хайлайты: обзор матча | МЧМ 2027 | 28.12.2026", "Словакия — Швеция | Групповой этап МЧМ 2027 | 28.12.2026", "Словакия — США | Олимпиада | 28.12.2026"]) assert.deepEqual(air([row("started", { title })]), none, title);
  assert.deepEqual(air([row("finished", { duration_seconds: 9000 })]), none, "a stream that broke off is not the end of the game");
  assert.deepEqual(air([row("finished", { duration_seconds: 9000 }), row("upcoming")], start + 160 * MIN), { url: null, live: false, over: true });
  assert.equal(air([row("waiting")], start + 160 * MIN).over, true);
  assert.deepEqual([start - 1, start, start + 299 * MIN, start + 300 * MIN].map((n) => onAirNow(G, n)), [false, true, true, false]);
  assert.equal(onAirNow({ ...G, result: {} }, at), false);
  // the day of Moscow: 23:00 UTC is the next day there
  assert.equal(airOf([row("started", { title: "Канада — Латвия | Групповой этап МЧМ 2027 | 29.12.2026", updated_at: "2026-12-28 23:10:00" })], { home: "CAN", away: "LAT", start: "2026-12-28T23:00:00.000Z" }, T.teams, Date.parse("2026-12-28T23:12:00Z")).live, true);

  // the real table, through the answer of the server
  const raw = new DatabaseSync(":memory:");
  raw.exec(fs.readFileSync(new URL("../migrations/0016_vk_game_broadcasts.sql", import.meta.url), "utf8").match(/CREATE TABLE IF NOT EXISTS vk_broadcasts \([\s\S]*?\n\);/)[0]);
  const add = raw.prepare("INSERT INTO vk_broadcasts(source_key,title,status,web_url,duration_seconds,updated_at,published_at) VALUES(?,?,?,?,?,?,?)");
  [row("started"), row("upcoming", { title: "Нью-Джерси Девилз — Бостон Брюинз | 28.12.2026" })].forEach((r, i) => add.run(String(i), r.title, r.status, r.web_url, 0, r.updated_at, r.published_at));
  const db = { prepare: (sql) => ({ bind: (...a) => ({ all: async () => ({ results: raw.prepare(sql).all(...a) }) }) }) };
  assert.deepEqual(await broadcastsNow(db, [G], T.teams, at), { 9: { url: "https://vk.test/started", live: true, over: false } });
  const never = { prepare: () => { throw new Error("asked"); } }, said = console.error;
  assert.deepEqual(await broadcastsNow(never, [G], T.teams, start - MIN), {}, "nothing is on: the table is not read");
  console.error = () => {};
  assert.deepEqual(await broadcastsNow(never, [G], T.teams, at), {}, "a trouble with the videos does not stop the schedule");
  console.error = said;
  assert.match(fs.readFileSync(new URL("../cloudflare-worker/src/telegram-center-v44-bracket.js", import.meta.url), "utf8"), /air\[g\.no\] \? \{ broadcast: air\[g\.no\] \}/);
}

// ---- the morning -----------------------------------------------------------------------------------------------------------------
{
  const p = await page({ at: "2026-12-28T09:35", featured: next, slate: [early, next], wjc });
  assert.ok(p.$(".v27Home").classList.contains("v56Am"));
  assert.match(p.text("#v56Ask"), /^Прогнозы на вечерВсе ›Кто победит\?/);
  const css = p.$("#v56css").textContent;
  for (const [s, n] of [['[data-sec="goals"]', 1], [':is([data-sec="days"],[data-sec="strip"],[data-sec="russians"])', 2], ["#v56Ask", 4]]) assert.ok(css.includes(`.v56Am>${s}{order:${n}!important}`), s);
  p.$('#v56Ask [data-v56="game"]').click();
  assert.deepEqual(p.opened, ["game"]);
  p.close();
  assert.match(fs.readFileSync(new URL("../cloudflare-worker/src/telegram-center-v27-home-ui.js", import.meta.url), "utf8"), /HOHV56\.morning\(\) \? "Голы ночи" : "Голы вчера"/);
}

// ---- nothing to show, a server that does not answer: the page of v27 as it was ----------------------------------------------------------
{
  const p = await page({ at: "2026-12-28T20:00", featured: null, wjc });
  assert.ok(!p.$(".v27Home").classList.contains("v56"));
  assert.equal(p.w.document.querySelectorAll("#v56Live,#v56Ask,#v56Day").length, 0);
  assert.equal(p.$("#v44Card").parentNode.id, "v42Top");
  p.close();
  const b = await page({ at: "2026-12-28T20:00", featured: next, broken: true });
  assert.ok(b.$("#v56Ask") && !b.$("#v56Day"), "the card stays without the tiles");
  b.close();
}

// ---- names ---------------------------------------------------------------------------------------------------------------------------
{
  const p = await page({ at: "2026-12-28T20:00", featured: next });
  assert.deepEqual([TBL, NYR, STL, { tri: "UTA" }, null].map((t) => p.w.HOHV56.short(t)), ["Тампа-Бэй", "Рейнджерс", "Сент-Луис", "UTA", ""]);
  p.close();
}
assert.match(predictionsApp.toString(), /mode === "home" \? `<div class="v56Two">/);
console.log("home v56: ok");
