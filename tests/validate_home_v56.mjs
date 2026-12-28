// «Главное» in the evening and in the morning (telegram-center-v56-home*.js): which blocks, in which order, what they say.
import assert from "node:assert/strict";
import fs from "node:fs";
import { JSDOM } from "jsdom";
import { SCRIPT_PATH, BUILD, handleTelegramCenterV56 } from "../cloudflare-worker/src/telegram-center-v56-home.js";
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
  w.HOHV44 = { nm: (k) => ({ SVK: "Словакия", USA: "США" })[k], open: (x) => opened.push("wjc:" + x) };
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
  assert.equal(p.$("#v44Card").parentNode, p.$(".v27Home"), "the banner is not lost, it stands lower");
  const css = p.$("#v56css").textContent;
  assert.match(css, /\[data-sec="hero"\],\.v27Home\.v56>#v39Me\.guest\{display:none!important\}/, "no request to sign in, no second card of the same game");
  assert.deepEqual([...p.w.given], [2, 1], "the vote gets the games without a request of its own");
  assert.ok(css.includes("#v56Ask:has(.v29Slot:empty){display:none!important}"), "never a question without the buttons");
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

// ---- the morning -----------------------------------------------------------------------------------------------------------------
{
  const p = await page({ at: "2026-12-28T09:35", featured: next, slate: [early, next], wjc });
  assert.ok(p.$(".v27Home").classList.contains("v56Am"));
  assert.match(p.text("#v56Ask"), /^Прогнозы на вечерВсе ›Кто победит\?/);
  const css = p.$("#v56css").textContent;
  for (const [s, n] of [['[data-sec="goals"]', 1], ["#v56Day", 2], ["#v56Ask", 3]]) assert.ok(css.includes(`.v56Am>${s}{order:${n}!important}`), s);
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
