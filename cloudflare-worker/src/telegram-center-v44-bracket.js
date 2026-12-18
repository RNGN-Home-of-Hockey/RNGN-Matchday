// Live Center v44: «Сетка МЧМ-2027» (the owner, 2026-12-18: «заполните сетку этого турнира прямо в нашем приложении… наши комментаторы
// заполнили сетки… приходите, соревнуйтесь с нами»).
//   - a fan puts the teams of both groups in order and plays the play-off to the champion; the bracket can be changed until the first game
//   - a commentator (app_hosts) fills his own bracket in the same app, nobody does it for him; it is open to everybody at once.
//     The brackets of the other fans open with the first game
//   - the points are counted again from the results every time they change; they count for the level too (weekXpOf)
//   - the results: Wikipedia by the schedule, or an admin in the bot; what an admin typed is never overwritten
//   GET  /api/telegram-center-v44/bracket              my bracket, the results so far, is it still open
//   POST /api/telegram-center-v44/bracket              {bracket}
//   GET  /api/telegram-center-v44/board                the table, the fans against the commentators
//   GET  /api/telegram-center-v44/brackets/<public id> the bracket of a commentator, or of a fan after the start
//   POST /api/telegram-center-v44/test                 {action}: only with BRACKET_TEST_MODE=1 (the test copy), 404 otherwise
// The bot (admins only): /wjc · /wjc Швеция Финляндия 3:2 от · /wjc чф SWE LAT 6:3 · /wjc_undo 12
import { bracketApp } from "./telegram-center-v44-bracket-ui.js";
import { TOURNAMENT as T, bracketRules, lockOf, parseWiki, scoreOf, testResults, truthOf } from "./telegram-center-v44-bracket-data.js";
import { telegramAuth, upsertTelegramUser } from "./telegram-center-v29-predictions.js";
import { fanLabel } from "./telegram-center-v29-predictions-data.js";

export const SCRIPT_PATH = "/telegram-app/v44-bracket.js";
export const BUILD = "44.0";
const API = "/api/telegram-center-v44";
const ONE = /^\/api\/telegram-center-v44\/brackets\/([a-f0-9]{16})$/;
export const BOARD_LIMIT = 100;
const MAX_BODY = 4000;
const WIKI = "https://en.wikipedia.org/w/api.php?action=parse&page=2027_World_Junior_Ice_Hockey_Championships&prop=wikitext&format=json&formatversion=2";
const FETCH_MS = 15000;
const RULES = bracketRules();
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

const resultsOf = async (db) => (await db.prepare("SELECT game_no,home,away,home_score,away_score,ending,source FROM tournament_results WHERE tournament=? ORDER BY game_no").bind(T.id).all()).results || [];
// closed by the clock, or by the first result (on the test copy the results come before the date)
const isLocked = (rows, now) => now >= Date.parse(lockOf(T)) || rows.length > 0;

function publicBracket(row, truth) {
  const bracket = JSON.parse(row.bracket_json);
  return { id: row.public_id, bracket, score: scoreOf(bracket, truth, T.points), updated_at: row.updated_at };
}

async function rankOf(db, id) {
  const r = await db.prepare(`SELECT n FROM (SELECT b.telegram_user_id id,ROW_NUMBER() OVER (ORDER BY ${ORDER}) n FROM tournament_brackets b WHERE b.tournament=?) WHERE id=?`).bind(T.id, id).first();
  return r ? Number(r.n) : null;
}

