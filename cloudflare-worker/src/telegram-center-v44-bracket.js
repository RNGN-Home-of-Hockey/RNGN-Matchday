// Live Center v44: «Сетка МЧМ-2027» (the owner, 2026-12-18: «заполните сетку этого турнира прямо в нашем приложении… наши комментаторы
// заполнили сетки… приходите, соревнуйтесь с нами»).
//   - a fan puts the teams of both groups in order and plays the play-off to the champion: one bracket for the whole tournament. Once
//     saved it cannot be changed (the owner, 2026-12-21). It may be filled in on any day before the final (the owner, 2026-12-27): then
//     what is decided stands as it is, and a stage that has started gives no points (the column scored of tournament_brackets)
//   - every single game is a guess apart from the bracket: the winner in one tap, the exact score if one likes (the owner, 2026-12-21).
//     It may be changed until that game starts
//   - a commentator (app_hosts) fills his own bracket in the same app, nobody does it for him; it is open to everybody at once.
//     The brackets of the other fans open with the first game
//   - the points are counted again from the results every time they change; they count for the level too (weekXpOf)
//   - the results: Wikipedia by the schedule, or an admin in the bot; what an admin typed is never overwritten
//   GET  /api/telegram-center-v44/bracket              my bracket, the results so far, is it still open
//   POST /api/telegram-center-v44/bracket              {bracket}
//   GET  /api/telegram-center-v44/games                the schedule, the results, my scores
//   POST /api/telegram-center-v44/games                {no, winner[, home_score, away_score]}: the winner alone is enough
//   GET  /api/telegram-center-v44/goals                the goals of the last game day (telegram-center-v44-goals.js)
//   POST /api/telegram-center-v44/clips                their videos, sent by the clip server
//   GET  /api/telegram-center-v44/stars                the stars and their next games (telegram-center-v44-stars.js)
//   GET  /api/telegram-center-v44/board                the table, the fans against the commentators
//   GET  /api/telegram-center-v44/brackets/<public id> the bracket of a commentator, or of a fan after the start
//   POST /api/telegram-center-v44/test                 {action}: only with BRACKET_TEST_MODE=1 (the test copy), 404 otherwise
// The bot (admins only): /wjc · /wjc Швеция Финляндия 3:2 от · /wjc чф SWE LAT 6:3 · /wjc_undo 12 · /wjc_pair 22 Швеция Латвия
import { bracketApp } from "./telegram-center-v44-bracket-ui.js";
import { TOURNAMENT as T, bracketRules, closeOf, factsOf, lockOf, maxOf, openParts, parseWiki, scoreOf, scorePick, testResults, truthOf } from "./telegram-center-v44-bracket-data.js";
import { cleanClips, cleanGames, fillGoals, goalsPayload, keepGoals, playerGoals, readGoals, saveClips } from "./telegram-center-v44-goals.js";
import { starsPayload } from "./telegram-center-v44-stars.js";
import { broadcastsNow } from "./telegram-center-v44-air.js";
import { clipsBaseOf } from "./telegram-center-v26-covers.js";
import { bodyText, fromClipServer } from "./telegram-center-v26-clip-push.js";
import { telegramAuth, upsertTelegramUser } from "./telegram-center-v29-predictions.js";
import { fanLabel } from "./telegram-center-v29-predictions-data.js";

export const SCRIPT_PATH = "/telegram-app/v44-bracket.js";
export const BUILD = "44.18"; // 44.18: the games played above the games to come, «Рейтинг» for the fans; 44.17: the tab made under the page of МЧМ is hidden until it is whole; 44.16: the author under a photo with a free licence; 44.15: one thin line on «Главное»; 44.14: the photo, the voice and the goals of a player; 44.13: one card on «Главное» after the way back from a player; 44.12: the players to follow, a name leads to the player and his team; 44.11: the tab waits for the line of v48; 44.10: the broadcast of the game that is on (v56); 44.9: the names of the teams for «Главное» (v56); 44.8: the commentators on the cards (v55); 44.7: the stars, the videos of the goals; 44.6: the bracket on any day of the tournament, the goals of the last game day
const API = "/api/telegram-center-v44";
const MAN_GOALS = /^\/api\/telegram-center-v44\/players\/([a-z0-9-]{5,80})\/goals$/;
const ONE = /^\/api\/telegram-center-v44\/brackets\/([a-f0-9]{16})$/;
export const BOARD_LIMIT = 100;
const MAX_BODY = 4000;
const WIKI = "https://en.wikipedia.org/w/api.php?action=parse&page=2027_World_Junior_Ice_Hockey_Championships&prop=wikitext&format=json&formatversion=2";
const FETCH_MS = 15000;
const RULES = bracketRules();
// everybody who has a bracket or a guess of a game, with the points of both. Three times the tournament
const ALL = `WITH p AS (SELECT telegram_user_id id,SUM(points) pts,MIN(updated_at) at FROM tournament_picks WHERE tournament=? GROUP BY 1),
  u AS (SELECT telegram_user_id id FROM tournament_brackets WHERE tournament=? UNION SELECT id FROM p),
  b AS (SELECT u.id telegram_user_id,t.public_id,t.champion,t.scored,COALESCE(t.score,0) bracket,COALESCE(p.pts,0) picks,
    COALESCE(t.score,0)+COALESCE(p.pts,0) score,COALESCE(t.created_at,p.at) updated_at
    FROM u LEFT JOIN tournament_brackets t ON t.tournament=? AND t.telegram_user_id=u.id LEFT JOIN p ON p.id=u.id)`;
