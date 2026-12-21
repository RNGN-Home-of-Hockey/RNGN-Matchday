// v43: «огонёк» под голом (the owner, 2026-12-14: «под каждым голом зритель может оставлять огонёк… Один зритель — один такой голос.
// Будем выбирать лучшие голы недели… у каждого гола подсвечивается, сколько поставили голосов»).
// The API runs on SQLite with the tables of the real migrations; the screen in jsdom.
import assert from "node:assert/strict";
import fs from "node:fs";
import { createHmac } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { JSDOM } from "jsdom";
import { SCRIPT_PATH, BUILD, MAX_GOALS, parseKeys, weekOf, handleTelegramCenterV43, rebaseClip } from "../cloudflare-worker/src/telegram-center-v43-votes.js";
import { handleTeamCurrentRequest } from "../cloudflare-worker/src/team-current-routes.js";

const tick = (ms = 0) => new Promise((r) => setTimeout(r, ms));
const plain = (v) => JSON.parse(JSON.stringify(v));

// ---- 1) the keys of goals and the weeks --------------------------------------------------------------------------------------------
{
  assert.deepEqual(plain(parseKeys("2025020500:123, 2025020500:123,junk,0:5,2025020501:7,1:x")).map((g) => g.key), ["2025020500:123", "2025020501:7"]);
  assert.equal(parseKeys(Array.from({ length: 90 }, (_, i) => `1:${i + 1}`).join(",")).length, MAX_GOALS, "a request is capped");
  // Monday 14 December 2026, 15:00 in Moscow
  const w = weekOf(Date.UTC(2026, 11, 14, 12, 0));
  assert.deepEqual(w, { from: "2026-12-13 21:00:00", to: "2026-12-20 21:00:00", first_day: "2026-12-14", last_day: "2026-12-20" });
  assert.equal(weekOf(Date.UTC(2026, 11, 13, 22, 0)).first_day, "2026-12-14", "Sunday 22:00 UTC is already Monday in Moscow");
  assert.equal(weekOf(Date.UTC(2026, 11, 13, 20, 59)).first_day, "2026-12-07", "and 23:59 on Sunday in Moscow is still the old week");
  assert.equal(weekOf(Date.UTC(2026, 11, 14, 12, 0), 1).first_day, "2026-12-07");
}

