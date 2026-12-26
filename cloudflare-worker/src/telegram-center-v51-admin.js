// Live Center v51: «Админка» for the SMM and the admins (the owner, 2026-12-26: «чтобы они могли заводить опросы недели, забирать
// статистику по проголосовавшим в виде цифр… по каждому матчу и опросу и прогнозу, видеть все сетки»).
//   Two roles: admin (app_admins, everything as before) and smm (app_smm, only what is here). The role is read from the base on every
//   request; a guest gets 401, everybody else 403. No phones and no Telegram ids in the answers; a fan who hid his name stays hidden.
//   GET  /api/telegram-center-v51/me          {role: "admin" | "smm" | null}: whether to show the way in
//   GET  /api/telegram-center-v51/week        the questions of the week with their numbers
//   POST /api/telegram-center-v51/week/check  {text, kind, options}: the card as the fans will see it, nothing is saved
//   POST /api/telegram-center-v51/week        {text, kind, options}: asks it; the open question is closed
//   POST /api/telegram-center-v51/week/close  {id}
//   POST /api/telegram-center-v51/week/result {id, answer}
//   GET  /api/telegram-center-v51/games?league=nhl|wjc&date=2026-12-26
//   GET  /api/telegram-center-v51/game?league=nhl|wjc&id=2026020511
//   GET  /api/telegram-center-v51/brackets?side=all|fans|hosts&q=…
// The bot (admins): /smm · /smm_add @nick · /smm_del @nick
import { adminApp } from "./telegram-center-v51-admin-ui.js";
import { bracketStats, bracketsText, dayText, gameStats, gameText, questionStats, questionText } from "./telegram-center-v51-admin-data.js";
import { telegramAuth, upsertTelegramUser } from "./telegram-center-v29-predictions.js";
import { FINAL_STATES, GAME_TYPES, OPEN_STATES, VOID_STATES, addDays, dayStartUtc, nhlDateOf } from "./telegram-center-v29-predictions-data.js";
import { WEEK_XP, checkWeek, closeQuestion, createQuestion, optionsOf, settleQuestion, weekPayload } from "./telegram-center-v37-week.js";
import { NAMES, gamesNow, isLocked, person, resultsOf } from "./telegram-center-v44-bracket.js";
import { TOURNAMENT as T } from "./telegram-center-v44-bracket-data.js";
import { SHORT_RU } from "./telegram-center-v7.js";

export const SCRIPT_PATH = "/telegram-app/v51-admin.js";
export const BUILD = "51.0";
const API = "/api/telegram-center-v51";
const QUESTIONS = 20;
const NAMES_SHOWN = 30;
const BRACKETS_SHOWN = 100;
const MAX_BODY = 4000;
const HOST = "EXISTS(SELECT 1 FROM app_hosts h WHERE h.telegram_user_id=b.telegram_user_id AND h.active=1)";

function json(payload, status = 200) {
  return new Response(JSON.stringify(payload), { status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });
}
const all = async (statement) => (await statement.all()).results || [];

export async function roleOf(db, id) {
  const r = await db.prepare(`SELECT EXISTS(SELECT 1 FROM app_admins WHERE telegram_user_id=?1) admin,EXISTS(SELECT 1 FROM app_smm WHERE telegram_user_id=?1) smm;`).bind(id).first();
  return Number(r?.admin) ? "admin" : Number(r?.smm) ? "smm" : null;
}

// the people behind an answer: the commentators first, then the fans; `where` is about b
async function peopleOf(db, table, where, args) {
  const rows = await all(db.prepare(`SELECT b.telegram_user_id,${NAMES} FROM ${table} b WHERE ${where} ORDER BY host IS NULL,host,b.updated_at LIMIT ${NAMES_SHOWN};`).bind(...args));
  // a fan who hid his name is in the sums only
  return rows.filter((r) => r.host || Number(r.public_board) !== 0).map(person).map((p) => ({ name: p.name, host: p.host }));
}