const ALL_ARGS = [T.id, T.id, T.id];
const HOST = "EXISTS(SELECT 1 FROM app_hosts h WHERE h.telegram_user_id=b.telegram_user_id AND h.active=1)";
const ORDER = "b.score DESC,b.updated_at ASC,b.telegram_user_id ASC";

const testMode = (env) => String(env?.BRACKET_TEST_MODE || "") === "1";
const hex = (n) => [...crypto.getRandomValues(new Uint8Array(n))].map((x) => x.toString(16).padStart(2, "0")).join("");
const average = (v) => (v === null || v === undefined ? null : Math.round(Number(v) * 10) / 10);

function json(payload, status = 200) {
  return new Response(JSON.stringify(payload), { status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });
}

// the test copy has no bot, so nobody can sign in there: the page gives itself a number and is that fan
async function whoIs(request, env, required) {
  const auth = await telegramAuth(request, env, required);
  if (auth.ok || !testMode(env)) return auth;
  const n = /^\d{6,9}$/.exec(String(request.headers.get("x-hoh-test-fan") || ""));
  return n ? { ok: true, user: { id: 9000000000 + Number(n[0]), username: null, first_name: "Тест", last_name: null, language_code: "ru" } } : auth;
}

export const resultsOf = async (db) => (await db.prepare("SELECT game_no,home,away,home_score,away_score,ending,source FROM tournament_results WHERE tournament=? ORDER BY game_no").bind(T.id).all()).results || [];
// the tournament has started: by the clock, or by the first result (on the test copy the results come before the date)
export const isLocked = (rows, now) => now >= Date.parse(lockOf(T)) || rows.length > 0;

const isClosed = (rows, now) => now >= Date.parse(closeOf(T)) || rows.some((r) => Number(r.game_no) === T.games[T.games.length - 1].no);
const scoredOf = (row) => (row.scored ? JSON.parse(row.scored) : null);
// the day a bracket was filled in, only for one saved after the start
const lateOf = (row, at) => (row.scored ? `${String(at).replace(" ", "T")}Z` : null);

function publicBracket(row, truth) {
  const bracket = JSON.parse(row.bracket_json);
  return { id: row.public_id, bracket, score: scoreOf(bracket, truth, T.points, scoredOf(row)), late: lateOf(row, row.created_at), updated_at: row.updated_at };
}

// what a person without a bracket may still fill in
async function stillOpen(db, rows, truth, now) {
  if (isClosed(rows, now)) return null;
  const scored = openParts(T, rows, now);
  return { scored, max: maxOf(T.points, scored), facts: factsOf(T, truth, rows, await gamesNow(db, rows)) };
}

async function rankOf(db, id) {
  const r = await db.prepare(`${ALL} SELECT n,score FROM (SELECT b.telegram_user_id id,b.score,ROW_NUMBER() OVER (ORDER BY ${ORDER}) n FROM b) WHERE id=?`).bind(...ALL_ARGS, id).first();
  return r ? { rank: Number(r.n), points: Number(r.score) } : null;
}

async function mine(env, auth, now) {
  const db = env.DB;
  const rows = await resultsOf(db);
  const truth = truthOf(T, rows);
  const row = auth.ok ? await db.prepare("SELECT * FROM tournament_brackets WHERE tournament=? AND telegram_user_id=?").bind(T.id, auth.user.id).first() : null;
  return {
    ok: true, signed_in: auth.ok, locked: isLocked(rows, now), lock: lockOf(T), truth,
    test: testMode(env) ? { results: rows.some((r) => r.source === "test") } : null,
    my: row ? publicBracket(row, truth) : null,
    fill: row ? null : await stillOpen(db, rows, truth, now), // null = my bracket is saved, or it is too late
    me: auth.ok ? await rankOf(db, auth.user.id) : null,
  };
}