async function mine(env, auth, now) {
  const db = env.DB;
  const rows = await resultsOf(db);
  const truth = truthOf(T, rows);
  const row = auth.ok ? await db.prepare("SELECT * FROM tournament_brackets WHERE tournament=? AND telegram_user_id=?").bind(T.id, auth.user.id).first() : null;
  return {
    ok: true, signed_in: auth.ok, locked: isLocked(rows, now), lock: lockOf(T), truth,
    test: testMode(env) ? { results: rows.some((r) => r.source === "test") } : null,
    my: row ? { ...publicBracket(row, truth), rank: await rankOf(db, auth.user.id) } : null,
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
  if (isLocked(await resultsOf(db), now)) return json({ ok: false, error: "bracket_closed" }, 409);
  const bracket = RULES.clean(body?.bracket, T.teams);
  if (!bracket) return json({ ok: false, error: "invalid_bracket" }, 400);
  await upsertTelegramUser(db, auth.user);
  const text = JSON.stringify(bracket);
  // saving the same bracket again does not move its time: the earlier one is higher on equal points
  await db.prepare(`INSERT INTO tournament_brackets(tournament,telegram_user_id,public_id,bracket_json,champion) VALUES(?,?,?,?,?)
    ON CONFLICT(tournament,telegram_user_id) DO UPDATE SET
      updated_at=CASE WHEN tournament_brackets.bracket_json=excluded.bracket_json THEN tournament_brackets.updated_at ELSE CURRENT_TIMESTAMP END,
      bracket_json=excluded.bracket_json,champion=excluded.champion`).bind(T.id, auth.user.id, hex(8), text, bracket.c).run();
  return json(await mine(env, auth, now));
}

const NAMES = `(SELECT h.display_name FROM app_hosts h WHERE h.telegram_user_id=b.telegram_user_id AND h.active=1) host,
  (SELECT a.display_username FROM app_user_profiles a WHERE a.telegram_user_id=b.telegram_user_id) nick,
  COALESCE((SELECT f.public_board FROM fan_profiles f WHERE f.telegram_user_id=b.telegram_user_id),1) public_board`;
// a fan who hid his name in the tables of the app stays hidden here; a commentator is public
const person = (r) => (r.host ? { name: r.host, host: true } : { name: Number(r.public_board) === 0 ? "Болельщик скрыл имя" : fanLabel(r.telegram_user_id, r.nick), host: false });

async function board(request, env, now) {
  const db = env.DB;
  const auth = await whoIs(request, env, false);
  const me = auth.ok ? auth.user.id : null;
  const rows = await resultsOf(db);
  const locked = isLocked(rows, now);
  const [top, hosts, sides] = await Promise.all([
    db.prepare(`SELECT b.telegram_user_id,b.public_id,b.champion,b.score,${NAMES} FROM tournament_brackets b WHERE b.tournament=? ORDER BY ${ORDER} LIMIT ${BOARD_LIMIT}`).bind(T.id).all(),
    db.prepare(`SELECT b.telegram_user_id,b.public_id,b.champion,b.score,${NAMES} FROM tournament_brackets b WHERE b.tournament=? AND ${HOST} ORDER BY ${ORDER}`).bind(T.id).all(),
    db.prepare(`SELECT ${HOST} host,COUNT(*) n,AVG(b.score) score FROM tournament_brackets b WHERE b.tournament=? GROUP BY 1`).bind(T.id).all(),
  ]);
  const side = (host) => { const s = (sides.results || []).find((x) => Number(x.host) === host); return { players: s ? Number(s.n) : 0, average: s && rows.length ? average(s.score) : null }; };
  // before the start the choice of a fan is hidden: only the commentators play with open cards
  const line = (r, i) => {
    const p = person(r), open = p.host || locked || r.telegram_user_id === me;
    return { rank: i === null ? null : i + 1, ...p, me: Number(r.telegram_user_id) === me, id: open ? r.public_id : null, champion: open ? r.champion : null, score: Number(r.score) || 0 };
  };
  const list = (top.results || []).map(line);
  return json({
    ok: true, locked, started: rows.length > 0, played: rows.length, total: T.games.length,
    fans: side(0), hosts_side: side(1), rows: list, hosts: (hosts.results || []).map((r) => line(r, null)),
    my_rank: me ? list.find((r) => r.me)?.rank || (await rankOf(db, me)) : null,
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
// every bracket is counted again; only the changed ones are written
export async function recount(db) {
  const truth = truthOf(T, await resultsOf(db));
  const all = (await db.prepare("SELECT telegram_user_id id,bracket_json,score FROM tournament_brackets WHERE tournament=?").bind(T.id).all()).results || [];
  const changed = all.map((r) => ({ id: r.id, was: Number(r.score), now: scoreOf(JSON.parse(r.bracket_json), truth, T.points).total })).filter((r) => r.was !== r.now);
  for (let i = 0; i < changed.length; i += 50) {
    await db.batch(changed.slice(i, i + 50).map((r) => db.prepare("UPDATE tournament_brackets SET score=? WHERE tournament=? AND telegram_user_id=?").bind(r.now, T.id, r.id)));
  }
  return { brackets: all.length, changed: changed.length };
}

const put = (db, r, source, adminId = null) => db.prepare(`INSERT INTO tournament_results(tournament,game_no,home,away,home_score,away_score,ending,source,entered_by) VALUES(?,?,?,?,?,?,?,?,?)
  ON CONFLICT(tournament,game_no) DO UPDATE SET home=excluded.home,away=excluded.away,home_score=excluded.home_score,away_score=excluded.away_score,
    ending=excluded.ending,source=excluded.source,entered_by=excluded.entered_by,updated_at=CURRENT_TIMESTAMP`)
  .bind(T.id, r.game_no, r.home, r.away, r.home_score, r.away_score, r.ending, source, adminId);

// every five minutes: asks Wikipedia only while a finished game has no result yet, and once an hour for corrections
export async function runBracketResults(env, { now = Date.now(), load = loadWiki } = {}) {
  if (!env?.DB || testMode(env)) return { skipped: "off" };
  const last = Date.parse(T.games[T.games.length - 1].start);
  if (now < Date.parse(lockOf(T)) + 2 * 3600000 || now > last + 48 * 3600000) return { skipped: "dates" };
  const db = env.DB;
  const have = new Map((await resultsOf(db)).map((r) => [Number(r.game_no), r]));
  const due = T.games.filter((g) => Date.parse(g.start) + 2 * 3600000 <= now && !have.has(g.no));
  if (!due.length && new Date(now).getUTCMinutes() >= 5) return { skipped: "nothing_due" };
  const found = parseWiki(await load(), T, now).filter((r) => {
    const old = have.get(r.game_no);
    if (!old) return true;
    return old.source === "wiki" && ["home", "away", "home_score", "away_score", "ending"].some((k) => old[k] !== r[k]);
  });
  if (found.length) {
    await db.batch(found.map((r) => put(db, r, "wiki")));
    await recount(db);
  }
  return { found: found.length, due: due.length };
}

async function loadWiki() {
  const r = await fetch(WIKI, { headers: { "User-Agent": "bracket-results/1.0", Accept: "application/json" }, signal: AbortSignal.timeout(FETCH_MS) });
  if (!r.ok) throw new Error(`wiki_http_${r.status}`);
  const text = (await r.json())?.parse?.wikitext;
  if (!text) throw new Error("wiki_empty");
  return text;
}

// ---- the bot (admins only) ---------------------------------------------------------------------------------------------------------
export const BRACKET_COMMANDS = ["wjc", "wjc_undo"];
export const BRACKET_HELP = [
  "Сетка МЧМ (результаты приходят сами; если опаздывают, введите счёт):",
  "/wjc — какие результаты есть и каких ждём",
  "/wjc Швеция Финляндия 3:2 — матч группы; в овертайме добавьте «от», по буллитам «бул»",
  "/wjc чф Швеция Латвия 6:3 — плей-офф: чф, пф, 3м (за третье место), финал, стык",
  "/wjc_undo 12 — убрать результат матча № 12",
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
  const g = r.stage === "GR" ? games.find(pair) : games.find((x) => known && x.no === Number(known.game_no)) || games.find((x) => !rows.some((y) => Number(y.game_no) === x.no));
  if (!g) { await reply(r.stage === "GR" ? "В группах такой пары нет. Если это плей-офф, добавьте стадию: /wjc чф Швеция Латвия 6:3" : "Все матчи этой стадии уже введены. Список: /wjc, убрать: /wjc_undo номер"); return true; }
  if (now < Date.parse(g.start)) { await reply("Этот матч ещё не начался."); return true; }
  // a team plays a stage of the play-off once
  const twice = r.stage !== "GR" && rows.find((x) => Number(x.game_no) !== g.no && games.some((y) => y.no === Number(x.game_no)) && [x.home, x.away].some((k) => k === r.home || k === r.away));
  if (twice) { await reply(`Эта сборная уже есть на этой стадии: ${say(twice)}. Если там ошибка: /wjc_undo ${twice.game_no}`); return true; }
  const swap = r.stage === "GR" && g.home !== r.home;
  const row = swap ? { ...r, home: r.away, away: r.home, home_score: r.away_score, away_score: r.home_score } : r;
  await put(db, { ...row, game_no: g.no }, "admin", adminId).run();
  const c = await recount(db);
  await reply(`Записал: ${say({ ...row, game_no: g.no })} (${STAGE_RU[g.stage]}) ✅ Очки пересчитаны, изменилось сеток: ${c.changed}.`);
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
  } else if (body.action === "host") {
    await upsertTelegramUser(db, auth.user);
    await db.prepare(`INSERT INTO app_hosts(telegram_user_id,display_name,active) VALUES(?,?,1) ON CONFLICT(telegram_user_id) DO UPDATE SET active=1-active`).bind(auth.user.id, "Тестовый комментатор").run();
  } else return json({ ok: false, error: "invalid_action" }, 400);
  return json(await mine(env, auth, now));
}

export async function handleTelegramCenterV44(request, env, path, { now = () => Date.now() } = {}) {
  if (path === SCRIPT_PATH) {
    if (request.method !== "GET") return new Response("method_not_allowed", { status: 405 });
    const { id, title, short, closes_ru, final_ru, look, points, teams } = T;
    const settings = JSON.stringify({ id, title, short, closes_ru, final_ru, look, points, teams }).replace(/</g, "\\u003c");
    const body = `(function(){const __name=(target,value)=>target;(${bracketApp.toString()})((${bracketRules.toString()})(),${settings});})();`;
    return new Response(body, { headers: { "Content-Type": "application/javascript; charset=utf-8", "Cache-Control": "no-store, no-cache, must-revalidate", "X-Content-Type-Options": "nosniff" } });
  }
  if (path !== API && !path.startsWith(`${API}/`)) return null;
  if (!env?.DB) return json({ ok: false, error: "missing_d1_binding" }, 503);
  const at = now(), method = request.method, person = ONE.exec(path);
  try {
    if (path === `${API}/bracket` && method === "GET") return json(await mine(env, await whoIs(request, env, false), at));
    if (path === `${API}/bracket` && method === "POST") return await save(request, env, at);
    if (path === `${API}/board` && method === "GET") return await board(request, env, at);
    if (person && method === "GET") return await one(request, env, at, person[1]);
    if (path === `${API}/test` && method === "POST" && testMode(env)) return await testAction(request, env, at);
  } catch (error) {
    console.error("v44 bracket failed", path, error);
    return json({ ok: false, error: "bracket_failed" }, 503);
  }
  const known = path === `${API}/bracket` || path === `${API}/board` || Boolean(person);
  return json({ ok: false, error: known ? "method_not_allowed" : "not_found" }, known ? 405 : 404);
}
