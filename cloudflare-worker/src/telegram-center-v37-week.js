// Live Center v37: «Вопрос недели» (the owner, 2026-10-19: «Ваня, наш СММщик, спрашивает… куда обменяют Ларкина… напишите по одной
// команде… сделаем графику с прогнозов… было бы прикольно, если бы комментаторы подсвечивались бы отдельно… с иконкой комментатора»).
//   - an admin asks in the bot: /week Куда обменяют Ларкина? | команда | Останется   (or own variants: /week Вопрос? | Да; Нет)
//   - the fans answer in the app with one tap: a team of the NHL or one of the variants (no free text: nothing to moderate)
//   - the commentators of HOH (app_hosts) are marked 🎙 and shown first; an admin types in an answer a commentator gave in the chat:
//     /week_answer Протасов = Сан-Хосе
//   - the split is shown after one's own answer (and to everybody once the question is closed); an admin gets the picture for the
//     social networks drawn by the app
//   - /week_result Миннесота: the right answers get +30 XP (for the level) and count for the achievement «Инсайдер»
//   GET  /api/telegram-center-v37/week                    the question of the week
//   POST /api/telegram-center-v37/week                    {question_id, answer}
//   GET  /api/telegram-center-v37/logo/<TRI>.svg          the logo of a team from our address (the picture may draw it)
//   GET  /api/telegram-center-v37/comments?q=<id>          the comments under the question (v47, 2026-12-22)
//   POST /api/telegram-center-v37/comments                 {question_id, body}
// v47 (the owner, 2026-12-22): under every answer the circles of who chose it (no names), the comments of the fans, the card on
// «Трибуна» at the very top.
import { weekApp } from "./telegram-center-v37-week-ui.js";
import { telegramAuth, upsertTelegramUser } from "./telegram-center-v29-predictions.js";
import { fanLabel } from "./telegram-center-v29-predictions-data.js";
import { SHORT_RU } from "./telegram-center-v7.js";
import { circlesOf, votersRows } from "./telegram-center-v47-voters.js";
import { photoUrlsOf } from "./telegram-center-tg-photos.js";
import { hostPublicIds } from "./telegram-center-host-ids.js";

export const SCRIPT_PATH = "/telegram-app/v37-week.js";
const API = "/api/telegram-center-v37";
const LOGO = /^\/api\/telegram-center-v37\/logo\/([A-Z]{3})\.svg$/;
export const WEEK_XP = 30;
export const SHOW_DAYS = 21;
const TEXT_MIN = 5;
const TEXT_MAX = 200;
const LABEL_MAX = 40;
const EXTRA_MAX = 4;
const OPTIONS_MAX = 8;
const TEAMS = Object.keys(SHORT_RU).sort((a, b) => SHORT_RU[a].localeCompare(SHORT_RU[b], "ru"));
export const teamLogo = (tri) => `https://assets.nhle.com/logos/nhl/svg/${tri}_light.svg`;
const norm = (s) => String(s || "").toLowerCase().replace(/ё/g, "е").replace(/[^a-zа-я0-9]+/g, "");

// the variants of a question: {key, label, logo?}
export function optionsOf(q) {
  let extra = [];
  try { extra = JSON.parse(q?.options_json || "[]"); } catch { extra = []; }
  extra = (Array.isArray(extra) ? extra : []).map((x) => String(x || "").trim()).filter(Boolean);
  if (q?.kind === "team") return [...TEAMS.map((tri) => ({ key: tri, label: SHORT_RU[tri], logo: teamLogo(tri) })), ...extra.map((label, i) => ({ key: `x${i + 1}`, label }))];
  return extra.map((label, i) => ({ key: `o${i + 1}`, label }));
}

// «Сан-Хосе», «SJS», «сан хосе», «Да» → the key of the variant (null: no such variant)
export function matchAnswer(q, text) {
  const t = norm(text);
  if (!t) return null;
  const opts = optionsOf(q);
  const exact = opts.find((o) => norm(o.label) === t || norm(o.key) === t);
  if (exact) return exact.key;
  const part = opts.filter((o) => norm(o.label).startsWith(t) || (t.length >= 4 && t.includes(norm(o.label))));
  return part.length === 1 ? part[0].key : null;
}

