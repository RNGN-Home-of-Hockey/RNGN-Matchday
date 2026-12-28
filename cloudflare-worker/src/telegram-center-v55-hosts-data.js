// Live Center v55: who commentates a game (the owner, 2026-12-27: «попросили указывать кто комментирует матч»).
//   - the source is the schedule of the broadcasts, the Google sheet of the editors. Its address is a setting of the server
//     (COMMENTATORS_SHEET), never a part of this public repository. Without the setting nothing is read and nothing is shown
//   - only the date, the time, the league, the two teams and the two commentators are asked for: the other columns of the sheet
//     (keys, links, notes) are not in the answer at all
//   - every 5 minutes: a replaced name replaces, an emptied one disappears. A sheet that does not answer changes nothing
//   - a row belongs to a game when the league, the two teams and the time agree. Nothing is guessed: no row, no name
import { TOURNAMENT as T } from "./telegram-center-v44-bracket-data.js";
import { VISIBLE } from "./telegram-center-v52-talks.js";

const META_KEY = "game_commentators_v1";
const HOUR = 3600000, DAY = 24 * HOUR;
export const KEEP_MS = 14 * DAY;                    // the names of a played game stay this long
const FROM = -2 * DAY, TO = 14 * DAY;               // the games the sheet is asked about
const NEAR = 4 * HOUR;                              // a moved start; the same two teams never play twice within it
const COLUMNS = ["", "время", "лига", "дома", "на выезде", "комментатор 1", "комментатор 2"];

// ---- the names of the teams ----------------------------------------------------------------------------------------------------------
// «Рейнджерс» and «Рейнджерз» are one team: the last letter is not compared
const plain = (v) => String(v ?? "").toLowerCase().replace(/ё/g, "е").replace(/[^a-zа-я0-9]+/g, " ").trim().replace(/[сз]$/, "");
const NHL = {
  ANA: "Анахайм Дакс", BOS: "Бостон Брюинз", BUF: "Баффало Сэйбрз", CAR: "Каролина Харрикейнз", CBJ: "Коламбус Блю Джекетс", CGY: "Калгари Флэймз",
  CHI: "Чикаго Блэкхокс", COL: "Колорадо Эвеланш", DAL: "Даллас Старз", DET: "Детройт Ред Уингз", EDM: "Эдмонтон Ойлерз", FLA: "Флорида Пантерз",
  LAK: "Лос-Анджелес Кингз", MIN: "Миннесота Уайлд", MTL: "Монреаль Канадиенс", NJD: "Нью-Джерси Девилз", NSH: "Нэшвилл Предаторз", NYI: "Нью-Йорк Айлендерз",
  NYR: "Нью-Йорк Рейнджерз", OTT: "Оттава Сенаторз", PHI: "Филадельфия Флайерз", PIT: "Питтсбург Пингвинз", SEA: "Сиэтл Кракен", SJS: "Сан-Хосе Шаркс",
  STL: "Сент-Луис Блюз", TBL: "Тампа-Бэй Лайтнинг", TOR: "Торонто Мэйпл Лифс", UTA: "Юта Мэммот", VAN: "Ванкувер Кэнакс", VGK: "Вегас Голден Найтс",
  WPG: "Виннипег Джетс", WSH: "Вашингтон Кэпиталз",
};
const index = (pairs) => new Map(pairs.map(([code, name]) => [plain(name), code]));
const TEAMS = { "НХЛ": index(Object.entries(NHL)), "МЧМ": index(Object.entries(T.teams).map(([code, t]) => [code, t.name])) };
const STAGE = /финал|место/i; // the play-offs of МЧМ stand in the sheet without the teams

// ---- the sheet -----------------------------------------------------------------------------------------------------------------------
export function parseCsv(text) {
  const rows = [];
  let row = [], cell = "", quoted = false;
  const s = String(text ?? "");
  for (let i = 0; i < s.length; i += 1) {
    const c = s[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (s[i + 1] === '"') { cell += '"'; i += 1; } else quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === ",") { row.push(cell); cell = ""; } else if (c === "\n") { row.push(cell.replace(/\r$/, "")); rows.push(row); row = []; cell = ""; } else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows;
}
// «Имя Фамилия», in letters: a note in the cell («студия», «?», a phone) is not a person
export function cleanName(v) {
  const s = String(v ?? "").replace(/\s+/g, " ").trim();
  return s.length <= 60 && /^\p{Lu}[\p{L}'’-]+(?: \p{Lu}[\p{L}'’-]+){1,2}$/u.test(s) ? s : null;
}
// null = not the table we know: a moved column must never show something else as a name
export function readSheet(text) {
  const rows = parseCsv(text), head = (rows.shift() || []).map((x) => x.trim().toLowerCase());
  if (head.length !== COLUMNS.length || !COLUMNS.every((x, i) => i === 0 || head[i] === x)) return null;
  const out = [];
  for (const r of rows) {
    const d = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec((r[0] || "").trim()), t = /^(\d{1,2}):(\d{2})/.exec((r[1] || "").trim());
    const league = (r[2] || "").trim(), teams = TEAMS[league];
    if (!d || !t || !teams) continue;
    const a = teams.get(plain(r[3])), b = teams.get(plain(r[4]));
    const pair = a && b && a !== b ? [a, b].sort().join("-") : null;
    if (!pair && !(league === "МЧМ" && STAGE.test(r[3] || "") && STAGE.test(r[4] || ""))) continue;
    // the time of Moscow
    const at = Date.UTC(+d[3], +d[2] - 1, +d[1], +t[1] - 3, +t[2]);
    out.push({ league, pair, at, names: [...new Set([r[5], r[6]].map(cleanName).filter(Boolean))] });
  }
  return out;
}

