// The way of a goal: the scorer → his team → a team-mate → all the way back to the same place, and the best scorers of a team.
// The names here are invented for the test.
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { handleTelegramCenterV15CoreUi } from "../cloudflare-worker/src/telegram-center-v15-core-ui.js";
import { handleTelegramCenterV26, loadTeamLeaders } from "../cloudflare-worker/src/telegram-center-v26-goals.js";
import { SCRIPT_PATH, handleTelegramCenterV44 } from "../cloudflare-worker/src/telegram-center-v44-bracket.js";
import { TOURNAMENT as T, truthOf } from "../cloudflare-worker/src/telegram-center-v44-bracket-data.js";

const plain = (v) => JSON.parse(JSON.stringify(v)), wait = (ms = 20) => new Promise((r) => setTimeout(r, ms));

// ---- 1) back through several pages: the same elements, the same place ---------------------------------------------------------------------
{
  const path = "/telegram-app/v15-core.js", code = await handleTelegramCenterV15CoreUi(new Request(`https://x.test${path}`), path).text();
  const w = new JSDOM('<!doctype html><body><div id="tabs"><button class="tab active" data-tab="games"></button></div><div id="view"></div></body>', { runScripts: "outside-only", url: "https://x.test/app" }).window;
  let y = 0;
  Object.defineProperty(w, "scrollY", { get: () => y });
  w.scrollTo = (_, v) => { y = v; };
  w.requestAnimationFrame = (f) => w.setTimeout(f, 1);
  w.fetch = async () => ({ ok: true, json: async () => ({ ok: true }) });
  w.eval(code);
  const H = w.HOHV15, view = w.document.getElementById("view"), done = [];
  view.innerHTML = '<p id="home">home</p>';
  const home = view.firstChild;
  y = 140; H.keep(() => done.push("home"));
  assert.equal(y, 0, "the next page starts from its top");
  view.innerHTML = '<p id="team">team</p>';
  const team = view.firstChild;
  y = 90; H.keep();
  view.innerHTML = "<p>mate</p>";
  H.goBack();
  assert.ok(view.firstChild === team && y === 90, "first the team, where it was left");
  assert.deepEqual(done, []);
  H.goBack();
  assert.ok(view.firstChild === home && y === 140, "then the home page, the very same elements");
  assert.deepEqual(done, ["home"]);
  assert.equal(H.state.returnTo, null, "nothing is left to go back to");
  // the heading over the page comes back a moment later: the page is held at its place, until a finger moves it
  let over = 0;
  view.getBoundingClientRect = () => ({ top: over - y });
  over = 53; y = 140; H.keep();
  view.innerHTML = "<p>player</p>";
  over = 87; H.goBack();
  await wait();
  assert.equal(y, 174);
  over = 53; await wait();
  assert.equal(y, 140);
  w.dispatchEvent(new w.Event("touchstart")); y = 300; await wait();
  assert.equal(y, 300, "a finger is never fought");
  w.close();
}

// ---- 2) the best scorers of a team --------------------------------------------------------------------------------------------------------
{
  const man = (playerId, goals, assists, gamesPlayed = 30) => ({ playerId, firstName: { default: "Test" }, lastName: { default: `P${playerId}` }, positionCode: "C", gamesPlayed, goals, assists, points: goals + assists });
  const asked = [], load = async (url) => { asked.push(url); return { skaters: [man(1, 1, 9), man(2, 6, 4), man(3, 0, 0), man(4, 20, 20), man(5, 1, 1), man(6, 2, 1), man(7, 1, 3)] }; };
  const d = await loadTeamLeaders({}, "EDM", { now: Date.parse("2026-12-28T12:00:00Z"), load });
  assert.match(asked[0], /\/club-stats\/EDM\/20262027\/2$/, "the regular season only");
  assert.deepEqual(d.players.map((p) => p.player_id), [4, 2, 1, 7, 6], "by points, then by goals; five of them");
  assert.deepEqual([d.players[0].goals, d.players[0].assists, d.players[0].points, d.players[0].name_ru, d.players[0].name_en], [20, 20, 40, null, "Test P4"]);
  assert.deepEqual((await loadTeamLeaders({}, "EDM", { load: async () => ({}) })).players, [], "no numbers yet: an empty list, nothing made up");
  const path = "/api/telegram-center-v26/teams/EDM/leaders";
  assert.equal((await handleTelegramCenterV26(new Request(`https://x.test${path}`, { method: "POST" }), {}, path)).status, 405);
}