// a question from the bot or the app («Админка», v51): the clean one, or { error }
export function checkWeek(raw) {
  const line = (v) => String(v ?? "").replace(/\s+/g, " ").trim();
  const text = line(raw?.text), kind = raw?.kind === "team" ? "team" : "options";
  const options = (Array.isArray(raw?.options) ? raw.options : []).map(line).filter(Boolean);
  if (text.length < TEXT_MIN || text.length > TEXT_MAX) return { error: "invalid_text" };
  if (options.some((x) => x.length > LABEL_MAX)) return { error: "option_too_long" };
  if (kind === "team" ? options.length > EXTRA_MAX : options.length < 2 || options.length > OPTIONS_MAX) return { error: "invalid_options" };
  if (new Set(options.map((x) => norm(x) || x)).size !== options.length) return { error: "same_options" };
  return { text, kind, options };
}

// /week Текст? | команда | Останется; Другое   or   /week Текст? | Да; Нет; Не знаю
export function parseWeek(arg) {
  const parts = String(arg || "").split("|").map((x) => x.trim());
  if (parts.length < 2) return null;
  const team = /^команд/i.test(parts[1]);
  const w = checkWeek({ text: parts[0], kind: team ? "team" : "options", options: parts.slice(team ? 2 : 1).join(";").split(";") });
  return w.error ? null : w;
}

// commentators: [{pid, name, answer, verified}], pid = the random number of host_settings.
// what the app shows: the split only after one's own answer or once the question is not open any more
export function weekPayload(q, counts, commentators, my, admin) {
  if (!q) return { ok: true, question: null, admin: Boolean(admin) };
  const opts = optionsOf(q);
  const byKey = new Map(opts.map((o) => [o.key, o]));
  const total = counts.reduce((s, c) => s + (Number(c.n) || 0), 0);
  const open = q.status === "open";
  const visible = Boolean(my) || !open;
  const people = commentators.filter((c) => byKey.has(c.answer)).map((c) => ({ id: c.pid || null, name: c.name, verified: Number(c.verified) === 1, answer: c.answer, label: byKey.get(c.answer).label }));
  const results = visible ? counts.filter((c) => byKey.has(c.answer)).map((c) => {
    const o = byKey.get(c.answer);
    return { key: o.key, label: o.label, logo: o.logo || null, count: Number(c.n) || 0, pct: total ? Math.round((100 * (Number(c.n) || 0)) / total) : 0, commentators: people.filter((p) => p.answer === o.key).map((p) => ({ id: p.id, name: p.name })) };
  }).sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, "ru")) : null;
  return {
    ok: true,
    admin: Boolean(admin),
    question: {
      id: Number(q.question_id), text: q.text, kind: q.kind, status: q.status, created_at: q.created_at, total,
      answer: q.status === "settled" ? q.answer : null,
      answer_label: q.status === "settled" && byKey.has(q.answer) ? byKey.get(q.answer).label : null,
      options: opts,
      // before one's own answer only how many commentators answered: «их выбор — после вашего ответа»
      commentators_total: people.length,
      commentators: visible ? people : null,
      results,
      my: my || null,
      right: q.status === "settled" && my ? my === q.answer : null,
      xp: q.status === "settled" && my && my === q.answer ? WEEK_XP : null,
    },
  };
}

// who gets the picture for the social networks: the admins and the SMM (v51)
async function adminOf(db, id) {
  for (const table of ["app_admins", "app_smm"]) {
    const row = await db.prepare(`SELECT 1 ok FROM ${table} WHERE telegram_user_id=? LIMIT 1;`).bind(id).first().catch(() => null);
    if (row?.ok) return true;
  }
  return false;
}

// the open question, else the last one of the last three weeks; a hidden last question hides the card (an older one does not come back)
export async function currentQuestion(db) {
  const q = await db.prepare(`
    SELECT * FROM week_questions WHERE created_at>=datetime('now','-${SHOW_DAYS} days')
    ORDER BY CASE status WHEN 'open' THEN 0 ELSE 1 END,created_at DESC,question_id DESC LIMIT 1;
  `).first();
  return q && q.status !== "hidden" ? q : null;
}

async function answersOf(db, q) {
  const [counts, people] = await Promise.all([
    db.prepare(`SELECT answer,COUNT(*) n FROM week_answers WHERE question_id=? GROUP BY answer;`).bind(q.question_id).all(),
    db.prepare(`SELECT a.telegram_user_id id,h.display_name name,a.answer,EXISTS(SELECT 1 FROM host_profiles v WHERE v.telegram_user_id=h.telegram_user_id AND v.status='approved') verified FROM week_answers a JOIN app_hosts h ON h.telegram_user_id=a.telegram_user_id
      WHERE a.question_id=? AND h.active=1 ORDER BY h.display_name;`).bind(q.question_id).all().catch(() => ({ results: [] })),
  ]);
  const found = people.results || [];
  const pids = found.length ? await hostPublicIds(db).catch(() => new Map()) : new Map();
  return { counts: counts.results || [], people: found.map(({ id, ...p }) => ({ ...p, pid: pids.get(Number(id)) || null })) };
}

