// Live Center v44: the stars of МЧМ on its page (the owner, 2026-12-27: «лента с игроками как на главной НХЛ … имя-фамилия-страна … и когда
// у него следующий матч»). Only the data; the strip is in telegram-center-v44-bracket-ui.js, the profile is the one of v45.
//   the rule, nobody is picked by hand: the points of this tournament (goals + assists), then the goals, then the place in the NHL draft.
//   Before the first goal everybody has no points, so the draft decides alone.
//   GET /api/telegram-center-v44/stars
import { TOURNAMENT as T, truthOf } from "./telegram-center-v44-bracket-data.js";
import { playerFinder } from "./telegram-center-v44-goals.js";

export const STARS = 12;
const LIVE_MS = 3 * 3600000; // a game that started this long ago and has no result yet is over: Wikipedia is late
const SEASON = "20262027";
const NO_DRAFT = 1000;

// the next game of a team: next | live | wait (it plays on, the pair is not known yet) | over
export function nextOf(team, games, truth, now) {
  const left = games.filter((g) => !g.result && now < Date.parse(g.start) + LIVE_MS);
  const own = left.find((g) => g.home === team || g.away === team);
  if (own) return { state: now >= Date.parse(own.start) ? "live" : "next", start: own.start, opp: own.home === team ? own.away : own.home };
  // the fifth of a group still has the game for the place in the elite, a team that lost its quarter-final has nothing
  const fifth = ["A", "B"].some((g) => truth.places[g] && truth.places[g][4] === team);
  const more = left.some((g) => !g.home && (fifth ? g.stage === "RG" : g.stage !== "RG" && !truth.out.includes(team)));
  return { state: more ? "wait" : "over", start: null, opp: null };
}

// players: rows of tournament_players, goals: rows of tournament_goals. A name that fits no player, or two, counts for nobody
export function pickStars(players, goals) {
  const find = playerFinder(players), sum = new Map();
  const add = (p, key) => { if (p) { const s = sum.get(p.player_id) || { g: 0, a: 0 }; s[key] += 1; sum.set(p.player_id, s); } };
  for (const x of goals) {
    add(find(x.team, x.scorer), "g");
    for (const a of JSON.parse(x.assists_json)) add(find(x.team, a), "a");
  }
  const draft = (p) => Number(p.draft_overall) || NO_DRAFT;
  return players.map((p) => ({ p, ...(sum.get(p.player_id) || { g: 0, a: 0 }) }))
    .sort((x, y) => y.g + y.a - x.g - x.a || y.g - x.g || draft(x.p) - draft(y.p) || x.p.player_id.localeCompare(y.p.player_id))
    .filter((x) => x.g + x.a > 0 || x.p.draft_overall).slice(0, STARS);
}

// ---- the portrait ----------------------------------------------------------------------------------------------------------------------
// The NHL has one of many drafted players; for the rest its address leads to a grey figure (a redirect), and then there is no photo at all
const seen = new Map(); // player → { url, until }
export async function photoOf(p, now, load = fetch) {
  const id = Number(p.nhl_id), team = String(p.nhl_rights || p.draft_team || "").toUpperCase();
  if (!id || !/^[A-Z]{3}$/.test(team)) return null;
  const old = seen.get(id);
  if (old && now < old.until) return old.url;
  const url = `https://assets.nhle.com/mugs/nhl/${SEASON}/${team}/${id}.png`;
  try {
    const r = await load(url, { method: "HEAD", redirect: "manual", signal: AbortSignal.timeout(2500) });
    seen.set(id, { url: r.status === 200 ? url : null, until: now + 12 * 3600000 });
  } catch { seen.set(id, { url: old ? old.url : null, until: now + 10 * 60000 }); }
  return seen.get(id).url;
}
export const forgetPhotos = () => seen.clear();

export async function starsPayload(db, results, games, now, load) {
  const [players, goals] = await Promise.all([
    db.prepare("SELECT player_id,team,name_en,name_ru,position,nhl_id,nhl_rights,draft_team,draft_overall FROM tournament_players WHERE tournament=?").bind(T.id).all(),
    db.prepare("SELECT game_no,team,scorer,assists_json FROM tournament_goals WHERE tournament=?").bind(T.id).all(),
  ]);
  // the goals of a result that was taken back do not count
  const played = (goals.results || []).filter((g) => results.some((r) => Number(r.game_no) === Number(g.game_no)));
  const truth = truthOf(T, results), stars = pickStars(players.results || [], played);
  const photos = await Promise.all(stars.map((s) => photoOf(s.p, now, load)));
  return {
    ok: true, now: new Date(now).toISOString(),
    items: stars.map(({ p, g, a }, i) => ({ id: p.player_id, team: p.team, name_ru: p.name_ru, name_en: p.name_en, photo: photos[i], goals: g, assists: a, next: nextOf(p.team, games, truth, now) })),
  };
}
