// The page of a player of МЧМ (the owner, 2026-12-28): his photo, his recorded name and all his goals at the tournament.
// The names here are invented for the test.
import assert from "node:assert/strict";
import fs from "node:fs";
import { JSDOM } from "jsdom";
import { SCRIPT_PATH, handleTelegramCenterV44 } from "../cloudflare-worker/src/telegram-center-v44-bracket.js";
import { TOURNAMENT as T, truthOf } from "../cloudflare-worker/src/telegram-center-v44-bracket-data.js";
import { playerGoals } from "../cloudflare-worker/src/telegram-center-v44-goals.js";
import { MEDIA_FILE, ownPhotoCredit } from "../cloudflare-worker/src/telegram-center-v45-media.js";

const read = (f) => fs.readFileSync(new URL(`../${f}`, import.meta.url), "utf8"), wait = (ms = 20) => new Promise((r) => setTimeout(r, ms));

// ---- 1) our own files: each is there, says where it comes from, and belongs to a player of the rosters ----------------------------------
{
  const rosters = fs.readdirSync(new URL("../migrations/", import.meta.url)).filter((f) => /wjc2027_players/.test(f)).map((f) => read(`migrations/${f}`)).join("\n");
  for (const [list, key] of [["audio", "audio"], ["photos", "photo"]]) for (const [id, x] of Object.entries(JSON.parse(read(`state/wjc_player_${list}.json`)))) {
    assert.ok(rosters.includes(`'${id}'`), `${id} is in the rosters`);
    assert.ok(MEDIA_FILE.test(x[key]) && x[key].includes(id), x[key]);
    assert.ok(fs.statSync(new URL(`../cloudflare-worker/public${x[key]}`, import.meta.url)).size > 1000, x[key]);
    assert.match(x.source_url, /^https:\/\//, `${id}: the source`);
    if (/wikimedia/i.test(x.source_url)) { const c = ownPhotoCredit(id); assert.ok(c.author && c.licence && /^https:\/\//.test(c.licence_url), `${id}: a free photo names its author and licence`); }
  }
  assert.ok(!MEDIA_FILE.test("/player-audio/wjc/../../x.mp3") && !MEDIA_FILE.test("/wjc-photos/a/b.jpg"));
}

// ---- 2) the goals of one player: only his own, newest first, one without a video stays --------------------------------------------------
{
  const [a, b] = T.games.filter((g) => g.stage === "GR"), men = [{ player_id: "x-one", team: a.home, name_en: "Test One", name_ru: "Тест Один" }, { player_id: "x-two", team: a.home, name_en: "Test Two", name_ru: "Тест Два" }];
  const row = (g, n, scorer, second, h) => ({ game_no: g.no, n, team: a.home, scorer, second, assists_json: '["Test Two"]', tag: null, home_score: h, away_score: 0 });
  const day = a.start.slice(0, 10).replace(/-/g, ""), pair = `${a.home}-${a.away}`.toLowerCase();
  const clips = [{ teams: [a.home, a.away].sort().join("-"), day, team: a.home, second: 100, file: `${day}/${pair}/x.mp4`, poster: null, duration: 40 }];
  const db = { prepare: (q) => ({ bind: () => ({ all: async () => ({ results: /tournament_goals/.test(q) ? [row(a, 3, "Test One", 1300, 3), row(a, 2, "Test Two", 200, 2), row(a, 1, "One", 100, 1)] : men }), first: async () => ({ v: JSON.stringify(clips) }) }) }) };
  const results = [{ game_no: a.no, home: a.home, away: a.away, home_score: 3, away_score: 0 }];
  const d = await playerGoals(db, results, "x-one", "https://c.test");
  assert.deepEqual(d.items.map((x) => [x.key, Boolean(x.clip_url), x.time, x.period_short]), [[`w${a.no}:3`, false, "01:40", "2-й"], [`w${a.no}:1`, true, "01:40", "1-й"]]);
  assert.equal(d.items[0].start, a.start);
  assert.deepEqual((await playerGoals(db, [], "x-one")).items, [], "a result that was taken back takes its goals with it");
  assert.equal(await playerGoals(db, results, "x-none"), null);
  assert.ok(b);
}

// ---- 3) the page ------------------------------------------------------------------------------------------------------------------------
{
  const w = new JSDOM('<!doctype html><html data-v42-tab="home"><body><div id="v42Top"><div id="v42Bar"></div></div><div id="view"></div><nav id="v42Nav"><button data-v42-tab="home"></button><button data-v42-tab="matches"></button></nav></body></html>', { runScripts: "outside-only", pretendToBeVisual: true, url: "https://x.test/app" }).window;
  w.HTMLCanvasElement.prototype.getContext = () => null;
  w.HOHAuth = { signedIn: () => false, needLogin: () => "" };
  const played = [], wide = [];
  let quiet = false, media = {}, goals = [];
  w.Audio = function (u) { this.pause = () => {}; this.play = () => { played.push(u); return Promise.resolve(); }; };
  w.HOHV27 = { hidden: () => quiet, reel: () => "", full: (el, items) => wide.push(items[Number(el.dataset.v27Full)]) };
  const man = { id: "can-test", name_ru: "Тест Игрок", name_en: "Test Player", number: 9, position: "F", club: null, draft: null };
  const g = (o) => ({ key: "w1:1", team: "CAN", left: "CAN", right: "CZE", left_score: 1, right_score: 0, period_short: "1-й", time: "05:10", tag_ru: null, start: "2026-12-26T18:00:00Z", clip_url: "https://c.test/a.mp4", poster_url: "https://c.test/a.jpg", scorer_id: "can-test", ...o });
  w.HOHV15 = { api: async (p) => JSON.parse(JSON.stringify(
    p.endsWith("/stars") ? { ok: true, items: [] }
    : /\/players\/can-test\/goals$/.test(p) ? { ok: true, items: goals }
    : p.endsWith("/goals") ? { ok: true, day: null, items: [], waiting: [] }
    : p.endsWith("/games") ? { ok: true, now: "2026-12-28T12:00:00Z", games: T.games.map((x) => ({ ...x, open: false, result: null, my: null })) }
    : p.includes("/players/") ? { ok: true, player: { ...man, team: "CAN", season: [], ...media } }
    : /\/teams\/CAN$/.test(p) ? { ok: true, team: { code: "CAN", status: "final" }, players: [man] }
    : p.endsWith("/teams") ? { ok: true, teams: [{ code: "CAN", players: 1, status: "final" }] }
    : { ok: true, signed_in: false, locked: true, truth: truthOf(T, []), test: null, my: null, fill: null })) };
  w.eval(await (await handleTelegramCenterV44(new Request(`https://x.test${SCRIPT_PATH}`), {}, SCRIPT_PATH)).text());
  const S = w.HOHV44, $ = (q) => w.document.querySelector(`#v44Page ${q}`), tap = async (q) => { $(q).dispatchEvent(new w.MouseEvent("click", { bubbles: true, cancelable: true })); await wait(); };
  const open = async () => { S.state.data = {}; S.open("s"); await wait(); await tap('[data-v44-team="CAN"]'); $("[data-v44-player]"); w.document.getElementById("v44Page").scrollTop = 70; await tap("[data-v44-player]"); };
  assert.equal(w.document.getElementById("v44Card"), null, "too late to fill in the bracket: no line on «Главное»");
  await open();
  assert.ok(!$(".v44Man") && !$(".v44Say") && !$(".v44MG"), "no photo, no recording, no goals: nothing is shown in their place");
  await tap("[data-v44-close]");
  assert.equal(w.document.getElementById("v44Page").scrollTop, 70, "back at the same place of the roster");
  media = { photo: "/wjc-photos/can-test.jpg", pronunciation: { audio_url: "/player-audio/wjc/can-test.mp3" } }; goals = [g({ key: "w2:1", clip_url: null, poster_url: null }), g({})];
  await open();
  assert.equal($(".v44Man img").getAttribute("src"), "/wjc-photos/can-test.jpg");
  assert.ok(!$(".v44Cr"), "no line about the author without a free licence");
  await tap(".v44Say"); assert.deepEqual(played, ["/player-audio/wjc/can-test.mp3"]);
  assert.equal(w.document.querySelectorAll("#v44Page .v44MG").length, 2);
  assert.equal(w.document.querySelectorAll("#v44Page button.v44MG").length, 1, "only a goal with a video is a button");
  assert.match($(".v44Body").textContent, /Видео есть не для всех голов: 1 из 2/);
  await tap("button.v44MG"); assert.equal(wide[0].key, "w1:1"); assert.equal(wide[0].scorer_id, null, "his name does not lead to the page we are on");
  goals = [g({ clip_url: null, poster_url: null })]; await open(); assert.ok($(".v44MG") && !/не для всех голов/.test($(".v44Body").textContent), "«0 из 1» is not said");
  media = { ...media, photo_credit: { author: "A <b>", licence: "CC BY-SA 4.0", licence_url: "https://c.test/l", source_url: "javascript:1" } }; await open();
  assert.equal($(".v44Cr").textContent, "Фото: A <b>, Wikimedia Commons, CC BY-SA 4.0, кадрировано"); assert.equal($(".v44Cr").querySelectorAll("a").length, 1);
  quiet = true; await open(); assert.ok(!$(".v44MG") && /без спойлеров/.test($(".v44Body").textContent));
  media = { photo: "javascript:alert(1)", pronunciation: { audio_url: "/etc/passwd" } }; await open(); assert.ok(!$(".v44Man"), "only our files or a whole https address");
  w.close();
}
console.log("wjc player page: ok");