// ---- 2) the API on SQLite -----------------------------------------------------------------------------------------------------------
const MIG = new URL("../migrations/", import.meta.url);
const migration = (file) => fs.readFileSync(new URL(file, MIG), "utf8");
const createOf = (file, table) => migration(file).match(new RegExp(`CREATE TABLE IF NOT EXISTS ${table} \\(([\\s\\S]*?)\\n\\);`))[0];
const raw = new DatabaseSync(":memory:");
raw.exec(createOf("0001_hoh_data_core.sql", "telegram_users"));
raw.exec(migration("0061_goal_votes.sql"));
const stmt = (sql, args = []) => ({
  bind: (...a) => stmt(sql, a),
  all: async () => ({ results: raw.prepare(sql).all(...args).map((x) => ({ ...x })) }),
  first: async () => { const x = raw.prepare(sql).get(...args); return x ? { ...x } : null; },
  run: async () => { const r = raw.prepare(sql).run(...args); return { meta: { changes: Number(r.changes) } }; },
});
const TOKEN = "123456:TEST";
const env = { DB: { prepare: (sql) => stmt(sql), batch: async (l) => { for (const s of l) await s.run(); return []; } }, TELEGRAM_CENTER_BOT_TOKEN: TOKEN };
const initDataFor = (user) => {
  const params = new URLSearchParams({ auth_date: String(Math.floor(Date.now() / 1000)), query_id: "AAE", user: JSON.stringify(user) });
  const check = [...params.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => `${k}=${v}`).join("\n");
  const secret = createHmac("sha256", "WebAppData").update(TOKEN).digest();
  params.set("hash", createHmac("sha256", secret).update(check).digest("hex"));
  return params.toString();
};
// the NHL feed of a game, as loadGoalsPayload gives it
const nhlAsked = [];
let nhlDown = false;
const goalsOf = async (_env, pk) => {
  nhlAsked.push(pk);
  if (nhlDown) return { ok: false, error: "nhl_unavailable" };
  return {
    ok: true, game_pk: pk, teams: { away: { tri: "EDM" }, home: { tri: "MIN" } },
    goals: [
      { event_id: 101, period: { short_ru: "1-й" }, time: "04:12", team: "MIN", score_after: { away: 0, home: 1 }, scorer: { id: 8478864, name_ru: "Кирилл Капризов", name_en: "Kirill Kaprizov" }, clip: { state: "ready", url: "https://clips.test/101.mp4", poster_url: "https://clips.test/101.jpg" } },
      { event_id: 202, period: { short_ru: "2-й" }, time: "11:40", team: "EDM", score_after: { away: 1, home: 1 }, scorer: { id: 8478402, name_ru: null, name_en: "Connor McDavid" }, clip: { state: "pending" } },
    ],
  };
};
const NOW = Date.UTC(2026, 11, 14, 12, 0);
const call = async (path, { method = "GET", user = null, body } = {}) => {
  const headers = {};
  if (user) headers["X-Telegram-Init-Data"] = initDataFor(user);
  if (body !== undefined) headers["Content-Type"] = "application/json";
  const res = await handleTelegramCenterV43(new Request(`https://x.test${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }), env, path.split("?")[0], { goalsOf, now: () => NOW });
  return { status: res.status, body: await res.json() };
};
const FAN = { id: 9101, first_name: "Фан", username: "fan_one" }, FAN2 = { id: 9102, first_name: "Два" }, FAN3 = { id: 9103, first_name: "Три" };
const GAME = 2025020500;
{
  // a guest cannot vote
  const guest = await call("/api/telegram-center-v43/vote", { method: "POST", body: { game_pk: GAME, event_id: 101, on: true } });
  assert.equal(guest.status, 401);
  assert.equal(guest.body.need_login, true);
  assert.equal(raw.prepare("SELECT COUNT(*) n FROM goal_votes").get().n, 0);

  // the first 🔥: the server asks the NHL that the goal is real and keeps it
  let r = await call("/api/telegram-center-v43/vote", { method: "POST", user: FAN, body: { game_pk: GAME, event_id: 101, on: true } });
  assert.equal(r.status, 200);
  assert.deepEqual(plain(r.body), { ok: true, key: `${GAME}:101`, n: 1, mine: true });
  assert.deepEqual(nhlAsked, [GAME]);
  const kept = raw.prepare("SELECT * FROM goal_vote_goals WHERE game_pk=? AND event_id=?").get(GAME, 101);
  assert.deepEqual([kept.scorer_ru, kept.team, kept.away_tri, kept.home_tri, kept.away_score, kept.home_score, kept.clip_url, kept.votes], ["Кирилл Капризов", "MIN", "EDM", "MIN", 0, 1, "https://clips.test/101.mp4", 1]);
  assert.ok(raw.prepare("SELECT 1 FROM telegram_users WHERE telegram_user_id=?").get(FAN.id), "the fan is known");

  // one fan — one 🔥: a repeat changes nothing, a second fan adds one, the NHL is not asked again
  r = await call("/api/telegram-center-v43/vote", { method: "POST", user: FAN, body: { game_pk: GAME, event_id: 101, on: true } });
  assert.equal(r.body.n, 1, "one fan, one vote");
  r = await call("/api/telegram-center-v43/vote", { method: "POST", user: FAN2, body: { game_pk: GAME, event_id: 101 } });
  assert.deepEqual([r.body.n, r.body.mine], [2, true], "«on» is the default");
  assert.deepEqual(nhlAsked, [GAME], "a goal with a clip is checked once");

  // taking it back
  r = await call("/api/telegram-center-v43/vote", { method: "POST", user: FAN, body: { game_pk: GAME, event_id: 101, on: false } });
  assert.deepEqual([r.body.n, r.body.mine], [1, false]);
  r = await call("/api/telegram-center-v43/vote", { method: "POST", user: FAN, body: { game_pk: GAME, event_id: 101, on: false } });
  assert.equal(r.body.n, 1, "taking back what is not there changes nothing");

  // a goal the NHL does not know, a broken body, the NHL down
  r = await call("/api/telegram-center-v43/vote", { method: "POST", user: FAN, body: { game_pk: GAME, event_id: 999, on: true } });
  assert.deepEqual([r.status, r.body.error], [404, "goal_not_found"]);
  assert.equal(raw.prepare("SELECT COUNT(*) n FROM goal_votes WHERE event_id=999").get().n, 0, "no vote for a goal that is not there");
  assert.equal((await call("/api/telegram-center-v43/vote", { method: "POST", user: FAN, body: { game_pk: "x", event_id: 1 } })).status, 400);
  nhlDown = true;
  assert.equal((await call("/api/telegram-center-v43/vote", { method: "POST", user: FAN, body: { game_pk: GAME + 1, event_id: 5 } })).status, 502);
  nhlDown = false;

  // a goal without a clip yet: kept, and checked again on the next 🔥 so the clip comes into the week list when it is ready
  r = await call("/api/telegram-center-v43/vote", { method: "POST", user: FAN, body: { game_pk: GAME, event_id: 202, on: true } });
  assert.equal(r.body.n, 1);
  const before = nhlAsked.length;
  await call("/api/telegram-center-v43/vote", { method: "POST", user: FAN3, body: { game_pk: GAME, event_id: 202, on: true } });
  assert.equal(nhlAsked.length, before + 1);

  // the numbers of a batch of goals: everybody sees them, only a signed-in fan sees his own
  const keys = `${GAME}:101,${GAME}:202,${GAME}:303,bad`;
  const g = await call(`/api/telegram-center-v43/votes?goals=${encodeURIComponent(keys)}`);
  assert.equal(g.status, 200);
  assert.deepEqual(plain(g.body), { ok: true, signed_in: false, votes: { [`${GAME}:101`]: { n: 1, mine: false }, [`${GAME}:202`]: { n: 2, mine: false }, [`${GAME}:303`]: { n: 0, mine: false } } });
  const m = await call(`/api/telegram-center-v43/votes?goals=${encodeURIComponent(keys)}`, { user: FAN2 });
  assert.deepEqual(plain(m.body.votes[`${GAME}:101`]), { n: 1, mine: true });
  assert.deepEqual(plain(m.body.votes[`${GAME}:202`]), { n: 2, mine: false });

  // the best goals of the week: by the number of 🔥, the week is the one of the first 🔥
  raw.prepare("UPDATE goal_vote_goals SET first_vote_at='2026-12-14 08:00:00'").run();
  raw.prepare("INSERT INTO goal_vote_goals(game_pk,event_id,votes,scorer_ru,first_vote_at) VALUES(?,?,?,?,?)").run(GAME - 7, 9, 5, "Прошлая неделя", "2026-12-10 18:00:00");
  raw.prepare("INSERT INTO goal_vote_goals(game_pk,event_id,votes,scorer_ru,first_vote_at) VALUES(?,?,?,?,?)").run(GAME - 8, 9, 0, "Без огоньков", "2026-12-14 09:00:00");
  const w = await call("/api/telegram-center-v43/week", { user: FAN3 });
  assert.equal(w.status, 200);
  assert.deepEqual([w.body.week.first_day, w.body.week.last_day], ["2026-12-14", "2026-12-20"]);
  assert.deepEqual(w.body.week.goals.map((x) => [x.key, x.votes, x.mine]), [[`${GAME}:202`, 2, true], [`${GAME}:101`, 1, false]], "the most 🔥 first; a goal without 🔥 is not there");
  assert.equal(w.body.week.goals[1].scorer_ru, "Кирилл Капризов");
  assert.deepEqual(w.body.previous.goals.map((x) => x.scorer_ru), ["Прошлая неделя"]);

  // the routes
  assert.equal((await call("/api/telegram-center-v43/vote")).status, 405);
  assert.equal((await call("/api/telegram-center-v43/week", { method: "POST" })).status, 405);
  assert.equal((await call("/api/telegram-center-v43/nope")).status, 404);
  assert.equal(await handleTelegramCenterV43(new Request("https://x.test/other"), env, "/other"), null);
  assert.equal((await handleTelegramCenterV43(new Request("https://x.test/api/telegram-center-v43/week"), {}, "/api/telegram-center-v43/week")).status, 503, "no database: a clear answer");
}

// ---- 3) the app: the script is in both looks ----------------------------------------------------------------------------------------
const script = await (await handleTelegramCenterV43(new Request(`https://x.test${SCRIPT_PATH}`), {}, SCRIPT_PATH)).text();
assert.match(script, /^\(function\(\)\{const __name=/);
assert.doesNotThrow(() => new Function(script));
assert.equal((await handleTelegramCenterV43(new Request(`https://x.test${SCRIPT_PATH}`, { method: "POST" }), {}, SCRIPT_PATH)).status, 405);
{
  const tag = `<script src="/telegram-app/v43-votes.js?build=${BUILD}"></script>`;
  for (const path of ["/app", "/telegram-app-classic"]) {
    const page = await (await handleTeamCurrentRequest(new Request(`https://x.test${path}`), {}, path)).text();
    assert.ok(page.includes(tag), `${path} has the 🔥`);
    assert.ok(page.indexOf("v43-votes.js") > page.indexOf("v41-first.js") && page.indexOf("v43-votes.js") < page.indexOf("game-follow.js"));
  }
  assert.equal((await handleTeamCurrentRequest(new Request(`https://x.test${SCRIPT_PATH}`), {}, SCRIPT_PATH)).status, 200, "reachable through the main router");
}

// ---- 4) the screen ------------------------------------------------------------------------------------------------------------------
const HOME = `<section class="v27Home"><div class="v27Sec" data-sec="goals" style="order:3"><div class="v27Shelf">
<button type="button" class="v27Goal" data-v27-goal="0" data-v27-key="${GAME}:101"><span class="v27Poster"></span><span class="nm">Капризов</span></button>
<button type="button" class="v27Goal" data-v27-goal="1" data-v27-key="${GAME}:202"><span class="v27Poster"></span><span class="nm">Макдэвид</span></button>
<article class="v27Goal v27Slide" data-v27-key="${GAME}:303"><div class="v27FireSlot" data-v43-slot></div></article>
<button type="button" class="v27Goal v27GoalAll" data-v27-goals-all="1">все голы</button></div></div><div class="v27Sec" data-sec="news" style="order:5"></div></section>
<div class="v26List" data-v26-game="${GAME}"><div class="v26Goal" data-goal="101"><div class="v26Row"><div class="v26Right"><b class="v26GoalScore">0:1</b></div></div></div></div>`;
const WEEK = (goals, prev = []) => ({ ok: true, week: { first_day: "2026-12-14", last_day: "2026-12-20", goals }, previous: { first_day: "2026-12-07", last_day: "2026-12-13", goals: prev } });
const best = (key, votes, name, mine = false) => ({ key, votes, mine, scorer_ru: name, away_tri: "EDM", home_tri: "MIN", away_score: 0, home_score: 1, period: "1-й", time: "04:12", clip_url: `https://clips.test/${key}.mp4`, poster_url: null });
function makeApp({ signed = true, week = WEEK([]), fail = false } = {}) {
  const dom = new JSDOM(`<!doctype html><html><head></head><body><main id="view">${HOME}</main></body></html>`, { url: "https://x.test/app", runScripts: "outside-only", pretendToBeVisual: true });
  const { window } = dom, { document } = window;
  const calls = [], opened = [];
  const server = { [`${GAME}:101`]: { n: 4, mine: false }, [`${GAME}:202`]: { n: 0, mine: false } };
  // a tile of the feed opens its video on a tap, like v27 does (on document)
  document.addEventListener("click", (e) => { const t = e.target.closest("[data-v27-goal]"); if (t) opened.push(t.dataset.v27Goal); });
  window.HOHAuth = { signedIn: () => signed, needLogin: (t) => `<div class="hohNeedLogin"><p>${t}</p><button data-hoh-login>Войти</button></div>` };
  window.HOHV15 = {
    state: {},
    api: async (url, opt = {}) => {
      calls.push(`${opt.method || "GET"} ${url}${opt.body ? ` ${opt.body}` : ""}`);
      await tick(5);
      if (fail) throw new Error("HTTP 503");
      if (url.startsWith("/api/telegram-center-v43/votes")) {
        const keys = decodeURIComponent(url.split("goals=")[1]).split(",");
        return { ok: true, votes: Object.fromEntries(keys.map((k) => [k, server[k] || { n: 0, mine: false }])) };
      }
      if (url === "/api/telegram-center-v43/vote") {
        const b = JSON.parse(opt.body), k = `${b.game_pk}:${b.event_id}`, s = server[k] || { n: 0, mine: false };
        if (b.on && !s.mine) server[k] = { n: s.n + 1, mine: true };
        if (!b.on && s.mine) server[k] = { n: s.n - 1, mine: false };
        return { ok: true, key: k, ...(server[k] || s) };
      }
      if (url === "/api/telegram-center-v43/week") return week;
      throw new Error("unknown");
    },
  };
  window.eval(script);
  const fire = (key, within = document) => within.querySelector(`.v43Fire[data-v43-key="${key}"]`);
  return { window, document, calls, opened, fire, server };
}
{
  const { window, document, calls, opened, fire } = makeApp();
  await tick(250);
  const tile = document.querySelector(`.v27Goal[data-v27-key="${GAME}:101"]`);
  const onTile = fire(`${GAME}:101`, tile);
  assert.ok(onTile, "a 🔥 on every tile of the feed");
  assert.equal(onTile.tagName, "SPAN", "no button inside the button of the tile");
  assert.equal(onTile.getAttribute("role"), "button");
  assert.equal(onTile.querySelector("span").textContent, "4", "the number of 🔥 is shown");
  assert.equal(onTile.getAttribute("aria-pressed"), "false");
  assert.ok(fire(`${GAME}:202`, document.querySelector(`.v27Goal[data-v27-key="${GAME}:202"]`)).classList.contains("zero"), "no 🔥 yet: only the flame");
  assert.equal(document.querySelector(".v27GoalAll .v43Fire"), null, "not on the «all goals» tile");
  const onMatch = document.querySelector(`.v26List .v26Right .v43Fire[data-v43-key="${GAME}:101"]`);
  assert.ok(onMatch && onMatch.tagName === "BUTTON", "and under the goal on the page of the match");
  assert.equal(calls.filter((c) => c.startsWith("GET /api/telegram-center-v43/votes")).length, 1, "one request for all the goals of the screen");

  // my 🔥: at once on every copy of the goal, the stick and the puck play, the tile does not open its video
  onTile.click();
  assert.equal(opened.length, 0, "the tap is the 🔥, not the video");
  assert.ok(onTile.classList.contains("on") && onMatch.classList.contains("on"));
  assert.equal(onMatch.querySelector("span").textContent, "5");
  assert.ok(onTile.querySelector(".v43Burst .v43Stick") && onTile.querySelector(".v43Burst .v43Puck"), "the stick hits the puck");
  await tick(30);
  assert.ok(calls.includes(`POST /api/telegram-center-v43/vote {"game_pk":${GAME},"event_id":101,"on":true}`));
  assert.equal(onTile.getAttribute("aria-pressed"), "true");
  await tick(1000);
  assert.equal(onTile.querySelector(".v43Burst"), null, "the animation leaves");
  // the second tap takes it back
  onMatch.click();
  await tick(30);
  assert.ok(calls.includes(`POST /api/telegram-center-v43/vote {"game_pk":${GAME},"event_id":101,"on":false}`));
  assert.ok(!onTile.classList.contains("on"));
  assert.equal(onTile.querySelector("span").textContent, "4");
  // the tile itself still opens its video
  tile.querySelector(".nm").click();
  assert.deepEqual(opened, ["0"]);

  // the big «Топовый гол»: in a card of the feed and in the window of the goal, one vote and one number
  const card = document.querySelector(`article[data-v27-key="${GAME}:303"]`);
  const big = card.querySelector("[data-v43-slot]>.v43Fire.big");
  assert.ok(big && big.tagName === "BUTTON");
  assert.equal(big.querySelector("b").textContent, "Топовый гол");
  const win = document.createElement("div");
  win.innerHTML = `<div class="v27OvBox" data-v27-key="${GAME}:303"><div data-v43-slot></div></div>`;
  document.body.appendChild(win);
  await tick(200);
  const inWin = win.querySelector("[data-v43-slot]>.v43Fire.big");
  inWin.click();
  await tick(30);
  assert.ok(big.classList.contains("on") && big.classList.contains("big") && inWin.classList.contains("on"));
  assert.deepEqual([big, inWin].map((b) => b.querySelector("span").textContent), ["1", "1"]);
  win.remove();

  // «Лучшие голы недели»: under the feed, with an invitation while there is nothing
  const box = document.getElementById("v43Best");
  assert.ok(box, "the block is on the home screen");
  assert.equal(box.previousElementSibling.dataset.sec, "goals", "right under the goals feed");
  assert.equal(box.style.order, "3");
  assert.match(box.textContent, /Лучшие голы недели.*один болельщик — один огонёк/s);
  // the older layer redraws the home screen: the block comes back
  document.getElementById("view").innerHTML = HOME;
  await tick(250);
  assert.ok(document.getElementById("v43Best"));
  assert.ok(fire(`${GAME}:101`, document.querySelector(".v27Goal")), "and the 🔥 on the new tiles");
  window.close();
}
{
  // the week list: the best three (owner 2026-12-14), the first one marked, its 🔥 works like any other; on a quiet Monday the last week is shown
  const goals = Array.from({ length: 7 }, (_, i) => best(`${GAME}:${300 + i}`, 20 - i, `Игрок ${i + 1}`, i === 1));
  const { window, document, calls } = makeApp({ week: WEEK(goals) });
  await tick(250);
  const rows = [...document.querySelectorAll("#v43Best .v43Row")];
  assert.equal(rows.length, 3);
  assert.ok(rows[0].classList.contains("top"));
  assert.match(rows[0].textContent, /1.*Игрок 1.*EDM 0:1 MIN · 1-й 04:12.*20/s);
  assert.match(document.querySelector("#v43Best .v43BestHead small").textContent, /14 дек – 20 дек/);
  const mine = rows[1].querySelector(".v43Fire");
  assert.ok(mine.classList.contains("on"), "my 🔥 in the list");
  mine.click();
  await tick(30);
  assert.ok(calls.some((c) => c.includes(`"event_id":301,"on":false`)));
  document.querySelector("#v43Best .v43Row [data-v43-play]").click();
  assert.equal(document.querySelector(".v43Player video").getAttribute("src"), `https://clips.test/${GAME}:300.mp4`, "the clip plays");
  await tick(200);
  assert.ok(document.querySelector(".v43Player .v43Fire.big"), "with the big 🔥 under it");
  document.querySelector(".v43Player [data-v43-close]").click();
  assert.equal(document.querySelector(".v43Player"), null);
  window.close();
  const monday = makeApp({ week: WEEK([], [best(`${GAME}:9`, 9, "Лучший прошлой")]) });
  await tick(250);
  assert.match(monday.document.querySelector("#v43Best .v43BestHead b").textContent, /Лучшие голы прошлой недели/);
  monday.window.close();
}
{
  // a guest: an invitation to sign in, no vote
  const { window, document, calls, fire } = makeApp({ signed: false });
  await tick(250);
  fire(`${GAME}:101`).click();
  const sheet = document.querySelector(".v43Sheet");
  assert.ok(sheet && sheet.querySelector("[data-hoh-login]"), "the button to sign in");
  assert.match(sheet.textContent, /Один болельщик — один огонёк/);
  assert.ok(!calls.some((c) => c.startsWith("POST")));
  document.body.click();
  assert.equal(document.querySelector(".v43Sheet"), null, "a tap elsewhere closes it");
  window.close();
  // the server is down: the numbers stay as they were, nothing breaks
  const down = makeApp({ fail: true });
  await tick(250);
  const b = down.fire(`${GAME}:101`);
  assert.ok(b && b.classList.contains("zero"));
  b.click();
  await tick(40);
  assert.ok(!b.classList.contains("on"), "the 🔥 that did not reach the server is taken back");
  down.window.close();
}

// clips kept with the old sslip.io address are given with today's address of the clip files (2026-12-14)
assert.equal(rebaseClip("https://109-172-113-187.sslip.io/live/20261213/cbj-nyr/tg/a.mp4", "https://hoh.winpro.media"), "https://hoh.winpro.media/live/20261213/cbj-nyr/tg/a.mp4");
assert.equal(rebaseClip("https://109-172-113-187.sslip.io/vod/20261213/cbj-nyr/_thumbs/a.jpg", "https://hoh.winpro.media"), "https://hoh.winpro.media/vod/20261213/cbj-nyr/_thumbs/a.jpg");
assert.equal(rebaseClip("https://vk.com/video1", "https://hoh.winpro.media"), "https://vk.com/video1");
assert.equal(rebaseClip(null, "https://hoh.winpro.media"), null);

console.log("votes v43 validation passed");