async function save(request, env, now) {
  const auth = await whoIs(request, env, true);
  if (!auth.ok) return json({ ok: false, error: auth.error, need_login: true }, 401);
  const raw = await request.text();
  if (raw.length > MAX_BODY) return json({ ok: false, error: "too_big" }, 413);
  let body;
  try { body = JSON.parse(raw); } catch { return json({ ok: false, error: "invalid_json" }, 400); }
  const db = env.DB;
  const rows = await resultsOf(db), open = await stillOpen(db, rows, truthOf(T, rows), now);
  if (!open) return json({ ok: false, error: "bracket_closed" }, 409);
  const sent = RULES.clean(body?.bracket, T.teams);
  if (!sent) return json({ ok: false, error: "invalid_bracket" }, 400);
  // a game ended or a stage started while the person was filling it in: he looks at it again, nothing is changed behind his back
  const bracket = RULES.clean(RULES.withFacts(sent, open.facts), T.teams), late = isLocked(rows, now);
  if (JSON.stringify(bracket) !== JSON.stringify(sent) || (late && String(body.scored) !== String(open.scored))) return json({ ok: false, error: "bracket_moved" }, 409);
  await upsertTelegramUser(db, auth.user);
  const text = JSON.stringify(bracket);
  // one bracket for the whole tournament: the first saved one stays
  await db.prepare(`INSERT INTO tournament_brackets(tournament,telegram_user_id,public_id,bracket_json,champion,scored) VALUES(?,?,?,?,?,?)
    ON CONFLICT(tournament,telegram_user_id) DO NOTHING`).bind(T.id, auth.user.id, hex(8), text, bracket.c, late ? JSON.stringify(open.scored) : null).run();
  const kept = await db.prepare("SELECT bracket_json j FROM tournament_brackets WHERE tournament=? AND telegram_user_id=?").bind(T.id, auth.user.id).first();
  if (kept?.j !== text) return json({ ok: false, error: "bracket_saved" }, 409);
  return json(await mine(env, auth, now));
}

// ---- the scores of single games ----------------------------------------------------------------------------------------------------
// the schedule with the pairs known by now: the result knows best, then the announced pair
export async function gamesNow(db, rows) {
  const pairs = (await db.prepare("SELECT game_no,home,away,source FROM tournament_pairs WHERE tournament=?").bind(T.id).all()).results || [];
  return T.games.map((g) => {
    const result = rows.find((r) => Number(r.game_no) === g.no) || null;
    const pair = result || (g.home ? g : pairs.find((p) => Number(p.game_no) === g.no)) || null;
    return { no: g.no, stage: g.stage, start: g.start, home: pair?.home || null, away: pair?.away || null, result };
  });
}

// a guess of the winner alone lies in the same two columns: the loser has −1, a score no game ends with. So the winner is always the
// bigger number, the scores saved before stay as they are, and scorePick() and RECOUNT_PICKS count both kinds without another column
const NO_SCORE = -1;
const winnerOnly = (home) => (home ? [0, NO_SCORE] : [NO_SCORE, 0]);
function publicPick(p, points) {
  const h = Number(p.home_score), a = Number(p.away_score), scored = Math.min(h, a) > NO_SCORE;
  return { winner: h > a ? p.home : p.away, home_score: scored ? h : null, away_score: scored ? a : null, points };
}

async function games(request, env, now) {
  const db = env.DB;
  const auth = await whoIs(request, env, false);
  const list = await gamesNow(db, await resultsOf(db));
  const my = auth.ok ? (await db.prepare("SELECT game_no,home,away,home_score,away_score FROM tournament_picks WHERE tournament=? AND telegram_user_id=?").bind(T.id, auth.user.id).all()).results || [] : [];
  const air = await broadcastsNow(db, list, T.teams, now);
  return json({
    ok: true, signed_in: auth.ok, now: new Date(now).toISOString(),
    games: list.map(({ result: r, ...g }) => {
      const p = my.find((x) => Number(x.game_no) === g.no && x.home === g.home && x.away === g.away);
      return {
        ...g, open: Boolean(g.home) && !r && now < Date.parse(g.start),
        result: r ? { home_score: r.home_score, away_score: r.away_score, ending: r.ending } : null,
        my: p ? publicPick(p, scorePick(p, r, T.pick)) : null,
        ...(air[g.no] ? { broadcast: air[g.no] } : {}), // only the game that is on: telegram-center-v44-air.js
      };
    }),
  });
}

