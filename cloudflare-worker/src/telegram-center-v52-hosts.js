// Live Center v52: the commentators on «Трибуна» — the row of faces, the list, the profile, a personal question and «Мои вопросы».
//   GET  /api/telegram-center-v52/hosts                  the commentators with a form and the newest published answers
//   GET  /api/telegram-center-v52/hosts/<pid>            the profile
//   GET  /api/telegram-center-v52/hosts/<pid>/photo      his photo
//   POST /api/telegram-center-v52/hosts/<pid>/ask        {text}
//   GET  /api/telegram-center-v52/answers                all the published answers
//   GET  /api/telegram-center-v52/questions              my questions with their answers
//   POST /api/telegram-center-v52/questions/<id>/consent {show: "name" | "anon" | "no"}
//   POST /api/telegram-center-v52/me/<id>                {show: true | false} — his consent to one answer
//   POST /api/telegram-center-v52/me                     {accepts} — a commentator opens or closes his questions
// <pid> is a random number (host_settings): the numbers of the Telegram accounts and the phones are never in these answers.
import { hostTalksApp } from "./telegram-center-v52-hosts-ui.js";
import { telegramAuth, upsertTelegramUser } from "./telegram-center-v29-predictions.js";
import { nhlDateOf, seasonOf } from "./telegram-center-v29-predictions-data.js";
import { statsOf } from "./telegram-center-v35-hosts.js";
import { TOURNAMENT, bracketRules } from "./telegram-center-v44-bracket-data.js";
import { hostPhoto, hostPhotoUrls, hostPublicIds } from "./telegram-center-host-ids.js";
import { PUBLIC_TALK, QUESTION_MAX, QUESTION_MIN, VISIBLE, ask, cleanQuestion, setConsent } from "./telegram-center-v52-talks.js";
import { spareMode } from "./server-copy-mode.js";

export const SCRIPT_PATH = "/telegram-app/v52-hosts.js";
export const BUILD = "52.0";
const API = "/api/telegram-center-v52";
const RULES = bracketRules();
const percent = (s) => (s && s.settled > 0 ? Math.round((100 * s.correct) / s.settled) : null);

function json(payload, status = 200) {
  return new Response(JSON.stringify(payload), { status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });
}

const seasonNow = (now) => seasonOf(nhlDateOf(new Date(now).toISOString()));
const HOSTS = `SELECT s.telegram_user_id,s.public_id,s.accepts,s.reachable,h.display_name name,p.about,f.city,COALESCE(m.name_ru,m.name_en) team
  FROM host_settings s JOIN app_hosts h ON h.telegram_user_id=s.telegram_user_id JOIN host_profiles p ON p.telegram_user_id=s.telegram_user_id
  LEFT JOIN app_user_profiles f ON f.telegram_user_id=s.telegram_user_id LEFT JOIN teams m ON m.tri_code=f.favorite_team_tri WHERE ${VISIBLE}`;
const hostBy = (db, pid) => db.prepare(`${HOSTS} AND s.public_id=? LIMIT 1;`).bind(pid).first();

// the published pairs: the only query that gives a question to other people
async function published(db, limit, hostId = null) {
  const r = await db.prepare(`SELECT t.host_id,t.question,t.answer,t.author_consent,t.author_name FROM host_talks t JOIN host_settings s ON s.telegram_user_id=t.host_id
    WHERE ${PUBLIC_TALK} AND ${VISIBLE}${hostId ? " AND t.host_id=?" : ""} ORDER BY t.published_at DESC,t.talk_id DESC LIMIT ${limit};`).bind(...(hostId ? [hostId] : [])).all();
  return r.results || [];
}
const pair = (t, host) => ({ question: t.question, answer: t.answer, author: t.author_consent === "name" ? t.author_name : null, ...(host ? { host } : {}) });

async function everybody(db, now) {
  const ids = await hostPublicIds(db);
  const rows = (await db.prepare(`${HOSTS};`).all()).results || [];
  const [photos, stats] = await Promise.all([hostPhotoUrls(db, ids), statsOf(db, rows.map((r) => Number(r.telegram_user_id)), seasonNow(now))]);
  const list = rows.map((r) => {
    const id = Number(r.telegram_user_id);
    return { key: id, id: r.public_id, name: r.name, city: r.city || null, team: r.team || null, photo: photos.get(id) || null, accuracy: percent(stats.get(id)) };
  });
  // a face first, then the most accurate
  return list.sort((a, b) => Boolean(b.photo) - Boolean(a.photo) || (b.accuracy ?? -1) - (a.accuracy ?? -1) || a.name.localeCompare(b.name, "ru"));
}
const answersOf = (rows, list) => rows.map((t) => { const h = list.find((x) => x.key === Number(t.host_id)); return h ? pair(t, { id: h.id, name: h.name, photo: h.photo }) : null; }).filter(Boolean);

