// The stars of МЧМ (telegram-center-v44-stars.js) and the videos of its goals sent by the clip server.
import assert from "node:assert/strict";
import fs from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { TOURNAMENT as T, truthOf } from "../cloudflare-worker/src/telegram-center-v44-bracket-data.js";
import { FOLLOW, forgetPhotos, nextOf, photoOf, pickStars } from "../cloudflare-worker/src/telegram-center-v44-stars.js";
import { cleanClips, clipFor } from "../cloudflare-worker/src/telegram-center-v44-goals.js";
import { handleTelegramCenterV44 } from "../cloudflare-worker/src/telegram-center-v44-bracket.js";

const man = (id, team, name, draft = null, o = {}) => ({ player_id: id, team, name_en: name, name_ru: name, draft_overall: draft, ...o });
const goal = (team, scorer, assists = []) => ({ team, scorer, assists_json: JSON.stringify(assists) });

// ---- the players to follow: the list of the editor, whatever they score ------------------------------------------------------------------------
{
  const men = [man("a", "SWE", "Adam Ek", 40), man("b", "SWE", "Bo Dahl", 3), man("c", "FIN", "Ilmo Aho"), man("e", "SWE", "Carl Berg", 90), man("f", "SWE", "Olle Berg", 91)];
  const list = [{ id: "c", why: "1" }, { id: "gone", why: "2" }, { id: "b", why: "3" }, { id: "e", why: "4" }];
  const show = (goals) => pickStars(men, goals, list).map((x) => `${x.p.player_id}${x.g}${x.a}${x.why}`);
  assert.deepEqual(show([]), ["c001", "b003", "e004"], "the order of the list, no points is fine, one without a roster is left out");
  assert.deepEqual(show([goal("SWE", "Adam Ek", ["Bo Dahl"]), goal("SWE", "Berg"), goal("FIN", "Bo Dahl")]), ["c001", "b013", "e004"], "the best scorer is not added; two Bergs, another team: nobody");
  assert.ok(FOLLOW.length >= 5 && new Set(FOLLOW.map((x) => x.id)).size === FOLLOW.length && FOLLOW.every((x) => /^[a-z]{3}-[a-z-]+$/.test(x.id) && x.why && x.why.length <= 32));
  const rosters = fs.readdirSync(new URL("../migrations/", import.meta.url)).map((f) => fs.readFileSync(new URL(`../migrations/${f}`, import.meta.url), "utf8")).join("\n");
  for (const x of FOLLOW) assert.ok(rosters.includes(`'${x.id}'`), `${x.id} is in the rosters`);
}

// ---- the next game ---------------------------------------------------------------------------------------------------------------------------
{
  const start = "2026-12-28T18:00:00Z", at = Date.parse(start), H = 3600000;
  const g = (o) => ({ no: 1, stage: "GR", start, home: "SWE", away: "FIN", result: null, ...o });
  const truth = { places: {}, out: [] };
  assert.deepEqual(nextOf("FIN", [g()], truth, at - H), { state: "next", start, opp: "SWE" });
  assert.equal(nextOf("FIN", [g()], truth, at + H).state, "live");
  assert.equal(nextOf("FIN", [g()], truth, at + 4 * H).state, "over", "the result is late: the played game is not called the next one");
  assert.equal(nextOf("FIN", [g({ result: {} })], truth, at).state, "over");
  const quarter = g({ stage: "QF", home: null, away: null });
  assert.deepEqual(nextOf("FIN", [quarter], truth, at - H), { state: "wait", start: null, opp: null }, "the pair is not known: no opponent is guessed");
  assert.equal(nextOf("FIN", [quarter], { places: {}, out: ["FIN"] }, at - H).state, "over");
  const fifth = { places: { A: ["CAN", "USA", "CZE", "SUI", "FIN"] }, out: [] };
  assert.equal(nextOf("FIN", [quarter], fifth, at - H).state, "over");
  assert.equal(nextOf("FIN", [quarter, g({ stage: "RG", home: null, away: null })], fifth, at - H).state, "wait");
  assert.ok(truthOf(T, []).places && Array.isArray(truthOf(T, []).out), "the shape nextOf reads");
}

// ---- the photo -------------------------------------------------------------------------------------------------------------------------------
{
  forgetPhotos();
  let asked = 0;
  const says = (status) => async (url) => { asked += 1; assert.match(url, /^https:\/\/assets\.nhle\.com\/mugs\/nhl\/20262027\/TOR\/\d+\.png$/); return { status }; };
  const p = (id) => man("x", "SWE", "X", 1, { nhl_id: id, nhl_rights: "TOR" });
  assert.match(await photoOf(p(1), 0, says(200)), /TOR\/1\.png$/);
  await photoOf(p(1), 1000, says(500));
  assert.equal(asked, 1, "asked once");
  assert.equal(await photoOf(p(2), 0, says(302)), null, "the grey figure is not a photo");
  assert.equal(await photoOf(p(3), 0, async () => { throw new Error("offline"); }), null);
  assert.equal(await photoOf(man("x", "SWE", "X"), 0, says(200)), null);
}