async function savePick(request, env, now) {
  const auth = await whoIs(request, env, true);
  if (!auth.ok) return json({ ok: false, error: auth.error, need_login: true }, 401);
  const raw = await request.text();
  if (raw.length > MAX_BODY) return json({ ok: false, error: "too_big" }, 413);
  let body;
  try { body = JSON.parse(raw); } catch { return json({ ok: false, error: "invalid_json" }, 400); }
  // the winner alone, or with the score in his favour; a page opened before 44.3 sends the score without the winner.
  // No score in the body: the one there is stays while the winner is the same; null: it is taken off
  const { no, winner, home_score: h, away_score: a } = body || {};
  const fine = (n) => Number.isInteger(n) && n >= 0 && n <= T.pick.max;
  const scored = (h ?? a ?? null) !== null;
  if (scored ? !fine(h) || !fine(a) || h === a : winner === undefined) return json({ ok: false, error: "invalid_score" }, 400);
  const db = env.DB;
  const g = (await gamesNow(db, await resultsOf(db))).find((x) => x.no === no);
  if (!g || !g.home) return json({ ok: false, error: "invalid_game" }, 400);
  if (g.result || now >= Date.parse(g.start)) return json({ ok: false, error: "game_started" }, 409);
  if (winner !== undefined && winner !== g.home && winner !== g.away) return json({ ok: false, error: "invalid_winner" }, 400);
  if (scored && winner !== undefined && winner !== (h > a ? g.home : g.away)) return json({ ok: false, error: "invalid_score" }, 400);
  let guess = scored ? [h, a] : winnerOnly(winner === g.home);
  if (!scored && h === undefined && a === undefined) {
    const old = await db.prepare("SELECT home,away,home_score,away_score FROM tournament_picks WHERE tournament=? AND telegram_user_id=? AND game_no=?").bind(T.id, auth.user.id, no).first();
    if (old && old.home === g.home && old.away === g.away && publicPick(old).winner === winner) guess = [Number(old.home_score), Number(old.away_score)];
  }
  await upsertTelegramUser(db, auth.user);
  await db.prepare(`INSERT INTO tournament_picks(tournament,telegram_user_id,game_no,home,away,home_score,away_score) VALUES(?,?,?,?,?,?,?)
    ON CONFLICT(tournament,telegram_user_id,game_no) DO UPDATE SET home=excluded.home,away=excluded.away,home_score=excluded.home_score,
      away_score=excluded.away_score,updated_at=CURRENT_TIMESTAMP`).bind(T.id, auth.user.id, no, g.home, g.away, ...guess).run();
  return json({ ok: true, no, my: publicPick({ home: g.home, away: g.away, home_score: guess[0], away_score: guess[1] }, null) });
}

export const NAMES = `(SELECT h.display_name FROM app_hosts h WHERE h.telegram_user_id=b.telegram_user_id AND h.active=1) host,
  EXISTS(SELECT 1 FROM host_profiles v WHERE v.telegram_user_id=b.telegram_user_id AND v.status='approved') verified,
  (SELECT a.display_username FROM app_user_profiles a WHERE a.telegram_user_id=b.telegram_user_id) nick,
  COALESCE((SELECT f.public_board FROM fan_profiles f WHERE f.telegram_user_id=b.telegram_user_id),1) public_board`;
// a fan who hid his name in the tables of the app stays hidden here; a commentator is public
export const person = (r) => (r.host ? { name: r.host, host: true, verified: Number(r.verified) === 1 } : { name: Number(r.public_board) === 0 ? "Болельщик скрыл имя" : fanLabel(r.telegram_user_id, r.nick), host: false });

async function board(request, env, now) {
  const db = env.DB;
  const auth = await whoIs(request, env, false);
  const me = auth.ok ? auth.user.id : null;
  const rows = await resultsOf(db);
  const locked = isLocked(rows, now);
  const [top, hosts, sides] = await Promise.all([
    db.prepare(`${ALL} SELECT b.*,${NAMES} FROM b ORDER BY ${ORDER} LIMIT ${BOARD_LIMIT}`).bind(...ALL_ARGS).all(),
    db.prepare(`${ALL} SELECT b.*,${NAMES} FROM b WHERE b.public_id IS NOT NULL AND ${HOST} ORDER BY ${ORDER}`).bind(...ALL_ARGS).all(),
    db.prepare(`${ALL} SELECT ${HOST} host,COUNT(*) n,AVG(b.score) score FROM b GROUP BY 1`).bind(...ALL_ARGS).all(),
  ]);
  const side = (host) => { const s = (sides.results || []).find((x) => Number(x.host) === host); return { players: s ? Number(s.n) : 0, average: s && rows.length ? average(s.score) : null }; };
  // before the start the choice of a fan is hidden: only the commentators play with open cards
  const line = (r, i) => {
    const p = person(r), open = p.host || locked || r.telegram_user_id === me;
    return { rank: i === null ? null : i + 1, ...p, me: Number(r.telegram_user_id) === me, id: open ? r.public_id : null, champion: open ? r.champion : null, late: lateOf(r, r.updated_at), score: Number(r.score) || 0, bracket: Number(r.bracket) || 0, picks: Number(r.picks) || 0 };
  };
  const list = (top.results || []).map(line);
  return json({
    ok: true, locked, started: rows.length > 0, played: rows.length, total: T.games.length,
    fans: side(0), hosts_side: side(1), rows: list, hosts: (hosts.results || []).map((r) => line(r, null)),
    my_rank: me ? list.find((r) => r.me)?.rank || (await rankOf(db, me))?.rank || null : null,
    test: rows.some((r) => r.source === "test"),
  });
}