// ---- the question of the week ------------------------------------------------------------------------------------------------------
async function week(db) {
  const list = await all(db.prepare(`SELECT * FROM week_questions WHERE status<>'hidden' ORDER BY CASE status WHEN 'open' THEN 0 ELSE 1 END,created_at DESC,question_id DESC LIMIT ${QUESTIONS};`));
  const ids = list.map((q) => q.question_id);
  const rows = ids.length ? await all(db.prepare(`SELECT b.question_id q,b.answer,${HOST} host,COUNT(*) n FROM week_answers b WHERE b.question_id IN (${ids.map(() => "?").join(",")}) GROUP BY 1,2,3;`).bind(...ids)) : [];
  const questions = [];
  for (const q of list) {
    const options = optionsOf(q), answer = q.status === "settled" ? q.answer : null;
    const stats = questionStats(options, rows.filter((r) => r.q === q.question_id), answer);
    const out = { id: Number(q.question_id), text: q.text, status: q.status, created_at: q.created_at, answer, answer_label: options.find((o) => o.key === answer)?.label || null, options: options.map(({ key, label }) => ({ key, label })), stats };
    out.people = answer ? await peopleOf(db, "week_answers", "b.question_id=? AND b.answer=?", [q.question_id, answer]) : [];
    out.post = questionText(out, stats);
    questions.push(out);
  }
  return { ok: true, xp: WEEK_XP, questions };
}

async function weekAct(request, db, action, userId) {
  const raw = await request.text();
  if (raw.length > MAX_BODY) return json({ ok: false, error: "too_big" }, 413);
  let body = null;
  try { body = JSON.parse(raw); } catch { /* answered below */ }
  if (!body || typeof body !== "object") return json({ ok: false, error: "invalid_json" }, 400);
  if (action === "" || action === "/check") {
    const w = checkWeek(body);
    if (w.error) return json({ ok: false, error: w.error }, 400);
    if (action) return json({ ok: true, question: weekPayload({ question_id: 0, text: w.text, kind: w.kind, options_json: JSON.stringify(w.options), status: "open" }, [], [], null, false).question });
    await createQuestion(db, w, userId);
    return json(await week(db));
  }
  const id = Number(body.id);
  const q = Number.isSafeInteger(id) && id > 0 ? await db.prepare("SELECT * FROM week_questions WHERE question_id=? LIMIT 1;").bind(id).first() : null;
  if (!q || q.status === "hidden") return json({ ok: false, error: "question_not_found" }, 404);
  if (action === "/result" && !optionsOf(q).some((o) => o.key === body.answer)) return json({ ok: false, error: "invalid_answer" }, 400);
  const done = action === "/close" ? await closeQuestion(db, id) : await settleQuestion(db, id, body.answer);
  if (!done) return json({ ok: false, error: action === "/close" ? "question_closed" : "question_settled" }, 409);
  return json(await week(db));
}

// ---- the games ----------------------------------------------------------------------------------------------------------------------
// One shape for both leagues: {id, league, start, status: future | live | final | void, left, right, result: {l, r, ending} | null}
const nhlTeam = (tri) => ({ code: tri, name: SHORT_RU[tri] || tri });
function nhlGame(g) {
  const state = String(g.game_state || "").toUpperCase(), l = Number(g.away_score), r = Number(g.home_score);
  const final = FINAL_STATES.has(state) && l !== r;
  return {
    id: Number(g.game_pk), league: "nhl", start: g.scheduled_start_utc, left: nhlTeam(g.away_tri), right: nhlTeam(g.home_tri),
    status: VOID_STATES.has(state) ? "void" : final ? "final" : OPEN_STATES.has(state) ? "future" : "live",
    result: final ? { l, r, ending: g.period_type || "REG" } : null,
  };
}
const wjcTeam = (code) => ({ code, name: T.teams[code]?.name || code });
function wjcGame(g, now) {
  const r = g.result;
  return {
    id: g.no, league: "wjc", start: g.start, left: wjcTeam(g.home), right: wjcTeam(g.away), status: r ? "final" : now >= Date.parse(g.start) ? "live" : "future",
    result: r ? { l: Number(r.home_score), r: Number(r.away_score), ending: r.ending } : null,
  };
}
const NHL_SELECT = `SELECT game_pk,scheduled_start_utc,game_state,home_tri,away_tri,home_score,away_score,period_type FROM games WHERE game_type IN (${GAME_TYPES.join(",")})`;
// a guess of the winner alone has −1 for the loser (v44): it is a voice without a score
const VOTES = {
  nhl: { table: "fan_predictions", side: "CASE b.pick WHEN 'away' THEN 'l' ELSE 'r' END", l: "b.score_away", r: "b.score_home" },
  wjc: { table: "tournament_picks", side: "CASE WHEN b.home_score>b.away_score THEN 'l' ELSE 'r' END", l: "CASE WHEN min(b.home_score,b.away_score)>=0 THEN b.home_score END", r: "CASE WHEN min(b.home_score,b.away_score)>=0 THEN b.away_score END" },
};
// the guesses for another pair of a play-off game do not count
const whereOf = (g) => (g.league === "nhl" ? ["b.game_pk=? AND b.pick IN ('home','away')", [g.id]] : ["b.tournament=? AND b.game_no=? AND b.home=? AND b.away=?", [T.id, g.id, g.left.code, g.right.code]]);
async function statsOf(db, g) {
  const v = VOTES[g.league], [where, args] = whereOf(g);
  return gameStats(await all(db.prepare(`SELECT ${v.side} side,${HOST} host,${v.l} l,${v.r} r,COUNT(*) n FROM ${v.table} b WHERE ${where} GROUP BY 1,2,3,4;`).bind(...args)), g.result);
}