// v47: the circles of who chose each answer, where the split is shown
async function withCircles(env, payload, me) {
  const q = payload && payload.question;
  if (!q || !Array.isArray(q.results) || !q.results.length) return payload;
  const rows = await votersRows(env.DB, "SELECT question_id g,answer side,telegram_user_id id FROM week_answers WHERE question_id=? ORDER BY updated_at DESC", [q.id]);
  const map = await circlesOf(env, rows, me).catch((error) => { console.error("v47 week circles failed", error); return new Map(); });
  const sides = map.get(String(q.id)) || {};
  for (const r of q.results) r.voters = sides[r.key] || null;
  return payload;
}

// ---- the comments ------------------------------------------------------------------------------------------------------------
export const COMMENT_MAX = 300;
const COMMENT_MIN = 2;
const COMMENT_GAP_S = 15;
const COMMENTS_SHOWN = 40;
export function cleanComment(raw) {
  const t = String(raw ?? "").replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, "").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
  return t.length >= COMMENT_MIN && t.length <= COMMENT_MAX ? t : null;
}
async function commentsOf(env, questionId, admin) {
  const r = await env.DB.prepare(`
    SELECT c.comment_id id,c.telegram_user_id uid,c.body,c.created_at,a.display_username nick,COALESCE(f.public_board,1) pub,h.display_name host
    FROM week_comments c LEFT JOIN app_user_profiles a ON a.telegram_user_id=c.telegram_user_id
    LEFT JOIN fan_profiles f ON f.telegram_user_id=c.telegram_user_id
    LEFT JOIN app_hosts h ON h.telegram_user_id=c.telegram_user_id AND h.active=1
    WHERE c.question_id=? AND c.status='shown' ORDER BY c.created_at DESC,c.comment_id DESC LIMIT ${COMMENTS_SHOWN};
  `).bind(questionId).all();
  const rows = (r.results || []).reverse();
  const shown = rows.filter((x) => Number(x.pub) !== 0 || x.host);
  const photos = await photoUrlsOf(env, [...new Set(shown.map((x) => Number(x.uid)))]).catch(() => new Map());
  return rows.map((x) => {
    const hidden = Number(x.pub) === 0 && !x.host;
    return {
      id: admin ? Number(x.id) : undefined,
      author: x.host ? String(x.host) : hidden ? "Болельщик скрыл имя" : fanLabel(Number(x.uid), x.nick),
      host: Boolean(x.host),
      photo_url: hidden ? null : photos.get(Number(x.uid)) || null,
      body: x.body,
      created_at: x.created_at,
    };
  });
}
async function commentsGet(request, env, url) {
  const id = Number(url.searchParams.get("q"));
  if (!Number.isSafeInteger(id) || id <= 0) return json({ ok: false, error: "invalid_question" }, 400);
  const auth = await telegramAuth(request, env, false);
  const admin = auth.ok ? await adminOf(env.DB, auth.user.id) : false;
  return json({ ok: true, comments: await commentsOf(env, id, admin) });
}
async function commentsPost(request, env) {
  const db = env.DB;
  const auth = await telegramAuth(request, env, true);
  if (!auth.ok) return json({ ok: false, error: auth.error, need_login: true }, 401);
  let body;
  try { body = await request.json(); } catch { return json({ ok: false, error: "invalid_json" }, 400); }
  const id = Number(body?.question_id);
  const text = cleanComment(body?.body);
  if (!text) return json({ ok: false, error: "invalid_comment" }, 400);
  const q = Number.isSafeInteger(id) && id > 0 ? await db.prepare(`SELECT question_id,status FROM week_questions WHERE question_id=? LIMIT 1;`).bind(id).first() : null;
  if (!q || q.status === "hidden") return json({ ok: false, error: "question_not_found" }, 404);
  const recent = await db.prepare(`SELECT 1 x FROM week_comments WHERE telegram_user_id=? AND created_at>datetime('now','-${COMMENT_GAP_S} seconds') LIMIT 1;`).bind(auth.user.id).first();
  if (recent) return json({ ok: false, error: "too_fast" }, 429);
  await upsertTelegramUser(db, auth.user);
  await db.prepare(`INSERT INTO week_comments(question_id,telegram_user_id,body) VALUES(?,?,?);`).bind(id, auth.user.id, text).run();
  return json({ ok: true, comments: await commentsOf(env, id, await adminOf(db, auth.user.id)) });
}