async function one(request, env, now, id) {
  const db = env.DB;
  const r = await db.prepare(`SELECT b.*,${NAMES} FROM tournament_brackets b WHERE b.tournament=? AND b.public_id=?`).bind(T.id, id).first();
  if (!r) return json({ ok: false, error: "not_found" }, 404);
  const rows = await resultsOf(db);
  const p = person(r);
  if (!p.host && !isLocked(rows, now)) {
    const auth = await whoIs(request, env, false);
    if (!auth.ok || auth.user.id !== Number(r.telegram_user_id)) return json({ ok: false, error: "hidden_until_start" }, 403);
  }
  const truth = truthOf(T, rows);
  return json({ ok: true, ...p, ...publicBracket(r, truth), truth });
}

// ---- the results -----------------------------------------------------------------------------------------------------------------
// the points of the games in one statement: the same rules as scorePick()
const RECOUNT_PICKS = `UPDATE tournament_picks SET points=COALESCE((SELECT CASE WHEN r.home<>tournament_picks.home OR r.away<>tournament_picks.away THEN 0 ELSE
  ${T.pick.vote}+CASE WHEN (r.home_score>r.away_score)=(tournament_picks.home_score>tournament_picks.away_score) THEN ${T.pick.winner} ELSE 0 END
  +CASE WHEN r.home_score=tournament_picks.home_score AND r.away_score=tournament_picks.away_score THEN ${T.pick.exact} ELSE 0 END END
  FROM tournament_results r WHERE r.tournament=tournament_picks.tournament AND r.game_no=tournament_picks.game_no),0) WHERE tournament=?`;
// every bracket is counted again; only the changed ones are written
export async function recount(db) {
  await db.prepare(RECOUNT_PICKS).bind(T.id).run();
  const truth = truthOf(T, await resultsOf(db));
  const all = (await db.prepare("SELECT telegram_user_id id,bracket_json,score,scored FROM tournament_brackets WHERE tournament=?").bind(T.id).all()).results || [];
  const changed = all.map((r) => ({ id: r.id, was: Number(r.score), now: scoreOf(JSON.parse(r.bracket_json), truth, T.points, scoredOf(r)).total })).filter((r) => r.was !== r.now);
  for (let i = 0; i < changed.length; i += 50) {
    await db.batch(changed.slice(i, i + 50).map((r) => db.prepare("UPDATE tournament_brackets SET score=? WHERE tournament=? AND telegram_user_id=?").bind(r.now, T.id, r.id)));
  }
  return { brackets: all.length, changed: changed.length };
}

const put = (db, r, source, adminId = null) => db.prepare(`INSERT INTO tournament_results(tournament,game_no,home,away,home_score,away_score,ending,source,entered_by) VALUES(?,?,?,?,?,?,?,?,?)
  ON CONFLICT(tournament,game_no) DO UPDATE SET home=excluded.home,away=excluded.away,home_score=excluded.home_score,away_score=excluded.away_score,
    ending=excluded.ending,source=excluded.source,entered_by=excluded.entered_by,updated_at=CURRENT_TIMESTAMP`)
  .bind(T.id, r.game_no, r.home, r.away, r.home_score, r.away_score, r.ending, source, adminId);

// a result in the order of the announced pair: the guesses are kept in that order
const inOrder = (r, pairs) => (pairs.some((p) => Number(p.game_no) === r.game_no && p.home === r.away && p.away === r.home)
  ? { ...r, home: r.away, away: r.home, home_score: r.away_score, away_score: r.home_score, ...(r.goals ? { goals: r.goals.map((g) => ({ ...g, home_score: g.away_score, away_score: g.home_score })) } : {}) } : r);
const pairsOf = async (db) => (await db.prepare("SELECT game_no,home,away,source FROM tournament_pairs WHERE tournament=?").bind(T.id).all()).results || [];
const putPair = (db, p, source) => db.prepare(`INSERT INTO tournament_pairs(tournament,game_no,home,away,source) VALUES(?,?,?,?,?)
  ON CONFLICT(tournament,game_no) DO UPDATE SET home=excluded.home,away=excluded.away,source=excluded.source,updated_at=CURRENT_TIMESTAMP`).bind(T.id, p.game_no, p.home, p.away, source);

