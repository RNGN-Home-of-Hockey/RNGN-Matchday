// Live Center v43: «огонёк» под голом (the owner, 2026-12-14: «под каждым голом зритель может оставлять огонёк — топовый гол, какую-то
// анимацию хоккейной клюшки и шайбы… Один зритель — один такой голос. Будем выбирать лучшие голы недели… и у каждого гола
// подсвечивается, сколько поставили голосов»).
//   - a 🔥 under every goal: in the goals feed of the home screen, on the page of a match and of a player; one per fan per goal,
//     a second tap takes it back; the number of 🔥 is shown to everybody
//   - only a signed-in fan votes (Telegram, or the website session that the worker entry turns into the same signed header);
//     a guest gets the invitation to sign in
//   - the goal is checked by the server against the NHL feed of the game on its first 🔥, and kept with its scorer and clip, so the
//     best goals of the week (Monday to Sunday, Moscow time) need no NHL request
//   GET  /api/telegram-center-v43/votes?goals=<game>:<event>,…    the 🔥 of these goals and whether one of them is mine
//   POST /api/telegram-center-v43/vote   {game_pk, event_id, on}  put or take back my 🔥
//     the goals of МЧМ (keys «w<game>:<goal>», the vote is {goal, on}) lie in a table of their own: the week below is only the NHL
//   GET  /api/telegram-center-v43/week                             the best goals of this week and of the last one
import { votesApp } from "./telegram-center-v43-votes-ui.js";
import { telegramAuth, upsertTelegramUser } from "./telegram-center-v29-predictions.js";
import { loadGoalsPayload } from "./telegram-center-v26-goals.js";
import { goalVotes, parseGoalKey, voteGoal } from "./telegram-center-v44-goals.js";
import { clipsBaseOf } from "./telegram-center-v26-covers.js";

export const SCRIPT_PATH = "/telegram-app/v43-votes.js";
export const BUILD = "43.3";
const API = "/api/telegram-center-v43";
export const MAX_GOALS = 60;
const MAX_GAMES = 30;
export const WEEK_TOP = 3; // owner 2026-12-14: «Лучшие голы недели» — три, не больше
const MSK_MS = 3 * 3600000;
const KEY = /^(\d{1,12}):(\d{1,9})$/;

const int = (v) => { const n = Number(v); return Number.isSafeInteger(n) && n > 0 ? n : null; };
const text = (v, max = 80) => { const s = String(v ?? "").trim(); return s ? s.slice(0, max) : null; };
const score = (v) => (v === null || v === undefined || v === "" || !Number.isFinite(Number(v)) ? null : Number(v));
// a clip or poster kept with an earlier address of the clip server (e.g. https://109-172-113-187.sslip.io) is given with
// today's one: the files are the same, only the host changed
export function rebaseClip(url, base) {
  if (!url) return url;
  try {
    const u = new URL(String(url));
    return /^\/(live|vod|covers)\//.test(u.pathname) ? `${base}${u.pathname}${u.search}` : url;
  } catch { return url; }
}
const sqlTime = (ms) => new Date(ms).toISOString().slice(0, 19).replace("T", " ");

