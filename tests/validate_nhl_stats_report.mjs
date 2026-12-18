// The reader of the NHL stats reports and the three pages that rank a player in the league with it: the ranks of the player
// page (v15), the player analytics (v6), the advised team-mates (v7). The fake NHL keeps the rules of 2026-12-17: at most 100
// rows, and a 400 to any other form of the request.
import assert from "node:assert/strict";
import { fetchStatsReport, leagueSeason } from "../cloudflare-worker/src/nhl-stats-report.js";
import { handleTelegramCenterV15PlayerData } from "../cloudflare-worker/src/telegram-center-v15-player-data.js";
import { handleTelegramCenterProductV6 } from "../cloudflare-worker/src/telegram-center-product-v6.js";
import { handleTelegramCenterV7 } from "../cloudflare-worker/src/telegram-center-v7.js";

// 250 skaters: player N has N points; the team of the star (250) is EDM with 248, 240, 5
const EDM = new Set([250, 248, 240, 5]);
const SKATERS = Array.from({ length: 250 }, (_, i) => ({ playerId: i + 1, points: i + 1, goals: i + 1, assists: 0, shots: 2 * i, gamesPlayed: 30, teamAbbrevs: EDM.has(i + 1) ? "EDM" : "BOS" }));
const GOALIES = [{ playerId: 900, wins: 20, savePct: 0.93, goalsAgainstAverage: 2, shutouts: 3, teamAbbrevs: "EDM" }, { playerId: 901, wins: 25, savePct: 0.9, goalsAgainstAverage: 3, shutouts: 1, teamAbbrevs: "BOS" }];
const nhl = { asked: 0, atOnce: 0, max: 0, down: false, cut: false };
const fake = async (url) => {
  const u = new URL(url), q = u.searchParams;
  if (u.hostname !== "api.nhle.com") return new Response("{}", { status: 404 });
  nhl.asked++;
  nhl.max = Math.max(nhl.max, ++nhl.atOnce);
  await new Promise((r) => setTimeout(r, 2));
  nhl.atOnce--;
  const refuse = (why) => new Response(JSON.stringify({ message: `Unsupported request (${why})` }), { status: 400 });
  if (nhl.down) return new Response("", { status: 503 });
  const limit = Number(q.get("limit")), start = Number(q.get("start"));
  if (!(limit >= 1 && limit <= 100)) return refuse("PAGINATION");
  if (q.get("sort") !== '[{"property":"playerId","direction":"ASC"}]') return refuse("SORT");
  if (!/^gameTypeId=\d and seasonId<=\d{8} and seasonId>=\d{8}$/.test(q.get("cayenneExp"))) return refuse("CANONICAL_ORDER");
  const all = u.pathname.endsWith("/goalie/summary") ? GOALIES : SKATERS;
  return new Response(JSON.stringify({ data: nhl.cut && start ? [] : all.slice(start, start + limit), total: all.length }), { status: 200 });
};

// ---- 1) the reader ------------------------------------------------------------------------------------------------------------
assert.equal((await fetchStatsReport(fake, "skater/summary", { from: "20252026" })).length, 250);
assert.deepEqual([nhl.asked, nhl.max], [3, 1], "three pages, one by one for the maintenance");
nhl.asked = 0;
assert.equal((await fetchStatsReport(fake, "skater/summary", { from: "20252026", parallel: 4 })).length, 250);
assert.deepEqual([nhl.asked, nhl.max], [3, 2], "the first page tells the total, the others are asked together, none past the end");
nhl.cut = true;
await assert.rejects(fetchStatsReport(fake, "skater/summary", { from: "20252026", parallel: 4 }), /incomplete_100_of_250/);
nhl.cut = false;

// ---- 2) the season of the league is kept for ten minutes; a failure is not kept -------------------------------------------------
const T = Date.parse("2026-12-18T10:00:00Z");
nhl.down = true;
await assert.rejects(leagueSeason("skater/summary", "20242025", { fetcher: fake, now: T }), /_503/);
nhl.down = false;
nhl.asked = 0;
await leagueSeason("skater/summary", "20242025", { fetcher: fake, now: T });
await leagueSeason("skater/summary", "20242025", { fetcher: fake, now: T + 9 * 60 * 1000 });
assert.equal(nhl.asked, 3, "the next visitor does not ask the NHL again");
await leagueSeason("skater/summary", "20242025", { fetcher: fake, now: T + 11 * 60 * 1000 });
assert.equal(nhl.asked, 6);

// ---- 3) the pages of the app ----------------------------------------------------------------------------------------------------
globalThis.fetch = fake;
const position = (id) => (id >= 900 ? "G" : "C");
const env = { DB: { prepare: (sql) => ({ bind: (...args) => ({
  first: async () => (/FROM players/.test(sql) ? { player_id: args[0], current_team_tri: "EDM", position_code: position(args[0]), country: "CAN" } : null),
  all: async () => ({ results: /p\.player_id IN/.test(sql) ? args.map((player_id) => ({ player_id })) : /ORDER BY full_name_en LIMIT 3/.test(sql) ? [{ player_id: 777 }] : [] }),
  run: async () => ({}),
}) }) } };
const ask = async (handler, path) => {
  const response = await handler(new Request(`https://x${path}`), env, path.split("?")[0]);
  return { status: response.status, body: await response.json() };
};
const ranks = await ask(handleTelegramCenterV15PlayerData, "/api/telegram-center-v15/players/240/season/20262027/ranks");
assert.deepEqual([ranks.status, ranks.body.total, ranks.body.team_total, ranks.body.ranks.league.points_rank, ranks.body.ranks.team.points_rank], [200, 250, 4, 11, 3], "among the whole league, not among the first 100 rows");
const skater = await ask(handleTelegramCenterProductV6, "/api/telegram-center-v6/players/240/analytics?season=20262027");
assert.deepEqual([skater.status, skater.body.stats?.points, skater.body.ranks.points], [200, 240, { league: 11, team: 3 }]);
const goalie = await ask(handleTelegramCenterProductV6, "/api/telegram-center-v6/players/900/analytics?season=20262027");
assert.deepEqual([goalie.body.ranks.wins.league, goalie.body.ranks.savePct.league, goalie.body.ranks.goalsAgainstAverage.league], [2, 1, 1]);
const advised = await ask(handleTelegramCenterV7, "/api/telegram-center-v7/players/250/suggestions");
assert.deepEqual(advised.body.related.map((p) => p.player_id), [248, 240, 5], "the best scorers of his team");

console.log("nhl stats report validation passed");