// every five minutes: asks Wikipedia only while a finished game has no result yet, and once an hour for corrections and the pairs of the play-off
export async function runBracketResults(env, { now = Date.now(), load = loadWiki } = {}) {
  if (!env?.DB || testMode(env)) return { skipped: "off" };
  const last = Date.parse(T.games[T.games.length - 1].start);
  if (now < Date.parse(lockOf(T)) + 2 * 3600000 || now > last + 48 * 3600000) return { skipped: "dates" };
  const db = env.DB;
  const have = new Map((await resultsOf(db)).map((r) => [Number(r.game_no), r]));
  const due = T.games.filter((g) => Date.parse(g.start) + 2 * 3600000 <= now && !have.has(g.no));
  if (!due.length && new Date(now).getUTCMinutes() >= 5) return { skipped: "nothing_due" };
  const text = await load();
  let pairs = await pairsOf(db);
  // a pair of an admin stays, and so does the order of a pair that is known already
  const fresh = parseWiki(text, T, now, true).filter((p) => {
    const old = pairs.find((x) => Number(x.game_no) === p.game_no);
    return !old || (old.source === "wiki" && ![p.home, p.away].every((k) => k === old.home || k === old.away));
  });
  if (fresh.length) {
    await db.batch(fresh.map((p) => putPair(db, p, "wiki")));
    pairs = await pairsOf(db);
  }
  const read = parseWiki(text, T, now, false, readGoals).map((r) => inOrder(r, pairs));
  const found = read.filter((r) => {
    const old = have.get(r.game_no);
    if (!old) return true;
    return old.source === "wiki" && ["home", "away", "home_score", "away_score", "ending"].some((k) => old[k] !== r[k]);
  });
  if (found.length) {
    await db.batch(found.map((r) => put(db, r, "wiki")));
    await recount(db);
  }
  // the goals stand apart from the points: a trouble with them must not stop the results
  const goals = await keepGoals(db, read).catch((error) => { console.error("v44 goals not kept", error); return 0; });
  return { found: found.length, due: due.length, pairs: fresh.length, goals };
}

async function loadWiki() {
  const r = await fetch(WIKI, { headers: { "User-Agent": "bracket-results/1.0", Accept: "application/json" }, signal: AbortSignal.timeout(FETCH_MS) });
  if (!r.ok) throw new Error(`wiki_http_${r.status}`);
  const text = (await r.json())?.parse?.wikitext;
  if (!text) throw new Error("wiki_empty");
  return text;
}

// ---- the bot (admins only) ---------------------------------------------------------------------------------------------------------
export const BRACKET_COMMANDS = ["wjc", "wjc_undo", "wjc_pair"];
export const BRACKET_HELP = [
  "Сетка МЧМ (результаты приходят сами; если опаздывают, введите счёт):",
  "/wjc — какие результаты есть и каких ждём",
  "/wjc Швеция Финляндия 3:2 — матч группы; в овертайме добавьте «от», по буллитам «бул»",
  "/wjc чф Швеция Латвия 6:3 — плей-офф: чф, пф, 3м (за третье место), финал, стык",
  "/wjc_undo 12 — убрать результат матча № 12",
  "/wjc_pair 22 Швеция Латвия — кто играет в матче плей-офф № 22 (чтобы открыть прогнозы)",
].join("\n");
const STAGES = { "чф": "QF", "пф": "SF", "3м": "BR", "бронза": "BR", "финал": "FN", "стык": "RG" };
const STAGE_RU = { GR: "группа", RG: "стык", QF: "четвертьфинал", SF: "полуфинал", BR: "за 3-е место", FN: "финал" };
const ENDING_RU = { REG: "", OT: " от", SO: " бул" };
const norm = (s) => String(s || "").toLowerCase().replace(/ё/g, "е").trim();
const teamOf = (word) => {
  const w = norm(word);
  if (w.length < 3) return null;
  const found = Object.keys(T.teams).filter((k) => k.toLowerCase() === w || norm(T.teams[k].name).startsWith(w));
  return found.length === 1 ? found[0] : null;
};

// «чф Швеция Латвия 6:3 от» → { stage, home, away, … } or { error }
export function parseResult(arg) {
  const m = /^(?:(\S+)\s+)?(\S+)\s+(\S+)\s+(\d{1,2})\s*[:\-–]\s*(\d{1,2})(?:\s+(\S+))?$/.exec(String(arg || "").trim().replace(/(\D)\s+[-–—]\s+(?=\D)/g, "$1 "));
  if (!m) return { error: "format" };
  const stage = m[1] ? STAGES[norm(m[1])] : "GR";
  if (!stage) return { error: "stage" };
  const home = teamOf(m[2]), away = teamOf(m[3]);
  if (!home || !away || home === away) return { error: "teams" };
  const home_score = Number(m[4]), away_score = Number(m[5]);
  if (home_score === away_score) return { error: "draw" };
  const how = norm(m[6]);
  if (how && !/^(от|ot|бул|буллиты|б)$/.test(how)) return { error: "format" };
  const ending = !how ? "REG" : /^(от|ot)$/.test(how) ? "OT" : "SO";
  if (ending !== "REG" && Math.abs(home_score - away_score) !== 1) return { error: "overtime" };
  return { stage, home, away, home_score, away_score, ending };
}
const ERRORS = {
  format: "Не понял. Напишите так: /wjc Швеция Финляндия 3:2", stage: "Не понял стадию. Подходят: чф, пф, 3м, финал, стык.",
  teams: "Не узнал сборную. Подойдёт название, его начало или код: Швеция, Швец, SWE.", draw: "Ничьих не бывает: впишите счёт с учётом овертайма или буллитов.",
  overtime: "В овертайме и по буллитам разница всегда одна шайба.",
};