async function overview(db, now) {
  const list = await everybody(db, now);
  return json({ ok: true, hosts: list.map(({ key, ...h }) => h), answers: answersOf(await published(db, 3), list) });
}

async function bracketOf(db, id) {
  const r = await db.prepare("SELECT public_id,bracket_json FROM tournament_brackets WHERE tournament=? AND telegram_user_id=? LIMIT 1;").bind(TOURNAMENT.id, id).first().catch(() => null);
  if (!r) return null;
  try {
    const v = RULES.view(JSON.parse(r.bracket_json), TOURNAMENT.teams), name = (k) => TOURNAMENT.teams[k]?.name || null;
    return v.champion && v.final.every(Boolean) ? { id: r.public_id, champion: name(v.champion), final: v.final.map(name) } : null;
  } catch { return null; }
}

async function profile(request, env, now, pid) {
  const db = env.DB, h = await hostBy(db, pid);
  if (!h) return json({ ok: false, error: "not_found" }, 404);
  const id = Number(h.telegram_user_id), auth = await telegramAuth(request, env, false), me = auth.ok ? auth.user.id : null;
  const [photos, stats, bracket, answers] = await Promise.all([
    hostPhotoUrls(db, new Map([[id, pid]])), statsOf(db, [...new Set(me ? [id, me] : [id])], seasonNow(now)), bracketOf(db, id), published(db, 30, id),
  ]);
  const s = stats.get(id);
  return json({
    ok: true, id: pid, name: h.name, city: h.city || null, team: h.team || null, about: h.about || null, photo: photos.get(id) || null,
    accuracy: percent(s), settled: s ? s.settled : 0, my_accuracy: me && me !== id ? percent(stats.get(me)) : null, bracket,
    answers: answers.map((t) => pair(t)), signed_in: Boolean(me), mine: me === id, ...(me === id ? { own: await ownAnswers(db, id) } : {}),
    accepts: Number(h.accepts) === 1 && (me === id || (Number(h.reachable) === 1 && !spareMode(env))),
  });
}

async function photo(db, pid) {
  const h = await hostBy(db, pid), p = h ? await hostPhoto(db, Number(h.telegram_user_id)) : null;
  if (!p) return new Response("not_found", { status: 404, headers: { "Cache-Control": "no-store" } });
  const raw = atob(String(p.data)), bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) bytes[i] = raw.charCodeAt(i);
  return new Response(bytes, { headers: { "Content-Type": /^image\/(jpeg|png|webp)$/.test(p.mime) ? p.mime : "image/jpeg", "Cache-Control": "private, max-age=86400", "X-Content-Type-Options": "nosniff", "X-Robots-Tag": "noindex, nofollow" } });
}

async function question(request, env, now, pid, auth) {
  const body = await request.json().catch(() => null), text = cleanQuestion(body?.text);
  if (!text) return json({ ok: false, error: "invalid_question" }, 400);
  if (spareMode(env)) return json({ ok: false, error: "closed" }, 409); // the bot reads the base of the main copy only
  const h = await hostBy(env.DB, pid);
  if (!h) return json({ ok: false, error: "not_found" }, 404);
  await upsertTelegramUser(env.DB, auth.user);
  const r = await ask(env, h, auth.user, text, now);
  return json(r, r.ok ? 200 : { too_many: 429, not_sent: 502 }[r.error] || 409);
}

// a skipped or a reported question looks the same to its author: «Без ответа»
async function mine(db, me) {
  const rows = (await db.prepare(`SELECT t.talk_id id,t.question,t.answer,t.status,t.author_consent,t.author_name,t.decision,t.created_at,h.display_name host
    FROM host_talks t LEFT JOIN app_hosts h ON h.telegram_user_id=t.host_id WHERE t.author_id=? ORDER BY t.talk_id DESC LIMIT 50;`).bind(me).all()).results || [];
  return json({
    ok: true, questions: rows.map((t) => ({
      id: Number(t.id), question: t.question, answer: t.status === "answered" ? t.answer : null, host: t.host || "Комментатор HOH", created_at: t.created_at,
      state: t.status === "answered" ? (t.decision === "published" ? "published" : "answered") : t.status === "sent" ? "sent" : "closed",
      show: t.author_consent, author: t.author_consent === "name" ? t.author_name : null,
    })),
  });
}