async function games(db, params, now) {
  const league = params.get("league") === "wjc" ? "wjc" : "nhl";
  const days = T.games.map((g) => nhlDateOf(g.start)), first = days[0], last = days[days.length - 1], today = nhlDateOf(new Date(now).toISOString());
  const asked = params.get("date");
  let date = /^\d{4}-\d{2}-\d{2}$/.test(asked || "") && addDays(asked, 0) === asked ? asked : today;
  let list;
  if (league === "wjc") {
    date = date < first ? first : date > last ? last : date;
    list = (await gamesNow(db, await resultsOf(db))).filter((g) => g.home && nhlDateOf(g.start) === date).map((g) => wjcGame(g, now));
  } else {
    list = (await all(db.prepare(`${NHL_SELECT} AND scheduled_start_utc>=? AND scheduled_start_utc<? ORDER BY scheduled_start_utc,game_pk;`).bind(dayStartUtc(date), dayStartUtc(addDays(date, 1))))).map(nhlGame);
  }
  const out = await Promise.all(list.map(async (g) => ({ ...g, stats: await statsOf(db, g) })));
  return { ok: true, league, date, prev: league === "wjc" && date <= first ? null : addDays(date, -1), next: league === "wjc" && date >= last ? null : addDays(date, 1), games: out, post: dayText(out) };
}

async function game(db, params, now) {
  const league = params.get("league"), id = Number(params.get("id"));
  if (!["nhl", "wjc"].includes(league) || !Number.isSafeInteger(id) || id <= 0) return json({ ok: false, error: "invalid_game" }, 400);
  let g = null;
  if (league === "nhl") {
    const row = await db.prepare(`${NHL_SELECT} AND game_pk=? LIMIT 1;`).bind(id).first();
    g = row && nhlGame(row);
  } else {
    const row = (await gamesNow(db, await resultsOf(db))).find((x) => x.no === id && x.home);
    g = row && wjcGame(row, now);
  }
  if (!g) return json({ ok: false, error: "game_not_found" }, 404);
  const stats = await statsOf(db, g);
  let exact = [], hosts = [];
  if (g.result) {
    const v = VOTES[league], [where, args] = whereOf(g);
    [exact, hosts] = await Promise.all([
      peopleOf(db, v.table, `${where} AND (${v.l})=? AND (${v.r})=?`, [...args, g.result.l, g.result.r]),
      peopleOf(db, v.table, `${where} AND ${v.side}=? AND ${HOST}`, [...args, g.result.l > g.result.r ? "l" : "r"]),
    ]);
  }
  return json({ ok: true, game: { ...g, stats, exact, hosts: hosts.map((p) => p.name), post: gameText(g, stats, exact.filter((p) => p.host).map((p) => p.name)) } });
}