// ---- 3) МЧМ: a player to follow → his team → back to him → back to the games ----------------------------------------------------------------
{
  const w = new JSDOM('<!doctype html><html data-v42-tab="home"><body><div id="v42Top"><div id="v42Bar"></div></div><div id="view"></div><nav id="v42Nav"><button data-v42-tab="home"></button><button data-v42-tab="matches"></button></nav></body></html>', { runScripts: "outside-only", url: "https://x.test/app" }).window;
  w.HTMLCanvasElement.prototype.getContext = () => null;
  w.HOHAuth = { signedIn: () => false, needLogin: () => "" };
  const man = { id: "can-test", name_ru: "Тест Игрок", name_en: "Test Player", number: 9, position: "F", club: null, draft: null };
  w.HOHV15 = { api: async (p) => plain(
    p.endsWith("/stars") ? { ok: true, now: "2026-12-28T12:00:00Z", items: [{ id: man.id, team: "CAN", name_ru: man.name_ru, name_en: man.name_en, why: "Надежда", games: 2, goals: 0, assists: 0, photo: null, next: { state: "wait", start: null, opp: null } }] }
    : p.endsWith("/goals") ? { ok: true, day: null, items: [], waiting: [] }
    : p.endsWith("/games") ? { ok: true, now: "2026-12-28T12:00:00Z", games: T.games.map((g) => ({ ...g, open: false, result: null, my: null })) }
    : p.includes("/players/") ? { ok: true, player: { ...man, team: "CAN", season: [] } }
    : /\/teams\/CAN$/.test(p) ? { ok: true, team: { code: "CAN", status: "final" }, players: [man] }
    : p.endsWith("/teams") ? { ok: true, teams: [{ code: "CAN", players: 1, status: "final" }] }
    : { ok: true, signed_in: false, locked: true, truth: truthOf(T, []), test: null, my: null, fill: { games: [] } }) };
  w.eval(await (await handleTelegramCenterV44(new Request(`https://x.test${SCRIPT_PATH}`), {}, SCRIPT_PATH)).text());
  const $ = (s) => w.document.querySelector(s);
  const tap = async (s) => { const el = $(s); assert.ok(el, `no ${s}`); el.dispatchEvent(new w.MouseEvent("click", { bubbles: true, cancelable: true })); await wait(); };
  await wait();
  // «Главное» is put aside with the card inside (V15.keep) and comes back: one card, not one more each time
  const view = $("#view"), home = w.document.createElement("div");
  for (let i = 0; i < 3; i += 1) {
    home.append($("#v44Card")); view.replaceChildren(home); await wait();
    view.innerHTML = "<p>player</p>";
    for (let t = 0; t < 100 && !$("#v44Card"); t += 1) await wait(); // the next painting of the layer, late on a slow machine
    assert.equal(w.document.querySelectorAll("#v44Card").length, 1, "the card is on the page while the player is open");
    view.replaceChildren(home); await wait(60);
    assert.equal(w.document.querySelectorAll("#v44Card").length, 1, "one card after the way back");
  }
  await tap("#v44Nav"); await wait(60);
  assert.match($(".v44Star").textContent, /Надежда[\s\S]*2 матча, 0 очков/, "no points is not a reason to leave him out");
  await tap(".v44Star");
  assert.match($("#v44Page h2").textContent, /Тест Игрок/);
  await tap("#v44Page [data-v44-team]");
  assert.match($("#v44Page h2").textContent, /Канада/);
  assert.ok($('[data-v44-player="can-test"]'), "the roster");
  await tap("[data-v44-close]");
  assert.match($("#v44Page h2").textContent, /Тест Игрок/, "back to the player he came from");
  await tap("[data-v44-close]");
  assert.ok($(".v44Star"), "and to the games");
  w.close();
}

console.log("goal path validation passed");
process.exit(0);
