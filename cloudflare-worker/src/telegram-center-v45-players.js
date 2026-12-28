// Live Center v45: the players of МЧМ-2027, read only (the owner, 2026-12-21). The data comes with the migrations that
// tools/wjc/build_wjc_players.py writes; the screens belong to the tab «МЧМ». Everybody may read, no sign-in.
//   GET /api/telegram-center-v45/teams         the ten teams, the status and the source of every roster
//   GET /api/telegram-center-v45/teams/SWE     a team and its players
//   GET /api/telegram-center-v45/players/<id>  the whole profile of a player
// null = the source does not have it.
import { photoOf } from "./telegram-center-v44-stars.js";
import { ownAudio, ownAudioSource, ownPhotoCredit } from "./telegram-center-v45-media.js";

const API = "/api/telegram-center-v45";
export const TOURNAMENT_ID = "wjc2027";
const TEAM = /^\/api\/telegram-center-v45\/teams\/([A-Z]{3})$/;
const PLAYER = /^\/api\/telegram-center-v45\/players\/([a-z0-9-]{5,80})$/;
const STATUS_RU = { preliminary: "предварительный состав", final: "окончательный состав" };
const POSITION_RU = { G: "вратарь", D: "защитник", F: "нападающий" };

function json(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": status === 200 ? "public, max-age=300" : "no-store", "X-Content-Type-Options": "nosniff" },
  });
}

const list = (text) => { try { const v = JSON.parse(text); return Array.isArray(v) ? v : []; } catch { return []; } };

const teamOf = (r) => ({
  code: r.code, name_ru: r.name_ru, group: r.group_code, status: r.roster_status, status_ru: STATUS_RU[r.roster_status], status_note_ru: r.roster_note_ru,
  announced_on: r.announced_on, checked_on: r.checked_on, source_name: r.source_name, source_url: r.source_url, head_coach: r.head_coach,
  players: Number(r.players) || 0, updated_at: r.updated_at,
});

const audioOf = (r) => ownAudio(r.player_id) || r.audio_url;
const shortOf = (r) => ({
  id: r.player_id, team: r.team, name_en: r.name_en, name_ru: r.name_ru, number: r.number, position: r.position, position_ru: POSITION_RU[r.position],
  birth_date: r.birth_date, height_cm: r.height_cm, weight_kg: r.weight_kg, club: r.club, league: r.league, nhl_id: r.nhl_id, nhl_rights: r.nhl_rights,
  draft: r.draft_year ? { year: r.draft_year, round: r.draft_round, overall: r.draft_overall, team: r.draft_team } : null,
  has_audio: Boolean(audioOf(r)), has_summary: Boolean(r.summary_ru),
});

const fullOf = (r) => ({
  ...shortOf(r),
  name_ru_source: r.name_ru_source, position_detail: r.position_detail, shoots: r.shoots,
  birth_city: r.birth_city, birth_country: r.birth_country, draft_eligible: r.draft_eligible,
  season_id: r.season_id, season: list(r.season_json), stats_source_url: r.stats_source_url, stats_as_of: r.stats_as_of,
  pronunciation: audioOf(r) || r.pronunciation_text ? { audio_url: audioOf(r), text: r.pronunciation_text, source_url: ownAudioSource(r.player_id) || r.pronunciation_source_url } : null,
  summary_ru: r.summary_ru, summary_source_name: r.summary_source_name, summary_source_url: r.summary_source_url,
  sources: list(r.sources_json), updated_at: r.updated_at,
});

// goalies, defence, forwards; inside by number, those without a number last by the surname (all after the first name)
const surname = (r) => r.name_en.split(" ").slice(1).join(" ") || r.name_en;
const byLine = (a, b) => "GDF".indexOf(a.position) - "GDF".indexOf(b.position) || (a.number ?? 1000) - (b.number ?? 1000)
  || surname(a).localeCompare(surname(b), "en") || a.player_id.localeCompare(b.player_id);

const TEAMS = `SELECT t.*,(SELECT COUNT(*) FROM tournament_players p WHERE p.tournament=t.tournament AND p.team=t.code) players
  FROM tournament_teams t WHERE t.tournament=?`;
const oneTeam = async (db, code) => {
  const r = await db.prepare(`${TEAMS} AND t.code=?`).bind(TOURNAMENT_ID, code).first();
  return r ? teamOf(r) : null;
};

export async function handleTelegramCenterV45(request, env, path, { load = fetch } = {}) {
  if (path !== API && !path.startsWith(`${API}/`)) return null;
  const team = TEAM.exec(path), player = PLAYER.exec(path);
  if (path !== `${API}/teams` && !team && !player) return json({ ok: false, error: "not_found" }, 404);
  if (request.method !== "GET") return json({ ok: false, error: "method_not_allowed" }, 405);
  if (!env?.DB) return json({ ok: false, error: "missing_d1_binding" }, 503);
  const db = env.DB;
  try {
    if (team) {
      const t = await oneTeam(db, team[1]);
      if (!t) return json({ ok: false, error: "not_found" }, 404);
      const rows = await db.prepare(`SELECT * FROM tournament_players WHERE tournament=? AND team=?`).bind(TOURNAMENT_ID, team[1]).all();
      return json({ ok: true, tournament: TOURNAMENT_ID, team: t, players: (rows.results || []).sort(byLine).map(shortOf) });
    }
    if (player) {
      const r = await db.prepare("SELECT * FROM tournament_players WHERE tournament=? AND player_id=?").bind(TOURNAMENT_ID, player[1]).first();
      if (!r) return json({ ok: false, error: "not_found" }, 404);
      return json({ ok: true, tournament: TOURNAMENT_ID, team: await oneTeam(db, r.team), player: { ...fullOf(r), photo: await photoOf(r, Date.now(), load), photo_credit: ownPhotoCredit(r.player_id) } });
    }
    const rows = (await db.prepare(`${TEAMS} ORDER BY t.group_code,t.name_ru`).bind(TOURNAMENT_ID).all()).results || [];
    return json({ ok: true, tournament: TOURNAMENT_ID, updated_at: rows.map((r) => r.updated_at).sort().pop() || null, teams: rows.map(teamOf) });
  } catch (error) {
    console.error("v45 players failed", path, error);
    return json({ ok: false, error: "players_failed" }, 503);
  }
}