// ---- the brackets -------------------------------------------------------------------------------------------------------------------
const norm = (s) => String(s || "").toLowerCase().replace(/ё/g, "е").trim();
async function brackets(db, params, now) {
  const side = ["fans", "hosts"].includes(params.get("side")) ? params.get("side") : "all", q = norm(params.get("q")).slice(0, 60);
  const locked = isLocked(await resultsOf(db), now);
  const rows = (await all(db.prepare(`SELECT b.telegram_user_id,b.bracket_json,b.score,${NAMES} FROM tournament_brackets b WHERE b.tournament=? ORDER BY host IS NULL,b.score DESC,b.updated_at,b.telegram_user_id;`).bind(T.id)))
    .map((r) => ({ ...person(r), score: Number(r.score) || 0, bracket: JSON.parse(r.bracket_json) }));
  const part = rows.filter((r) => side === "all" || r.host === (side === "hosts")), stats = bracketStats(part.map((r) => r.bracket), T.teams);
  const found = part.filter((r) => !q || norm(r.name).includes(q));
  return {
    ok: true, side, locked, counts: { all: rows.length, fans: rows.filter((r) => !r.host).length, hosts: rows.filter((r) => r.host).length }, stats, found: found.length,
    // before the first game the choice of a single fan is a secret, here too; the sums are not
    rows: found.slice(0, BRACKETS_SHOWN).map((r) => ({ name: r.name, host: r.host, score: r.score, bracket: r.host || locked ? r.bracket : null })),
    teams: Object.fromEntries(Object.entries(T.teams).map(([k, t]) => [k, t.name])),
    post: bracketsText(T.short, stats, { fans: "болельщики", hosts: "комментаторы HOH" }[side]),
  };
}

// ---- the bot -------------------------------------------------------------------------------------------------------------------------
export const SMM_COMMANDS = ["smm", "smm_add", "smm_del"];
export const SMM_HELP = "/smm — кто видит админку для СММ; /smm_add @ник — дать доступ; /smm_del @ник или номер из списка — забрать";
const NICK = /^[A-Za-z][A-Za-z0-9_]{2,31}$/;

// invited by @nick before opening the bot: gets the role after writing /admin
export async function claimSmm(db, from) {
  const id = Number(from?.id), nick = String(from?.username || "").trim().toLowerCase();
  if (!db || !Number.isSafeInteger(id) || id <= 0) return false;
  if (await db.prepare("SELECT 1 ok FROM app_smm WHERE telegram_user_id=? LIMIT 1;").bind(id).first()) return true;
  const invite = nick ? await db.prepare("SELECT invited_by FROM app_smm_invites WHERE username=? LIMIT 1;").bind(nick).first() : null;
  if (!invite) return false;
  // the list of the SMM and /smm_del need the nick: this person may have never opened the app
  await upsertTelegramUser(db, { id, username: from.username, first_name: from.first_name || null, last_name: from.last_name || null, language_code: from.language_code || null });
  await db.batch([
    db.prepare("INSERT INTO app_smm(telegram_user_id,added_by) VALUES(?,?) ON CONFLICT(telegram_user_id) DO NOTHING;").bind(id, invite.invited_by || null),
    db.prepare("DELETE FROM app_smm_invites WHERE username=?;").bind(nick),
  ]);
  return true;
}