// ---- which clip belongs to a goal --------------------------------------------------------------------------------------------------------------
{
  const clip = { teams: ["USA", "GER"], day: "20261226", team: "USA", second: 100, file: "20261226/usa-ger/a.mp4?v=1", poster: "20261226/usa-ger/a.jpg?v=1", duration: 40 };
  const [c] = cleanClips({ clips: [clip] }), game = { home: "GER", away: "USA", start: "2026-12-26T18:00:00Z" };
  assert.equal(clipFor([c], game, { team: "USA", second: 100 }), c);
  assert.equal(clipFor([c], game, { team: "USA", second: 101 }), null, "a second off: no video rather than a wrong one");
  assert.equal(clipFor([c], game, { team: "GER", second: 100 }), null);
  assert.equal(clipFor([c], { ...game, home: "CAN" }, { team: "USA", second: 100 }), null);
  assert.equal(clipFor([c], { ...game, start: "2027-01-03T18:00:00Z" }, { team: "USA", second: 100 }), null, "the same pair in the play-offs");
  assert.deepEqual(cleanClips({ clips: [{ ...clip, file: "../../etc/x.mp4" }, { ...clip, file: "https://x.test/a.mp4" }, { ...clip, second: "x" }] }), []);
  assert.equal(cleanClips({ clips: [{ ...clip, poster: "javascript:1" }] })[0].poster, null);
  assert.deepEqual([cleanClips(null), cleanClips({})], [null, null]);
}

// ---- the API ---------------------------------------------------------------------------------------------------------------------------------
{
  const migration = (file) => fs.readFileSync(new URL(`../migrations/${file}`, import.meta.url), "utf8");
  const raw = new DatabaseSync(":memory:");
  raw.exec(migration("0001_hoh_data_core.sql").match(/CREATE TABLE IF NOT EXISTS telegram_users \([\s\S]*?\n\);/)[0]);
  for (const f of ["0010_data_core_meta.sql", "0062_tournament_brackets.sql", "0063_tournament_players.sql", "0073_late_brackets.sql", "0074_tournament_goals.sql"]) raw.exec(migration(f));
  const stmt = (sql, args = []) => ({
    bind: (...a) => stmt(sql, a),
    all: async () => ({ results: raw.prepare(sql).all(...args) }),
    first: async () => raw.prepare(sql).get(...args) || null,
    run: async () => ({ meta: { changes: Number(raw.prepare(sql).run(...args).changes) } }),
  });
  const env = { DB: { prepare: (s) => stmt(s), batch: async (l) => { for (const s of l) await s.run(); return []; } } };
  const call = async (path, o) => { const r = await handleTelegramCenterV44(new Request(`https://x.test${path}`, o), env, path, { now: () => Date.parse("2026-12-26T06:00:00Z") }); return { status: r.status, body: await r.json() }; };
  const empty = await call("/api/telegram-center-v44/stars");
  assert.deepEqual([empty.status, empty.body.items], [200, []], "no rosters: no stars, no error");
  raw.prepare("INSERT INTO tournament_players(tournament,player_id,team,name_en,name_ru,name_ru_source,position,draft_overall,sources_json,updated_at) VALUES('wjc2027','can-landon-dupont','FIN','Ilmo Aho','Илмо Ахо','transcription','F',5,'[]','2026-12-20')").run();
  const one = (await call("/api/telegram-center-v44/stars")).body.items;
  assert.deepEqual(Object.keys(one[0]).sort(), ["assists", "games", "goals", "id", "name_en", "name_ru", "next", "photo", "team", "why"], "nothing else leaves the server");
  assert.deepEqual([one[0].name_ru, one[0].photo, one[0].next.state], ["Илмо Ахо", "/wjc-photos/can-landon-dupont.jpg", "next"], "our own photo goes with the id");
  const body = JSON.stringify({ clips: [] }), post = (ip) => call("/api/telegram-center-v44/clips", { method: "POST", body, headers: ip ? { "CF-Connecting-IP": ip } : {} });
  assert.equal((await post(null)).status, 403);
  assert.equal((await post("203.0.113.9")).status, 403, "a stranger cannot change the videos");
  assert.equal((await call("/api/telegram-center-v44/clips")).status, 405);
}
console.log("wjc stars v44: ok");