// "1234:56,1234:57" → [{game_pk, event_id, key}]; junk and repeats are dropped, at most MAX_GOALS
export function parseKeys(raw) {
  const out = [], seen = new Set();
  for (const part of String(raw || "").split(",")) {
    const m = KEY.exec(part.trim());
    if (!m) continue;
    const game_pk = int(m[1]), event_id = int(m[2]);
    if (!game_pk || !event_id) continue;
    const key = `${game_pk}:${event_id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ game_pk, event_id, key });
    if (out.length >= MAX_GOALS) break;
  }
  return out;
}

// the week of a moment: Monday 00:00 to the next Monday 00:00 in Moscow, as UTC strings of SQLite; back = 1 is the week before
export function weekOf(nowMs, back = 0) {
  const msk = new Date(nowMs + MSK_MS);
  const day = (msk.getUTCDay() + 6) % 7;
  const monday = Date.UTC(msk.getUTCFullYear(), msk.getUTCMonth(), msk.getUTCDate() - day - 7 * back) - MSK_MS;
  const next = monday + 7 * 86400000;
  const date = (ms) => new Date(ms + MSK_MS).toISOString().slice(0, 10);
  return { from: sqlTime(monday), to: sqlTime(next), first_day: date(monday), last_day: date(next - 1) };
}

function json(payload, status = 200) {
  return new Response(JSON.stringify(payload), { status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });
}

async function votesGet(request, env, url) {
  const goals = parseKeys(url.searchParams.get("goals"));
  const auth = await telegramAuth(request, env, false);
  const me = auth.ok ? auth.user.id : null;
  const out = {};
  for (const g of goals) out[g.key] = { n: 0, mine: false };
  const games = [...new Set(goals.map((g) => g.game_pk))].slice(0, MAX_GAMES);
  if (games.length) {
    const marks = games.map(() => "?").join(",");
    const counts = await env.DB.prepare(`SELECT game_pk,event_id,votes FROM goal_vote_goals WHERE game_pk IN (${marks})`).bind(...games).all();
    for (const r of counts?.results || []) { const k = `${r.game_pk}:${r.event_id}`; if (out[k]) out[k].n = Number(r.votes) || 0; }
    if (me) {
      const mine = await env.DB.prepare(`SELECT game_pk,event_id FROM goal_votes WHERE telegram_user_id=? AND game_pk IN (${marks})`).bind(me, ...games).all();
      for (const r of mine?.results || []) { const k = `${r.game_pk}:${r.event_id}`; if (out[k]) out[k].mine = true; }
    }
  }
  const wjc = String(url.searchParams.get("goals") || "").split(",").slice(0, MAX_GOALS).map(parseGoalKey).filter(Boolean);
  Object.assign(out, await goalVotes(env.DB, wjc, me));
  return json({ ok: true, signed_in: Boolean(me), votes: out });
}

// the goal as the NHL tells it (never as the app tells it: the week list shows these names and clips to everybody)
async function goalOf(env, game_pk, event_id, goalsOf) {
  let p = null;
  try { p = await goalsOf(env, game_pk); } catch (error) { console.error("v43 goals of a game failed", game_pk, error); }
  if (!p || !p.ok || !Array.isArray(p.goals)) return { error: "nhl_unavailable" };
  const g = p.goals.find((x) => Number(x && x.event_id) === event_id);
  if (!g) return { error: "goal_not_found" };
  const clip = g.clip && g.clip.state === "ready" ? g.clip : null;
  const sa = g.score_after || {};
  return {
    goal: {
      scorer_id: int(g.scorer && g.scorer.id),
      scorer_ru: text(g.scorer && g.scorer.name_ru),
      scorer_en: text(g.scorer && g.scorer.name_en),
      team: text(g.team, 3),
      away_tri: text(p.teams && p.teams.away && p.teams.away.tri, 3),
      home_tri: text(p.teams && p.teams.home && p.teams.home.tri, 3),
      away_score: score(sa.away),
      home_score: score(sa.home),
      period: text(g.period && g.period.short_ru, 12),
      time: text(g.time, 8),
      clip_url: clip ? text(clip.url, 400) : null,
      poster_url: clip ? text(clip.poster_url, 400) : null,
    },
  };
}

async function votePost(request, env, goalsOf) {
  const auth = await telegramAuth(request, env, true);
  if (!auth.ok) return json({ ok: false, error: auth.error, need_login: true }, 401);
  let body;
  try { body = await request.json(); } catch { return json({ ok: false, error: "invalid_json" }, 400); }
  const wjc = parseGoalKey(body && body.goal);
  if (wjc) {
    await upsertTelegramUser(env.DB, auth.user);
    const v = await voteGoal(env.DB, wjc, auth.user.id, body.on !== false);
    return v ? json({ ok: true, key: wjc.key, ...v }) : json({ ok: false, error: "goal_not_found" }, 404);
  }
  const game_pk = int(body && body.game_pk), event_id = int(body && body.event_id);
  if (!game_pk || !event_id) return json({ ok: false, error: "invalid_goal" }, 400);
  const on = body.on !== false;
  const db = env.DB;
  const me = auth.user.id;
  await upsertTelegramUser(db, auth.user);
  const known = await db.prepare("SELECT clip_url FROM goal_vote_goals WHERE game_pk=? AND event_id=? LIMIT 1").bind(game_pk, event_id).first();
  const recount = () => db.prepare("UPDATE goal_vote_goals SET votes=(SELECT COUNT(*) FROM goal_votes WHERE game_pk=? AND event_id=?),updated_at=CURRENT_TIMESTAMP WHERE game_pk=? AND event_id=?").bind(game_pk, event_id, game_pk, event_id);
  if (on) {
    if (!known || !known.clip_url) {
      // the first 🔥 of a goal (or of a goal whose clip was not ready then): the NHL says the goal is real, its scorer and clip are kept
      const g = await goalOf(env, game_pk, event_id, goalsOf);
      if (g.error && !known) return json({ ok: false, error: g.error }, g.error === "goal_not_found" ? 404 : 502);
      if (g.goal) {
        const x = g.goal;
        await db.prepare(`INSERT INTO goal_vote_goals(game_pk,event_id,scorer_id,scorer_ru,scorer_en,team,away_tri,home_tri,away_score,home_score,period,time,clip_url,poster_url)
          VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)
          ON CONFLICT(game_pk,event_id) DO UPDATE SET clip_url=COALESCE(excluded.clip_url,goal_vote_goals.clip_url),poster_url=COALESCE(excluded.poster_url,goal_vote_goals.poster_url),
            scorer_ru=COALESCE(excluded.scorer_ru,goal_vote_goals.scorer_ru),updated_at=CURRENT_TIMESTAMP`)
          .bind(game_pk, event_id, x.scorer_id, x.scorer_ru, x.scorer_en, x.team, x.away_tri, x.home_tri, x.away_score, x.home_score, x.period, x.time, x.clip_url, x.poster_url).run();
      }
    }
    await db.batch([
      db.prepare("INSERT INTO goal_votes(game_pk,event_id,telegram_user_id) VALUES(?,?,?) ON CONFLICT(game_pk,event_id,telegram_user_id) DO NOTHING").bind(game_pk, event_id, me),
      recount(),
    ]);
  } else {
    await db.batch([
      db.prepare("DELETE FROM goal_votes WHERE game_pk=? AND event_id=? AND telegram_user_id=?").bind(game_pk, event_id, me),
      recount(),
    ]);
  }
  const row = await db.prepare("SELECT votes FROM goal_vote_goals WHERE game_pk=? AND event_id=? LIMIT 1").bind(game_pk, event_id).first();
  return json({ ok: true, key: `${game_pk}:${event_id}`, n: Number(row && row.votes) || 0, mine: on });
}

async function bestOf(env, range, me) {
  const base = clipsBaseOf(env);
  const rows = await env.DB.prepare(`SELECT * FROM goal_vote_goals WHERE first_vote_at>=? AND first_vote_at<? AND votes>0
    ORDER BY votes DESC, first_vote_at ASC LIMIT ?`).bind(range.from, range.to, WEEK_TOP).all();
  const list = (rows?.results || []).map((r) => ({
    key: `${r.game_pk}:${r.event_id}`, game_pk: Number(r.game_pk), event_id: Number(r.event_id), votes: Number(r.votes) || 0, mine: false,
    scorer_id: r.scorer_id ? Number(r.scorer_id) : null, scorer_ru: r.scorer_ru, scorer_en: r.scorer_en, team: r.team,
    away_tri: r.away_tri, home_tri: r.home_tri, away_score: r.away_score, home_score: r.home_score, period: r.period, time: r.time,
    clip_url: rebaseClip(r.clip_url, base), poster_url: rebaseClip(r.poster_url, base),
  }));
  if (me && list.length) {
    const games = [...new Set(list.map((g) => g.game_pk))];
    const mine = await env.DB.prepare(`SELECT game_pk,event_id FROM goal_votes WHERE telegram_user_id=? AND game_pk IN (${games.map(() => "?").join(",")})`).bind(me, ...games).all();
    const set = new Set((mine?.results || []).map((r) => `${r.game_pk}:${r.event_id}`));
    for (const g of list) g.mine = set.has(g.key);
  }
  return { first_day: range.first_day, last_day: range.last_day, goals: list };
}

async function weekGet(request, env, now) {
  const auth = await telegramAuth(request, env, false);
  const me = auth.ok ? auth.user.id : null;
  const [week, previous] = await Promise.all([bestOf(env, weekOf(now, 0), me), bestOf(env, weekOf(now, 1), me)]);
  return json({ ok: true, signed_in: Boolean(me), week, previous });
}

export async function handleTelegramCenterV43(request, env, path, { goalsOf = loadGoalsPayload, now = () => Date.now() } = {}) {
  if (path === SCRIPT_PATH) {
    if (request.method !== "GET") return new Response("method_not_allowed", { status: 405 });
    const body = `(function(){const __name=(target,value)=>target;(${votesApp.toString()})();})();`;
    return new Response(body, { headers: { "Content-Type": "application/javascript; charset=utf-8", "Cache-Control": "no-store, no-cache, must-revalidate", "X-Content-Type-Options": "nosniff" } });
  }
  if (path !== API && !path.startsWith(`${API}/`)) return null;
  if (!env?.DB) return json({ ok: false, error: "missing_d1_binding" }, 503);
  const routes = { [`${API}/votes`]: "GET", [`${API}/vote`]: "POST", [`${API}/week`]: "GET" };
  if (!routes[path]) return json({ ok: false, error: "not_found" }, 404);
  if (routes[path] !== request.method) return json({ ok: false, error: "method_not_allowed" }, 405);
  try {
    if (path === `${API}/votes`) return await votesGet(request, env, new URL(request.url));
    if (path === `${API}/vote`) return await votePost(request, env, goalsOf);
    return await weekGet(request, env, now());
  } catch (error) {
    console.error("v43 votes failed", path, error);
    return json({ ok: false, error: "votes_failed" }, 503);
  }
}