export async function handleSmmCommand(env, cmd, adminId, reply) {
  const db = env.DB;
  if (cmd.name === "smm") {
    const [rows, waiting] = await Promise.all([
      all(db.prepare("SELECT a.telegram_user_id id,u.username,u.first_name FROM app_smm a LEFT JOIN telegram_users u ON u.telegram_user_id=a.telegram_user_id ORDER BY a.created_at;")),
      all(db.prepare("SELECT username FROM app_smm_invites ORDER BY created_at;")),
    ]);
    await reply(`СММ:\n${rows.map((r) => `• ${r.username ? `@${r.username}` : r.first_name || "без ника"}, номер ${r.id}`).join("\n") || "пока никого"}${waiting.length ? `\nЖдём, когда напишут боту /admin: ${waiting.map((r) => `@${r.username}`).join(", ")}` : ""}\n\n${SMM_HELP}`);
    return;
  }
  const nick = cmd.arg.replace(/^@/, "").trim();
  // a nick may change or go away, the number stays
  if (cmd.name === "smm_del" && /^\d{3,16}$/.test(nick)) {
    const r = await db.prepare("DELETE FROM app_smm WHERE telegram_user_id=?;").bind(Number(nick)).run();
    await reply(Number(r?.meta?.changes) > 0 ? `Номер ${nick} больше не видит админку для СММ.` : `Номера ${nick} нет среди СММ.`);
    return;
  }
  if (!NICK.test(nick)) { await reply(`Напишите так: /${cmd.name} @ник`); return; }
  const user = await db.prepare("SELECT telegram_user_id id FROM telegram_users WHERE lower(username)=lower(?) ORDER BY updated_at DESC LIMIT 1;").bind(nick).first();
  if (cmd.name === "smm_del") {
    const r = await db.batch([
      db.prepare("DELETE FROM app_smm WHERE telegram_user_id=?;").bind(user?.id ?? 0),
      db.prepare("DELETE FROM app_smm_invites WHERE username=?;").bind(nick.toLowerCase()),
    ]);
    await reply(r.some((x) => Number(x?.meta?.changes) > 0) ? `@${nick} больше не видит админку для СММ.` : `@${nick} нет среди СММ. Если ник сменился, возьмите номер из /smm.`);
    return;
  }
  if (user && (await roleOf(db, user.id)) === "admin") { await reply(`@${nick} уже полный админ, админка для СММ ему открыта.`); return; }
  // the smaller role replaces an unused invitation of a full admin
  const dropped = Number((await db.prepare("DELETE FROM app_admin_invites WHERE username=?;").bind(nick.toLowerCase()).run())?.meta?.changes) > 0;
  const note = dropped ? "\nСтарое приглашение в полные админы снято." : "";
  if (user) {
    await db.prepare("INSERT INTO app_smm(telegram_user_id,added_by) VALUES(?,?) ON CONFLICT(telegram_user_id) DO NOTHING;").bind(user.id, adminId).run();
    await reply(`@${nick} теперь СММ ✅ Раздел «Админка» появится в профиле приложения.${note}`);
    return;
  }
  await db.prepare("INSERT INTO app_smm_invites(username,invited_by) VALUES(?,?) ON CONFLICT(username) DO UPDATE SET invited_by=excluded.invited_by;").bind(nick.toLowerCase(), adminId).run();
  await reply(`@${nick} ещё не открывал бота. Доступ появится, когда он напишет этому боту /admin ✅${note}`);
}

// ---- the routes ----------------------------------------------------------------------------------------------------------------------
const ROUTES = { "/me": "GET", "/week": "GET POST", "/week/check": "POST", "/week/close": "POST", "/week/result": "POST", "/games": "GET", "/game": "GET", "/brackets": "GET" };
export async function handleTelegramCenterV51(request, env, path, { now = () => Date.now() } = {}) {
  if (path === SCRIPT_PATH) {
    if (request.method !== "GET") return new Response("method_not_allowed", { status: 405 });
    const body = `(function(){const __name=(target,value)=>target;(${adminApp.toString()})();})();`;
    return new Response(body, { headers: { "Content-Type": "application/javascript; charset=utf-8", "Cache-Control": "no-store, no-cache, must-revalidate", "X-Content-Type-Options": "nosniff" } });
  }
  if (path !== API && !path.startsWith(`${API}/`)) return null;
  const route = path.slice(API.length), methods = Object.hasOwn(ROUTES, route) ? ROUTES[route].split(" ") : null;
  if (!methods) return json({ ok: false, error: "not_found" }, 404);
  if (!methods.includes(request.method)) return json({ ok: false, error: "method_not_allowed" }, 405);
  if (!env?.DB) return json({ ok: false, error: "missing_d1_binding" }, 503);
  try {
    const db = env.DB, auth = await telegramAuth(request, env, true);
    if (!auth.ok) return route === "/me" ? json({ ok: true, signed_in: false, role: null }) : json({ ok: false, error: auth.error }, 401);
    const role = await roleOf(db, auth.user.id);
    if (route === "/me") return json({ ok: true, signed_in: true, role });
    if (!role) return json({ ok: false, error: "staff_only" }, 403);
    const params = new URL(request.url).searchParams;
    if (request.method === "POST") return await weekAct(request, db, route.slice("/week".length), auth.user.id);
    if (route === "/week") return json(await week(db));
    if (route === "/games") return json(await games(db, params, now()));
    if (route === "/game") return await game(db, params, now());
    return json(await brackets(db, params, now()));
  } catch (error) {
    console.error("v51 admin failed", path, error);
    return json({ ok: false, error: "admin_failed" }, 503);
  }
}