async function weekGet(request, env) {
  const db = env.DB;
  const auth = await telegramAuth(request, env, false);
  const q = await currentQuestion(db);
  if (!q) return json({ ok: true, question: null, admin: auth.ok ? await adminOf(db, auth.user.id) : false });
  const [{ counts, people }, mine, admin] = await Promise.all([
    answersOf(db, q),
    auth.ok ? db.prepare(`SELECT answer FROM week_answers WHERE question_id=? AND telegram_user_id=? LIMIT 1;`).bind(q.question_id, auth.user.id).first() : null,
    auth.ok ? adminOf(db, auth.user.id) : false,
  ]);
  return json(await withCircles(env, weekPayload(q, counts, people, mine?.answer || null, admin), auth.ok ? auth.user.id : null));
}

async function weekPost(request, env) {
  const db = env.DB;
  const auth = await telegramAuth(request, env, true);
  if (!auth.ok) return json({ ok: false, error: auth.error }, 401);
  let body;
  try { body = await request.json(); } catch { return json({ ok: false, error: "invalid_json" }, 400); }
  const id = Number(body?.question_id);
  const answer = String(body?.answer || "");
  const q = Number.isSafeInteger(id) && id > 0 ? await db.prepare(`SELECT * FROM week_questions WHERE question_id=? LIMIT 1;`).bind(id).first() : null;
  if (!q || q.status === "hidden") return json({ ok: false, error: "question_not_found" }, 404);
  if (q.status !== "open") return json({ ok: false, error: "question_closed" }, 409);
  if (!optionsOf(q).some((o) => o.key === answer)) return json({ ok: false, error: "invalid_answer" }, 400);
  await upsertTelegramUser(db, auth.user);
  await db.prepare(`INSERT INTO week_answers(question_id,telegram_user_id,answer) VALUES(?,?,?)
    ON CONFLICT(question_id,telegram_user_id) DO UPDATE SET answer=excluded.answer,entered_by=NULL,updated_at=CURRENT_TIMESTAMP;`).bind(q.question_id, auth.user.id, answer).run();
  const [{ counts, people }, admin] = await Promise.all([answersOf(db, q), adminOf(db, auth.user.id)]);
  return json(await withCircles(env, weekPayload(q, counts, people, answer, admin), auth.user.id));
}

// the logo of a team from our own address: a picture drawn by the app may use only pictures of its own site
async function logo(tri) {
  if (!SHORT_RU[tri]) return new Response("not_found", { status: 404 });
  const r = await fetch(teamLogo(tri), { cf: { cacheTtl: 86400, cacheEverything: true } }).catch(() => null);
  if (!r || !r.ok) return new Response("logo_unavailable", { status: 502 });
  return new Response(await r.arrayBuffer(), { headers: { "Content-Type": "image/svg+xml", "Cache-Control": "public, max-age=86400", "X-Content-Type-Options": "nosniff" } });
}

// ---- the bot (admins only) ----------------------------------------------------------------------------------------------------
export const WEEK_COMMANDS = ["week", "week_close", "week_answer", "week_result", "week_hide", "week_stats", "week_del"];
export const WEEK_HELP = [
  "«Вопрос недели» в приложении:",
  "/week Куда обменяют Ларкина? | команда | Останется — ответ: любая команда НХЛ (+ свои варианты через ;)",
  "/week Вопрос? | Да; Нет; Не знаю — свои варианты (2–8)",
  "/week_answer Протасов = Сан-Хосе — ответ комментатора из чата · /week_stats — как отвечают",
  "/week_close — закрыть ответы · /week_result Миннесота — правильный ответ (+30 XP угадавшим) · /week_hide — убрать",
  "/week_del 12 — скрыть комментарий №12 (номера видны админам под комментариями в приложении)",
].join("\n");