async function consent(request, env, id, auth) {
  const body = await request.json().catch(() => null);
  if (!["name", "anon", "no"].includes(body?.show)) return json({ ok: false, error: "invalid_consent" }, 400);
  if (spareMode(env)) return json({ ok: false, error: "closed" }, 409);
  return (await setConsent(env, "author", id, auth.user.id, body.show)) ? mine(env.DB, auth.user.id) : json({ ok: false, error: "not_found" }, 404);
}

// what the commentator has answered: he sees it in his own profile and can take each consent back there
async function ownAnswers(db, id) {
  const r = await db.prepare("SELECT talk_id id,question,answer,host_consent,decision FROM host_talks WHERE host_id=? AND status='answered' ORDER BY talk_id DESC LIMIT 50;").bind(id).all();
  return (r.results || []).map((t) => ({ id: Number(t.id), question: t.question, answer: t.answer, agreed: t.host_consent === "yes", published: t.decision === "published" }));
}
async function hostConsent(request, env, id, auth) {
  const body = await request.json().catch(() => null);
  if (typeof body?.show !== "boolean") return json({ ok: false, error: "invalid_consent" }, 400);
  if (spareMode(env)) return json({ ok: false, error: "closed" }, 409);
  return (await setConsent(env, "host", id, auth.user.id, body.show ? "yes" : "no")) ? json({ ok: true, own: await ownAnswers(env.DB, auth.user.id) }) : json({ ok: false, error: "not_found" }, 404);
}

async function accepts(request, env, auth) {
  const body = await request.json().catch(() => null);
  if (typeof body?.accepts !== "boolean") return json({ ok: false, error: "invalid_state" }, 400);
  const r = await env.DB.prepare(`UPDATE host_settings AS s SET accepts=?,updated_at=CURRENT_TIMESTAMP WHERE telegram_user_id=? AND ${VISIBLE};`).bind(body.accepts ? 1 : 0, auth.user.id).run();
  return Number(r?.meta?.changes ?? 0) ? json({ ok: true, accepts: body.accepts }) : json({ ok: false, error: "not_a_host" }, 403);
}

export async function handleTelegramCenterV52(request, env, path, { now = () => Date.now() } = {}) {
  if (path === SCRIPT_PATH) {
    if (request.method !== "GET") return new Response("method_not_allowed", { status: 405 });
    const body = `(function(){const __name=(target,value)=>target;(${hostTalksApp.toString()})(${QUESTION_MIN},${QUESTION_MAX});})();`;
    return new Response(body, { headers: { "Content-Type": "application/javascript; charset=utf-8", "Cache-Control": "no-store, no-cache, must-revalidate", "X-Content-Type-Options": "nosniff" } });
  }
  if (path !== API && !path.startsWith(`${API}/`)) return null;
  const rest = path.slice(API.length);
  const host = /^\/hosts\/([0-9a-f]{16})(?:\/(photo|ask))?$/.exec(rest), own = /^\/questions\/(\d{1,12})\/consent$/.exec(rest), his = /^\/me\/(\d{1,12})$/.exec(rest);
  const method = ["/hosts", "/answers", "/questions"].includes(rest) || (host && host[2] !== "ask") ? "GET" : host || own || his || rest === "/me" ? "POST" : null;
  if (!method) return json({ ok: false, error: "not_found" }, 404);
  if (request.method !== method) return json({ ok: false, error: "method_not_allowed" }, 405);
  if (!env?.DB) return json({ ok: false, error: "missing_d1_binding" }, 503);
  try {
    const db = env.DB;
    if (rest === "/hosts") return await overview(db, now());
    if (rest === "/answers") return json({ ok: true, answers: answersOf(await published(db, 60), await everybody(db, now())) });
    if (host && !host[2]) return await profile(request, env, now(), host[1]);
    if (host && host[2] === "photo") return await photo(db, host[1]);
    const auth = await telegramAuth(request, env, true);
    if (!auth.ok) return json({ ok: false, error: auth.error, need_login: true }, 401);
    if (rest === "/questions") return await mine(db, auth.user.id);
    if (rest === "/me") return await accepts(request, env, auth);
    if (his) return await hostConsent(request, env, Number(his[1]), auth);
    return own ? await consent(request, env, Number(own[1]), auth) : await question(request, env, now(), host[1], auth);
  } catch (error) {
    console.error("v52 hosts failed", path, String(error?.message || error));
    return json({ ok: false, error: "hosts_failed" }, 503);
  }
}
