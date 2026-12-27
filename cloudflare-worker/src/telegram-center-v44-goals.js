// Live Center v44: the goals of the last game day of МЧМ on its page (the owner, 2026-12-27: «отдельно на странице МЧМ, как на главной,
// голы за вчерашний игровой день, все»). The cards, the arrows and the 🔥 are those of «Главное» (v27 and v43), here is only the data.
//   - the source is the same page of Wikipedia the results come from: the scorer, the assists, the time. It has no video, and the clip
//     server cuts only the NHL, so these cards have none
//   - a game is taken when its list is complete (as many goals as the score says), never half of it
//   GET /api/telegram-center-v44/goals   the goals of the last finished game day, the newest first
import { TOURNAMENT as T } from "./telegram-center-v44-bracket-data.js";
import { nhlDateOf, periodShort } from "./telegram-center-v27-home-data.js";

const HOUR = 3600000;
const TAGS = { PP: "PP", PP1: "PP", PP2: "PP", SH: "SH", SH2: "SH", EN: "EN", ENG: "EN", PS: "PS", EA: null, GWG: null };
const TAG_RU = { PP: "в большинстве", SH: "в меньшинстве", EN: "в пустые ворота", PS: "штрафной бросок" };
const pad2 = (n) => String(n).padStart(2, "0");
const plain = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/ø/g, "o").replace(/æ/g, "ae").replace(/ł/g, "l").replace(/đ/g, "d").replace(/ß/g, "ss").replace(/[’`]/g, "'").trim();

// ---- reading Wikipedia ------------------------------------------------------------------------------------------------------------
// «[[Liam Pettersson|Pettersson]] ([[Bosse Meijer|Meijer]]) (PP) – 41:31 / …», for the guests the time stands first
function readSide(field, team) {
  const known = new Map(); // a player is linked once, later only the surname is written
  const text = String(field || "").replace(/<ref[^>]*\/>|<ref[\s\S]*?<\/ref>|<!--[\s\S]*?-->|<[^>]+>/g, "").replace(/\{\{[^{}]*\}\}/g, "")
    .replace(/\[\[([^\]|]+)(?:\|([^\]]*))?\]\]/g, (_, page, label) => {
      const name = page.replace(/\s*\([^)]*\)\s*$/, "").trim(), short = (label || name).trim();
      known.set(plain(short), name);
      return short;
    });
  const name = (s) => known.get(plain(s)) || s;
  return text.split(/\s\/\s/).map((part) => {
    const time = /(\d{1,3}):(\d{2})/.exec(part);
    if (!time) return null;
    const words = [...part.matchAll(/\(([^)]*)\)/g)].flatMap((m) => m[1].split(",")).map((x) => x.trim()).filter(Boolean);
    const scorer = part.replace(time[0], "").replace(/\([^)]*\)/g, "").replace(/^[\s–—-]+|[\s–—-]+$/g, "");
    if (!scorer) return null;
    const tags = words.filter((x) => x.toUpperCase() in TAGS).map((x) => TAGS[x.toUpperCase()]).filter(Boolean);
    return { team, second: Number(time[1]) * 60 + Number(time[2]), scorer: name(scorer), assists: words.filter((x) => !(x.toUpperCase() in TAGS)).map(name).slice(0, 2), tag: tags.includes("EN") ? "EN" : tags[0] || null };
  }).filter(Boolean);
}
// r = a finished game of parseWiki(): the sides of the schedule, the score; first, second = the teams as the box has them.
// The winning shot of a shootout is in the score and not in the list
export function readGoals(r, first, second, goals1, goals2) {
  const list = [...readSide(goals1, first), ...readSide(goals2, second)].sort((a, b) => a.second - b.second);
  const score = { [r.home]: 0, [r.away]: 0 };
  const goals = list.map((g, i) => { score[g.team] += 1; return { ...g, n: i + 1, home_score: score[r.home], away_score: score[r.away] }; });
  const so = r.ending === "SO" ? (r.home_score > r.away_score ? [1, 0] : [0, 1]) : [0, 0];
  return score[r.home] === r.home_score - so[0] && score[r.away] === r.away_score - so[1] ? goals : null;
}

// ---- keeping them -------------------------------------------------------------------------------------------------------------------
const COLUMNS = ["team", "second", "scorer", "assists_json", "tag", "home_score", "away_score"];
// found: the rows of parseWiki() in the order of the kept result; only what changed is written
export async function keepGoals(db, found) {
  const games = found.filter((r) => r.goals && r.goals.length);
  if (!games.length) return 0;
  const old = (await db.prepare("SELECT * FROM tournament_goals WHERE tournament=? ORDER BY game_no,n").bind(T.id).all()).results || [];
  const same = (a, b) => COLUMNS.every((k) => a[k] === b[k]);
  let changed = 0;
  for (const r of games) {
    const had = old.filter((x) => Number(x.game_no) === r.game_no);
    const now = r.goals.map((g) => ({ ...g, assists_json: JSON.stringify(g.assists) }));
    if (had.length === now.length && now.every((g, i) => same(g, had[i]))) continue;
    changed += 1;
    await db.batch([
      db.prepare("DELETE FROM tournament_goals WHERE tournament=? AND game_no=?").bind(T.id, r.game_no),
      ...now.map((g) => db.prepare(`INSERT INTO tournament_goals(tournament,game_no,n,${COLUMNS.join(",")}) VALUES(?,?,?,?,?,?,?,?,?,?)`).bind(T.id, r.game_no, g.n, ...COLUMNS.map((k) => g[k]))),
    ]);
  }
  return changed;
}

// ---- the last game day ----------------------------------------------------------------------------------------------------------------
// the day is counted as on «Главное» (the start minus eight hours), so the night in Moscow belongs to the evening before it.
// A day is over when all its games have results, or six hours after its last game started: the feed does not change in the middle of a night
export function lastDay(results, now) {
  const dayOf = (g) => nhlDateOf(Date.parse(g.start)), days = [...new Set(T.games.map(dayOf))].reverse();
  const has = (g) => results.some((r) => Number(r.game_no) === g.no);
  return days.find((d) => {
    const games = T.games.filter((g) => dayOf(g) === d);
    return games.some(has) && (games.every(has) || now >= Date.parse(games[games.length - 1].start) + 6 * HOUR);
  }) || null;
}
const MONTHS = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];
// «вчера» until the evening after the next one ends; on a day without games, and later, the date
export function dayTitle(day, now) {
  const [, m, d] = day.split("-").map(Number);
  return now < Date.parse(`${day}T08:00:00Z`) + 48 * HOUR ? "Голы вчера" : `Голы · ${d} ${MONTHS[m - 1]}`;
}

// the Russian name from the rosters: the full name, the first and the last word of it («Tor Elis Hansson» is «Tor Elis Viking Hansson»
// there), or the surname; always only when one player of the team fits
export function nameFinder(players) {
  const all = players.map((p) => ({ team: p.team, ru: p.name_ru, en: plain(p.name_en) }));
  return (team, name) => {
    const initial = /^(\p{L})\.\s*(.+)$/u.exec(String(name).trim()), want = plain(initial ? initial[2] : name), own = all.filter((p) => p.team === team);
    const ends = (s) => { const w = s.split(" "); return `${w[0]} ${w[w.length - 1]}`; };
    const full = own.filter((p) => p.en === want), near = want.includes(" ") ? own.filter((p) => ends(p.en) === ends(want)) : [];
    const hits = full.length ? full : near.length ? near : own.filter((p) => p.en.endsWith(` ${want}`) && (!initial || p.en.startsWith(plain(initial[1]))));
    return hits.length === 1 ? hits[0].ru : null;
  };
}

export async function goalsPayload(db, results, now) {
  const day = lastDay(results, now);
  if (!day) return { ok: true, day: null, items: [], waiting: [] };
  const games = T.games.filter((g) => nhlDateOf(Date.parse(g.start)) === day);
  const [goals, players] = await Promise.all([
    db.prepare(`SELECT * FROM tournament_goals WHERE tournament=? AND game_no IN (${games.map(() => "?").join(",")}) ORDER BY game_no DESC,n DESC`).bind(T.id, ...games.map((g) => g.no)).all(),
    db.prepare("SELECT team,name_en,name_ru FROM tournament_players WHERE tournament=?").bind(T.id).all().catch(() => ({ results: [] })),
  ]);
  const ru = nameFinder(players.results || []);
  const items = (goals.results || []).flatMap((g) => {
    const r = results.find((x) => Number(x.game_no) === Number(g.game_no));
    if (!r) return []; // the result was taken back
    const second = Number(g.second), period = second > 3600 ? 4 : Math.max(1, Math.ceil(second / 1200)), played = second - (period - 1) * 1200;
    const playoff = T.games.find((x) => x.no === Number(g.game_no)).stage !== "GR";
    return [{
      key: `w${g.game_no}:${g.n}`, team: g.team, scorer_ru: ru(g.team, g.scorer), scorer_en: g.scorer,
      assists: JSON.parse(g.assists_json).map((a) => ru(g.team, a) || a),
      period_short: periodShort(period, playoff ? 3 : 2), time: `${pad2(Math.floor(played / 60))}:${pad2(played % 60)}`, tag_ru: TAG_RU[g.tag] || null,
      // the first team of the schedule stands on the left, as everywhere on the page of the tournament
      left: r.home, right: r.away, left_score: Number(g.home_score), right_score: Number(g.away_score),
    }];
  });
  const waiting = results.filter((r) => games.some((g) => g.no === Number(r.game_no)) && !items.some((i) => i.key.startsWith(`w${r.game_no}:`))).map((r) => [r.home, r.away]);
  return { ok: true, day, title: dayTitle(day, now), items, waiting };
}

// ---- the 🔥, asked by v43 ----------------------------------------------------------------------------------------------------------------
const KEY = /^w(\d{1,2}):(\d{1,2})$/;
export const parseGoalKey = (raw) => { const m = KEY.exec(String(raw || "").trim()); return m ? { key: m[0], no: Number(m[1]), n: Number(m[2]) } : null; };
export async function goalVotes(db, keys, me) {
  if (!keys.length) return {};
  const rows = (await db.prepare("SELECT game_no,n,COUNT(*) c,SUM(telegram_user_id=?) mine FROM tournament_goal_votes WHERE tournament=? GROUP BY 1,2").bind(me || 0, T.id).all()).results || [];
  return Object.fromEntries(keys.map((k) => { const r = rows.find((x) => Number(x.game_no) === k.no && Number(x.n) === k.n); return [k.key, { n: r ? Number(r.c) : 0, mine: Boolean(r && Number(r.mine)) }]; }));
}
export async function voteGoal(db, k, me, on) {
  if (!(await db.prepare("SELECT 1 x FROM tournament_goals WHERE tournament=? AND game_no=? AND n=?").bind(T.id, k.no, k.n).first())) return null;
  await db.prepare(on ? "INSERT INTO tournament_goal_votes(tournament,game_no,n,telegram_user_id) VALUES(?,?,?,?) ON CONFLICT DO NOTHING" : "DELETE FROM tournament_goal_votes WHERE tournament=? AND game_no=? AND n=? AND telegram_user_id=?").bind(T.id, k.no, k.n, me).run();
  return (await goalVotes(db, [k], me))[k.key];
}