// one question is open at a time: the new one closes the old one
export async function createQuestion(db, w, by) {
  // the same question sent again (the answer of the server was lost on the way) stays the one that is open, with its answers
  const same = await db.prepare(`SELECT question_id id FROM week_questions WHERE status='open' AND text=? AND kind=? AND options_json=? LIMIT 1;`).bind(w.text, w.kind, JSON.stringify(w.options)).first();
  if (same) return Number(same.id);
  await db.batch([
    db.prepare(`UPDATE week_questions SET status='closed',closed_at=CURRENT_TIMESTAMP WHERE status='open';`),
    db.prepare(`INSERT INTO week_questions(text,kind,options_json,created_by) VALUES(?,?,?,?);`).bind(w.text, w.kind, JSON.stringify(w.options), by),
  ]);
  return Number((await db.prepare(`SELECT question_id id FROM week_questions WHERE status='open' ORDER BY question_id DESC LIMIT 1;`).first())?.id) || null;
}
// false: it was closed or settled already
export async function closeQuestion(db, id) {
  const r = await db.prepare(`UPDATE week_questions SET status='closed',closed_at=CURRENT_TIMESTAMP WHERE question_id=? AND status='open';`).bind(id).run();
  return Number(r?.meta?.changes) > 0;
}
export async function settleQuestion(db, id, key) {
  const r = await db.batch([
    db.prepare(`UPDATE week_questions SET status='settled',answer=?,settled_at=CURRENT_TIMESTAMP,closed_at=COALESCE(closed_at,CURRENT_TIMESTAMP) WHERE question_id=? AND status IN ('open','closed');`).bind(key, id),
    db.prepare(`UPDATE week_answers SET xp=CASE WHEN answer=(SELECT q.answer FROM week_questions q WHERE q.question_id=week_answers.question_id) THEN ${WEEK_XP} ELSE 0 END WHERE question_id=?;`).bind(id),
  ]);
  return Number(r?.[0]?.meta?.changes) > 0;
}

async function latest(db, statuses) {
  const q = statuses.map(() => "?").join(",");
  return db.prepare(`SELECT * FROM week_questions WHERE status IN (${q}) ORDER BY created_at DESC,question_id DESC LIMIT 1;`).bind(...statuses).first();
}