// game: { league, start (ms), home, away }. Two rows that say different things about one game: nobody
export function namesFor(rows, game) {
  const own = rows.filter((r) => r.league === game.league), pair = game.home && game.away ? [game.home, game.away].sort().join("-") : null;
  const far = (r) => Math.abs(r.at - game.start);
  let hits = pair ? own.filter((r) => r.pair === pair && far(r) <= NEAR) : [];
  if (!hits.length) hits = own.filter((r) => !r.pair && r.at === game.start);
  const best = Math.min(...hits.map(far)), said = [...new Set(hits.filter((r) => far(r) === best).map((r) => r.names.join("|")))];
  return said.length === 1 && said[0] ? said[0].split("|") : [];
}

export function sheetUrl(setting) {
  const m = /^https:\/\/docs\.google\.com\/spreadsheets\/d\/([A-Za-z0-9_-]{20,})\/.*[?#&]gid=(\d+)/.exec(String(setting || "").trim());
  if (!m) return null;
  const q = "select A,C,E,F,G,H,I where E='МЧМ' or E='НХЛ'";
  return `https://docs.google.com/spreadsheets/d/${m[1]}/gviz/tq?tqx=out:csv&gid=${m[2]}&headers=1&tq=${encodeURIComponent(q)}`;
}

// ---- kept in the app -----------------------------------------------------------------------------------------------------------------
// {"nhl:2026020560": {at, names}, "wjc:5": …}
export async function loadKept(db) {
  try { return JSON.parse((await db.prepare("SELECT meta_value v FROM data_core_meta WHERE meta_key=?").bind(META_KEY).first())?.v || "{}"); } catch { return {}; }
}

// games: [{ key, league, start, home, away }] of the window
export function nextKept(kept, rows, games, now) {
  const out = {}, asked = new Set(games.map((g) => g.key));
  for (const [key, v] of Object.entries(kept)) if (!asked.has(key) && now - v.at < KEEP_MS && v.at - now < TO) out[key] = v;
  for (const g of games) { const names = namesFor(rows, g); if (names.length) out[g.key] = { at: g.start, names }; }
  return out;
}

export async function syncCommentators(env, { now = Date.now(), load = fetch, wjcGames = [] } = {}) {
  const url = sheetUrl(env?.COMMENTATORS_SHEET);
  if (!url || !env?.DB) return { ok: true, skipped: true };
  const answer = await load(url, { signal: AbortSignal.timeout(20000) });
  const rows = answer.ok ? readSheet(await answer.text()) : null;
  // the address is not written to the log
  if (!rows || !rows.length) throw new Error(`the sheet of the commentators is not readable (${answer.status})`);
  const nhl = (await env.DB.prepare("SELECT game_pk,scheduled_start_utc,home_tri,away_tri FROM games WHERE scheduled_start_utc>=? AND scheduled_start_utc<?")
    .bind(new Date(now + FROM).toISOString(), new Date(now + TO).toISOString()).all()).results || [];
  const games = [
    ...nhl.map((g) => ({ key: `nhl:${g.game_pk}`, league: "НХЛ", start: Date.parse(g.scheduled_start_utc), home: g.home_tri, away: g.away_tri })),
    ...wjcGames.map((g) => ({ key: `wjc:${g.no}`, league: "МЧМ", start: Date.parse(g.start), home: g.home, away: g.away })).filter((g) => g.start >= now + FROM && g.start < now + TO),
  ];
  const kept = await loadKept(env.DB), next = nextKept(kept, rows, games, now), text = JSON.stringify(next);
  if (text !== JSON.stringify(kept)) {
    await env.DB.prepare("INSERT INTO data_core_meta(meta_key,meta_value,updated_at) VALUES(?,?,CURRENT_TIMESTAMP) ON CONFLICT(meta_key) DO UPDATE SET meta_value=excluded.meta_value,updated_at=CURRENT_TIMESTAMP").bind(META_KEY, text).run();
  }
  return { ok: true, games: games.length, named: Object.keys(next).length };
}

// ---- the profile ---------------------------------------------------------------------------------------------------------------------
// the whole name, in any order of the words; only when exactly one shown commentator has it
const nameKey = (v) => String(v ?? "").toLowerCase().replace(/ё/g, "е").trim().split(/\s+/).sort().join(" ");
export function profileFinder(hosts) {
  const by = new Map();
  for (const h of hosts) for (const k of new Set([nameKey(h.display_name), nameKey(h.full_name)])) if (k.includes(" ")) by.set(k, [...(by.get(k) || []), h.public_id]);
  return (name) => { const ids = by.get(nameKey(name)) || []; return ids.length === 1 ? ids[0] : null; };
}
export async function commentatorsPayload(db) {
  const [kept, hosts] = await Promise.all([
    loadKept(db),
    db.prepare(`SELECT s.public_id,h.display_name,p.full_name FROM host_settings s JOIN app_hosts h ON h.telegram_user_id=s.telegram_user_id
      JOIN host_profiles p ON p.telegram_user_id=s.telegram_user_id WHERE ${VISIBLE}`).all().catch(() => ({ results: [] })),
  ]);
  const find = profileFinder(hosts.results || []), games = {};
  for (const [key, v] of Object.entries(kept)) games[key] = v.names.map((name) => ({ name, host: find(name) }));
  return { ok: true, games };
}