export async function handleBracketCommand(env, cmd, adminId, reply, { now = Date.now() } = {}) {
  const db = env.DB;
  const nm = (k) => T.teams[k].name;
  const rows = await resultsOf(db);
  const say = (r) => `№ ${r.game_no} ${nm(r.home)} — ${nm(r.away)} ${r.home_score}:${r.away_score}${ENDING_RU[r.ending]}`;
  if (cmd.name === "wjc_undo") {
    const no = Number(String(cmd.arg).replace(/^[№#\s]+/, ""));
    const old = rows.find((r) => Number(r.game_no) === no);
    if (!old) { await reply("Такого результата нет. Номера матчей: /wjc"); return true; }
    await db.prepare("DELETE FROM tournament_results WHERE tournament=? AND game_no=?").bind(T.id, no).run();
    await recount(db);
    await reply(`Убрал: ${say(old)}. Очки пересчитаны.`);
    return true;
  }
  if (cmd.name === "wjc_pair") {
    const m = /^[№#]?\s*(\d{1,2})\s+(\S+)\s+(?:[-–—]\s+)?(\S+)$/.exec(String(cmd.arg || "").trim());
    const g = m && T.games.find((x) => x.no === Number(m[1]) && x.stage !== "GR"), home = m && teamOf(m[2]), away = m && teamOf(m[3]);
    if (!g || !home || !away || home === away) { await reply("Напишите так: /wjc_pair 22 Швеция Латвия. Номера матчей плей-офф: с 21 по 29."); return true; }
    // the same pair in another order: the guesses are kept in the known one
    const old = (await pairsOf(db)).find((x) => Number(x.game_no) === g.no && x.home === away && x.away === home);
    await putPair(db, old ? { game_no: g.no, home: away, away: home } : { game_no: g.no, home, away }, "admin").run();
    await reply(`Записал: № ${g.no} ${nm(home)} — ${nm(away)} (${STAGE_RU[g.stage]}). Прогнозы на этот матч открыты до его начала.`);
    return true;
  }
  if (cmd.name !== "wjc") return false;
  if (!String(cmd.arg || "").trim()) {
    const due = T.games.filter((g) => Date.parse(g.start) + 2.5 * 3600000 <= now && !rows.some((r) => Number(r.game_no) === g.no));
    const count = await db.prepare("SELECT COUNT(*) n FROM tournament_brackets WHERE tournament=?").bind(T.id).first();
    await reply([
      `${T.title}: сеток ${Number(count?.n) || 0}, результатов ${rows.length} из ${T.games.length}`,
      ...rows.slice(-10).map((r) => `${say(r)}${r.source === "admin" ? " ✍️" : ""}`),
      ...(due.length ? ["", "Нет результата:", ...due.map((g) => `№ ${g.no} ${g.home ? `${nm(g.home)} — ${nm(g.away)}` : STAGE_RU[g.stage]}`)] : []),
      "", BRACKET_HELP,
    ].join("\n"));
    return true;
  }
  const r = parseResult(cmd.arg);
  if (r.error) { await reply(ERRORS[r.error]); return true; }
  const pair = (x) => (x.home === r.home && x.away === r.away) || (x.home === r.away && x.away === r.home);
  const games = T.games.filter((g) => g.stage === r.stage);
  const known = rows.find((x) => games.some((g) => g.no === Number(x.game_no)) && pair(x));
  const pairs = await pairsOf(db), told = pairs.find((x) => games.some((y) => y.no === Number(x.game_no)) && pair(x));
  const g = r.stage === "GR" ? games.find(pair) : (told && games.find((x) => x.no === Number(told.game_no))) || games.find((x) => known && x.no === Number(known.game_no)) || games.find((x) => !rows.some((y) => Number(y.game_no) === x.no));
  if (!g) { await reply(r.stage === "GR" ? "В группах такой пары нет. Если это плей-офф, добавьте стадию: /wjc чф Швеция Латвия 6:3" : "Все матчи этой стадии уже введены. Список: /wjc, убрать: /wjc_undo номер"); return true; }
  if (now < Date.parse(g.start)) { await reply("Этот матч ещё не начался."); return true; }
  // a team plays a stage of the play-off once
  const twice = r.stage !== "GR" && rows.find((x) => Number(x.game_no) !== g.no && games.some((y) => y.no === Number(x.game_no)) && [x.home, x.away].some((k) => k === r.home || k === r.away));
  if (twice) { await reply(`Эта сборная уже есть на этой стадии: ${say(twice)}. Если там ошибка: /wjc_undo ${twice.game_no}`); return true; }
  const row = inOrder({ ...r, game_no: g.no }, r.stage === "GR" ? [{ game_no: g.no, home: g.home, away: g.away }] : pairs);
  await put(db, row, "admin", adminId).run();
  const c = await recount(db);
  await reply(`Записал: ${say(row)} (${STAGE_RU[g.stage]}) ✅ Очки пересчитаны, изменилось сеток: ${c.changed}.`);
  return true;
}

// ---- the test copy ---------------------------------------------------------------------------------------------------------------
async function testAction(request, env, now) {
  const auth = await whoIs(request, env, true);
  if (!auth.ok) return json({ ok: false, error: auth.error }, 401);
  const db = env.DB;
  const body = await request.json().catch(() => ({}));
  if (body.action === "clear" || body.action === "groups" || body.action === "all") {
    await db.prepare("DELETE FROM tournament_results WHERE tournament=?").bind(T.id).run();
    if (body.action !== "clear") await db.batch(testResults(T, (now % 100000) + 1, body.action).map((r) => put(db, r, "test")));
    await recount(db);
  } else if (body.action === "reset") {
    await db.prepare("DELETE FROM tournament_brackets WHERE tournament=? AND telegram_user_id=?").bind(T.id, auth.user.id).run();
  } else if (body.action === "host") {
    await upsertTelegramUser(db, auth.user);
    await db.prepare(`INSERT INTO app_hosts(telegram_user_id,display_name,active) VALUES(?,?,1) ON CONFLICT(telegram_user_id) DO UPDATE SET active=1-active`).bind(auth.user.id, "Тестовый комментатор").run();
  } else return json({ ok: false, error: "invalid_action" }, 400);
  return json(await mine(env, auth, now));
}

async function takeClips(request, env) {
  if (!fromClipServer(request, env)) return json({ ok: false, error: "forbidden" }, 403);
  let clips = null, games = [];
  try { const doc = JSON.parse(await bodyText(request)); clips = cleanClips(doc); games = cleanGames(doc); } catch { /* not json */ }
  if (!clips) return json({ ok: false, error: "invalid_body" }, 400);
  await saveClips(env.DB, clips);
  // the videos stand apart from the scorers: a trouble with these must not stop those
  const goals = await resultsOf(env.DB).then((rows) => fillGoals(env.DB, rows, games)).catch((error) => { console.error("v44 goals of the clip server not kept", error); return 0; });
  return json({ ok: true, clips: clips.length, goals });
}

export async function handleTelegramCenterV44(request, env, path, { now = () => Date.now() } = {}) {
  if (path === SCRIPT_PATH) {
    if (request.method !== "GET") return new Response("method_not_allowed", { status: 405 });
    const { id, title, short, start_ru, final_ru, look, points, pick, teams, games: schedule } = T;
    const settings = JSON.stringify({ id, title, short, start_ru, final_ru, look, points, pick, teams, games: schedule }).replace(/</g, "\\u003c");
    const body = `(function(){const __name=(target,value)=>target;(${bracketApp.toString()})((${bracketRules.toString()})(),${settings});})();`;
    return new Response(body, { headers: { "Content-Type": "application/javascript; charset=utf-8", "Cache-Control": "no-store, no-cache, must-revalidate", "X-Content-Type-Options": "nosniff" } });
  }
  if (path !== API && !path.startsWith(`${API}/`)) return null;
  if (!env?.DB) return json({ ok: false, error: "missing_d1_binding" }, 503);
  const at = now(), method = request.method, person = ONE.exec(path), man = MAN_GOALS.exec(path);
  try {
    if (path === `${API}/bracket` && method === "GET") return json(await mine(env, await whoIs(request, env, false), at));
    if (path === `${API}/bracket` && method === "POST") return await save(request, env, at);
    if (path === `${API}/games` && method === "GET") return await games(request, env, at);
    if (path === `${API}/games` && method === "POST") return await savePick(request, env, at);
    if (path === `${API}/goals` && method === "GET") return json(await goalsPayload(env.DB, await resultsOf(env.DB), at, clipsBaseOf(env)));
    if (man && method === "GET") { const d = await playerGoals(env.DB, await resultsOf(env.DB), man[1], clipsBaseOf(env)); return d ? json(d) : json({ ok: false, error: "not_found" }, 404); }
    if (path === `${API}/clips` && method === "POST") return await takeClips(request, env);
    if (path === `${API}/stars` && method === "GET") { const rows = await resultsOf(env.DB); return json(await starsPayload(env.DB, rows, await gamesNow(env.DB, rows), at)); }
    if (path === `${API}/board` && method === "GET") return await board(request, env, at);
    if (person && method === "GET") return await one(request, env, at, person[1]);
    if (path === `${API}/test` && method === "POST" && testMode(env)) return await testAction(request, env, at);
  } catch (error) {
    console.error("v44 bracket failed", path, error);
    return json({ ok: false, error: "bracket_failed" }, 503);
  }
  const known = path === `${API}/bracket` || path === `${API}/games` || path === `${API}/goals` || path === `${API}/clips` || path === `${API}/stars` || path === `${API}/board` || Boolean(person || man);
  return json({ ok: false, error: known ? "method_not_allowed" : "not_found" }, known ? 405 : 404);
}