export async function handleWeekCommand(env, cmd, adminId, reply) {
  const db = env.DB;
  if (cmd.name === "week") {
    const w = parseWeek(cmd.arg);
    if (!w) { await reply(`Напишите так:\n${WEEK_HELP}`); return true; }
    const id = await createQuestion(db, w, adminId);
    const what = w.kind === "team" ? `любая команда НХЛ${w.options.length ? ` или: ${w.options.join(", ")}` : ""}` : w.options.join(" / ");
    await reply(`Вопрос недели #${id} в приложении ✅\n«${w.text}»\nОтвет: ${what}\n\nКомментаторы отвечают в приложении сами, или впишите их ответ: /week_answer Протасов = Сан-Хосе`);
    return true;
  }
  if (cmd.name === "week_close") {
    const q = await latest(db, ["open"]);
    if (!q) { await reply("Открытого вопроса нет."); return true; }
    await closeQuestion(db, q.question_id);
    await reply(`Ответы на «${q.text}» закрыты. Когда станет известен ответ: /week_result …`);
    return true;
  }
  if (cmd.name === "week_hide") {
    const q = await latest(db, ["open", "closed", "settled"]);
    if (!q) { await reply("Вопросов нет."); return true; }
    await db.prepare(`UPDATE week_questions SET status='hidden' WHERE question_id=?;`).bind(q.question_id).run();
    await reply(`«${q.text}» убран из приложения.`);
    return true;
  }
  if (cmd.name === "week_answer") {
    const m = /^(.{2,60}?)\s*=\s*(.{1,60})$/.exec(cmd.arg);
    if (!m) { await reply("Напишите так: /week_answer Протасов = Сан-Хосе"); return true; }
    const q = await latest(db, ["open", "closed"]);
    if (!q) { await reply("Нет вопроса, на который можно ответить."); return true; }
    const hosts = (await db.prepare(`SELECT telegram_user_id id,display_name name FROM app_hosts WHERE active=1;`).all()).results || [];
    const who = norm(m[1]);
    const found = hosts.filter((h) => norm(h.name) === who || norm(h.name).includes(who));
    if (found.length !== 1) { await reply(found.length ? `Под «${m[1]}» подходят: ${found.map((h) => h.name).join(", ")}. Напишите точнее.` : `Комментатора «${m[1]}» нет в списке. /hosts — список.`); return true; }
    const key = matchAnswer(q, m[2]);
    if (!key) { await reply(`Не понял ответ «${m[2]}». ${q.kind === "team" ? "Напишите город или трёхбуквенный код команды (MIN)." : `Варианты: ${optionsOf(q).map((o) => o.label).join(", ")}`}`); return true; }
    await db.prepare(`INSERT INTO week_answers(question_id,telegram_user_id,answer,entered_by) VALUES(?,?,?,?)
      ON CONFLICT(question_id,telegram_user_id) DO UPDATE SET answer=excluded.answer,entered_by=excluded.entered_by,updated_at=CURRENT_TIMESTAMP;`).bind(q.question_id, found[0].id, key, adminId).run();
    await reply(`🎙 ${found[0].name} — ${optionsOf(q).find((o) => o.key === key).label} ✅`);
    return true;
  }
  if (cmd.name === "week_result") {
    const q = await latest(db, ["open", "closed"]);
    if (!q) { await reply("Нет вопроса без ответа."); return true; }
    const key = matchAnswer(q, cmd.arg);
    if (!key) { await reply(`Не понял ответ «${cmd.arg}». Напишите так: /week_result Миннесота`); return true; }
    await settleQuestion(db, q.question_id, key);
    const r = await db.prepare(`SELECT COUNT(*) n,SUM(CASE WHEN answer=? THEN 1 ELSE 0 END) hits FROM week_answers WHERE question_id=?;`).bind(key, q.question_id).first();
    await reply(`Ответ: ${optionsOf(q).find((o) => o.key === key).label} ✅ Угадали ${Number(r?.hits) || 0} из ${Number(r?.n) || 0}, им +${WEEK_XP} XP.`);
    return true;
  }
  if (cmd.name === "week_del") {
    const n = Number(String(cmd.arg || "").replace(/^[#№]/, "").trim());
    if (!Number.isSafeInteger(n) || n <= 0) { await reply("Напишите так: /week_del 12 (номер виден админам под комментарием)"); return true; }
    const r = await db.prepare(`UPDATE week_comments SET status='hidden' WHERE comment_id=? AND status='shown' RETURNING body;`).bind(n).first();
    await reply(r ? `Комментарий №${n} скрыт: «${String(r.body).slice(0, 80)}»` : `Комментария №${n} нет или он уже скрыт.`);
    return true;
  }
  if (cmd.name === "week_stats") {
    const q = await latest(db, ["open", "closed", "settled"]);
    if (!q) { await reply("Вопросов нет."); return true; }
    const { counts, people } = await answersOf(db, q);
    const p = weekPayload({ ...q, status: "closed" }, counts, people, null, true).question;
    const lines = p.results.slice(0, 8).map((x) => `${x.label} — ${x.count} (${x.pct}%)${x.commentators.length ? ` · 🎙 ${x.commentators.map((c) => c.name).join(", ")}` : ""}`);
    await reply(`«${q.text}» (${q.status === "open" ? "идут ответы" : q.status === "closed" ? "ответы закрыты" : "есть ответ"})\nОтветов: ${p.total}\n${lines.join("\n") || "пока никто не ответил"}`);
    return true;
  }
  return false;
}

function json(payload, status = 200) {
  return new Response(JSON.stringify(payload), { status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });
}

export async function handleTelegramCenterV37(request, env, path) {
  if (path === SCRIPT_PATH) {
    if (request.method !== "GET") return new Response("method_not_allowed", { status: 405 });
    const body = `(function(){const __name=(target,value)=>target;(${weekApp.toString()})();})();`;
    return new Response(body, { headers: { "Content-Type": "application/javascript; charset=utf-8", "Cache-Control": "no-store, no-cache, must-revalidate", "X-Content-Type-Options": "nosniff" } });
  }
  if (path !== API && !path.startsWith(`${API}/`)) return null;
  const l = LOGO.exec(path);
  if (l && request.method === "GET") return logo(l[1]);
  if (!env?.DB) return json({ ok: false, error: "missing_d1_binding" }, 503);
  try {
    if (path === `${API}/week` && request.method === "GET") return await weekGet(request, env);
    if (path === `${API}/week` && request.method === "POST") return await weekPost(request, env);
    if (path === `${API}/comments` && request.method === "GET") return await commentsGet(request, env, new URL(request.url));
    if (path === `${API}/comments` && request.method === "POST") return await commentsPost(request, env);
  } catch (error) {
    console.error("v37 week failed", path, error);
    return json({ ok: false, error: "week_failed" }, 503);
  }
  return json({ ok: false, error: path === `${API}/week` ? "method_not_allowed" : "not_found" }, path === `${API}/week` ? 405 : 404);
}
