// Live Center v54: «Обратная связь» at the end of every screen (the owner, 2026-12-26).
//   POST /api/telegram-center-v54/send  {key, topic, text, contact, screen, where, version}: anybody, a guest too
//   GET  /api/telegram-center-v54/list?state=new|done&before=<id>   full admins only (app_admins; the SMM role gets 403)
//   POST /api/telegram-center-v54/done  {id, done}                  full admins only
// The message is saved first. The cron of the main copy (runFeedbackDelivery, every minute) sends it to every admin and tries again until
// the bot has delivered it. The numbers of the Telegram accounts are never in the answers of the server.
import { feedbackApp } from "./telegram-center-v54-feedback-ui.js";
import { telegramAuth, upsertTelegramUser } from "./telegram-center-v29-predictions.js";
import { isAdmin } from "./telegram-center-admin-bot.js";
import { spareMode } from "./server-copy-mode.js";

export const SCRIPT_PATH = "/telegram-app/v54-feedback.js";
export const BUILD = "54.0";
const API = "/api/telegram-center-v54";
export const TOPICS = { bug: "Техническая ошибка", problem: "Проблема", wish: "Пожелание", advice: "Рекомендация" };
export const TEXT_MIN = 5;
export const TEXT_MAX = 1000;
export const CONTACT_MAX = 100;
// a guest is counted by his address, and a mobile operator gives one address to many people: the limit is wider than for a signed-in fan
export const LIMITS = { user_hour: 5, user_day: 15, guest_hour: 10, guest_day: 30, guests_day: 500 };
// what one admin gets from the bot; the rest waits in the queue and is already in «Админка»
export const PUSH = { tick: 5, hour: 40, guests_hour: 20, days: 3 };
const PAGE = 30;
const MAX_BODY = 12000;

function json(payload, status = 200) {
  return new Response(JSON.stringify(payload), { status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });
}
const all = async (statement) => (await statement.all()).results || [];
const sqlTime = (ms) => new Date(ms).toISOString().slice(0, 19).replace("T", " ");
const HOUR = 3600000, DAY = 24 * HOUR;

// control and direction characters could turn the message around in the chat of an admin
const plain = (v) => String(v ?? "").replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000b-\u001f\u007f\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, "");
const oneLine = (v, max) => plain(v).replace(/\s+/g, " ").trim().slice(0, max).trim() || null;
export function cleanText(v) {
  const s = plain(v).replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  return s.length >= TEXT_MIN && s.length <= TEXT_MAX ? s : null;
}

const WHERE = { telegram: "Telegram", icon: "иконка на экране", browser: "браузер" };
export function phoneOf(userAgent, where) {
  const ua = String(userAgent || ""), v = (m) => (m ? ` ${m[1].replace(/_/g, ".")}` : "");
  let name = "Неизвестное устройство";
  if (/iPhone|iPod/.test(ua)) name = `iPhone, iOS${v(/OS (\d+(?:_\d+)?)/.exec(ua))}`;
  else if (/iPad/.test(ua)) name = `iPad, iOS${v(/OS (\d+(?:_\d+)?)/.exec(ua))}`;
  else if (/Android/.test(ua)) {
    // Chrome hides the model behind the letter K
    const m = /Android[ ]?([\d.]*);\s*([^;)]+?)(?:\s+Build\/[^;)]*)?[;)]/.exec(ua), model = m && m[2] !== "K" && !/^(wv|Mobile|rv:)/.test(m[2]) ? m[2].slice(0, 40) : "";
    name = `Android${m && m[1] ? ` ${m[1]}` : ""}${model ? `, ${model}` : ""}`;
  } else if (/Windows/.test(ua)) name = "Компьютер, Windows";
  else if (/Macintosh/.test(ua)) name = "Компьютер, Mac";
  else if (/Linux/.test(ua)) name = "Компьютер, Linux";
  return `${name}${WHERE[where] ? `, ${WHERE[where]}` : ""}`;
}

// the address itself is not stored: a keyed hash of it (an IPv6 home has a whole /64)
async function clientHash(request, env) {
  let ip = String(request.headers.get("cf-connecting-ip") || "").trim().toLowerCase();
  if (ip.includes(":") && !ip.includes(".")) {
    const [head, tail] = ip.split("::"), left = head ? head.split(":") : [], right = tail ? tail.split(":") : [];
    ip = [...left, ...(ip.includes("::") ? Array(Math.max(0, 8 - left.length - right.length)).fill("0") : []), ...right].slice(0, 4).join(":");
  }
  const e = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", e.encode(`feedback:${env.TELEGRAM_CENTER_BOT_TOKEN || ""}`), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return [...new Uint8Array(await crypto.subtle.sign("HMAC", key, e.encode(ip || "none")))].slice(0, 12).map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function bodyOf(request) {
  const raw = await request.text();
  if (raw.length > MAX_BODY) return null;
  try { const b = JSON.parse(raw); return b && typeof b === "object" && !Array.isArray(b) ? b : null; } catch { return null; }
}

// ---- a new message ---------------------------------------------------------------------------------------------------------------
async function send(request, env, now) {
  const db = env.DB, body = await bodyOf(request);
  if (!body || !/^[A-Za-z0-9-]{16,64}$/.test(String(body.key || ""))) return json({ ok: false, error: "invalid_body" }, 400);
  if (!Object.hasOwn(TOPICS, String(body.topic))) return json({ ok: false, error: "invalid_topic" }, 400);
  const text = cleanText(body.text);
  if (!text) return json({ ok: false, error: "invalid_text" }, 400);
  // a broken sign-in must not stop the message about it: such a person writes as a guest
  const auth = await telegramAuth(request, env, false), user = auth.ok ? auth.user : null;
  const login = user ? "ok" : auth.error === "guest" ? "guest" : "failed";
  if (user) await upsertTelegramUser(db, user);
  const hash = user ? null : await clientHash(request, env), key = String(body.key), at = sqlTime(now), L = LIMITS;
  const count = (where) => `(SELECT COUNT(*) FROM app_feedback WHERE ${where})`;
  // the limits are inside the insert: many requests at once cannot get past them
  const room = user
    ? `${count("telegram_user_id=?2 AND created_at>?12")}<${L.user_hour} AND ${count("telegram_user_id=?2 AND created_at>?13")}<${L.user_day}`
    : `${count("client_hash=?5 AND created_at>?12")}<${L.guest_hour} AND ${count("client_hash=?5 AND created_at>?13")}<${L.guest_day} AND ${count("telegram_user_id IS NULL AND created_at>?13")}<${L.guests_day}`;
  await db.batch([
    db.prepare(`INSERT INTO app_feedback(client_key,telegram_user_id,login,contact,client_hash,topic,text,screen,phone,app_version,created_at)
      SELECT ?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11 WHERE ${room} ON CONFLICT(client_key) DO NOTHING;`)
      .bind(key, user ? user.id : null, login, user ? null : oneLine(body.contact, CONTACT_MAX), hash, body.topic, text, oneLine(body.screen, 80),
        phoneOf(request.headers.get("user-agent"), body.where), /^\d{1,3}\.\d{1,3}$/.test(String(body.version || "")) ? body.version : null, at, sqlTime(now - HOUR), sqlTime(now - DAY)),
    db.prepare(`INSERT INTO app_feedback_deliveries(feedback_id,admin_id,next_try_at)
      SELECT f.feedback_id,a.telegram_user_id,?2 FROM app_feedback f CROSS JOIN app_admins a WHERE f.client_key=?1 ON CONFLICT DO NOTHING;`).bind(key, at),
  ]);
  const saved = await db.prepare("SELECT feedback_id id FROM app_feedback WHERE client_key=? LIMIT 1;").bind(key).first();
  if (!saved) return json({ ok: false, error: "too_many" }, 429);
  if (spareMode(env)) {
    // the spare has no schedule and nobody reads its base: either the bot takes the message now, or the person keeps the text
    await runFeedbackDelivery(env, { now, only: Number(saved.id) });
    const sent = await db.prepare("SELECT 1 ok FROM app_feedback_deliveries WHERE feedback_id=? AND sent_at IS NOT NULL LIMIT 1;").bind(saved.id).first();
    if (!sent) {
      await db.batch([db.prepare("DELETE FROM app_feedback_deliveries WHERE feedback_id=?;").bind(saved.id), db.prepare("DELETE FROM app_feedback WHERE feedback_id=?;").bind(saved.id)]);
      return json({ ok: false, error: "not_sent" }, 502);
    }
  }
  return json({ ok: true });
}

// ---- the bot -----------------------------------------------------------------------------------------------------------------------
const html = (v) => String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const MONTHS = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];
function moscow(sql) {
  const d = new Date(Date.parse(`${sql.replace(" ", "T")}Z`) + 3 * HOUR);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}, ${d.toISOString().slice(11, 16)} МСК`;
}
const nameOf = (f) => [f.first_name, f.last_name].filter(Boolean).join(" ").trim() || "Без имени";
export function messageOf(f) {
  let from;
  if (f.telegram_user_id) from = f.username ? `${html(nameOf(f))}, @${html(f.username)}` : `<a href="tg://user?id=${Number(f.telegram_user_id)}">${html(nameOf(f))}</a>`;
  else from = `гость${f.login === "failed" ? ", вход не сработал" : ""}, ${f.contact ? `контакт: ${html(f.contact)}` : "контакт не оставлен"}`;
  return [
    `<b>${TOPICS[f.topic]}</b>, обращение №${f.feedback_id}`, `<blockquote>${html(f.text)}</blockquote>`, `От кого: ${from}`,
    f.screen ? `Экран: ${html(f.screen)}` : "", f.phone ? `Телефон: ${html(f.phone)}` : "", `${f.app_version ? `Версия ${html(f.app_version)}, ` : ""}${moscow(f.created_at)}`,
  ].filter(Boolean).join("\n");
}

async function say(env, chat_id, text) {
  const token = String(env?.TELEGRAM_CENTER_BOT_TOKEN || "").trim();
  if (!token) return false;
  try {
    const r = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST", headers: { "Content-Type": "application/json" }, signal: AbortSignal.timeout(8000),
      body: JSON.stringify({ chat_id, text, parse_mode: "HTML", link_preview_options: { is_disabled: true } }),
    });
    const d = await r.json().catch(() => ({}));
    return r.ok && d.ok === true;
  } catch { return false; }
}

const FULL = "SELECT f.*,u.username,u.first_name,u.last_name FROM app_feedback f LEFT JOIN telegram_users u ON u.telegram_user_id=f.telegram_user_id";
// One tick: a few messages to every admin. A message is taken (its next try moves away) before it is sent, so two ticks never send it twice;
// what did not go comes again after 2, 4, 8 … minutes, at most six hours, for three days. In «Админка» it stays for good.
export async function runFeedbackDelivery(env, { now = Date.now(), only = null } = {}) {
  const db = env.DB, at = sqlTime(now);
  if (!only) await db.prepare("UPDATE app_feedback SET client_hash=NULL WHERE client_hash IS NOT NULL AND created_at<?;").bind(sqlTime(now - 2 * DAY)).run();
  const waiting = await all(db.prepare(`SELECT DISTINCT d.admin_id id FROM app_feedback_deliveries d JOIN app_admins a ON a.telegram_user_id=d.admin_id WHERE d.sent_at IS NULL AND d.next_try_at<=?;`).bind(at));
  const done = await Promise.all(waiting.map(async ({ id }) => {
    const past = await db.prepare(`SELECT COUNT(*) n,COALESCE(SUM(f.telegram_user_id IS NULL),0) guests FROM app_feedback_deliveries d JOIN app_feedback f ON f.feedback_id=d.feedback_id WHERE d.admin_id=? AND d.sent_at>?;`).bind(id, sqlTime(now - HOUR)).first();
    let left = Math.min(PUSH.tick, PUSH.hour - Number(past.n)), guests = PUSH.guests_hour - Number(past.guests), sent = 0;
    if (left <= 0) return 0;
    // the signed-in first: a flood of guests does not hold them up
    const list = await all(db.prepare(`${FULL} JOIN app_feedback_deliveries d ON d.feedback_id=f.feedback_id
      WHERE d.admin_id=?1 AND d.sent_at IS NULL AND d.next_try_at<=?2 AND f.created_at>?3 AND (?4 IS NULL OR f.feedback_id=?4)
      ORDER BY f.telegram_user_id IS NULL,f.feedback_id LIMIT ${PUSH.tick};`).bind(id, at, sqlTime(now - PUSH.days * DAY), only));
    for (const f of list) {
      if (!f.telegram_user_id && guests <= 0) continue;
      if (left <= 0) break;
      const took = await db.prepare(`UPDATE app_feedback_deliveries SET tries=tries+1,next_try_at=datetime(?1,'+'||min(360,2<<min(tries,8))||' minutes')
        WHERE feedback_id=?2 AND admin_id=?3 AND sent_at IS NULL AND next_try_at<=?1;`).bind(at, f.feedback_id, id).run();
      if (!Number(took?.meta?.changes)) continue;
      left -= 1;
      if (!f.telegram_user_id) guests -= 1;
      if (!(await say(env, Number(id), messageOf(f)))) continue;
      sent += 1;
      await db.prepare("UPDATE app_feedback_deliveries SET sent_at=? WHERE feedback_id=? AND admin_id=?;").bind(at, f.feedback_id, id).run();
    }
    return sent;
  }));
  return { ok: true, sent: done.reduce((a, b) => a + b, 0) };
}

// ---- «Админка» --------------------------------------------------------------------------------------------------------------------
async function list(db, state, before) {
  const rows = await all(db.prepare(`${FULL} WHERE f.status=?1 AND (?2=0 OR f.feedback_id<?2) ORDER BY f.feedback_id DESC LIMIT ${PAGE + 1};`).bind(state, before));
  const n = await db.prepare("SELECT COALESCE(SUM(status='new'),0) fresh,COUNT(*) n FROM app_feedback;").first();
  return {
    ok: true, state, counts: { new: Number(n.fresh), done: Number(n.n) - Number(n.fresh) }, more: rows.length > PAGE,
    items: rows.slice(0, PAGE).map((f) => ({
      id: Number(f.feedback_id), topic: TOPICS[f.topic], text: f.text, name: f.telegram_user_id ? nameOf(f) : null, nick: f.username || null, contact: f.contact,
      login_failed: f.login === "failed", screen: f.screen, phone: f.phone, version: f.app_version, time: moscow(f.created_at), done: f.status === "done",
    })),
  };
}

const ROUTES = { "/send": "POST", "/list": "GET", "/done": "POST" };
export async function handleTelegramCenterV54(request, env, path, { now = () => Date.now() } = {}) {
  if (path === SCRIPT_PATH) {
    if (request.method !== "GET") return new Response("method_not_allowed", { status: 405 });
    const settings = JSON.stringify({ topics: TOPICS, min: TEXT_MIN, max: TEXT_MAX, contact: CONTACT_MAX, version: BUILD });
    const body = `(function(){const __name=(target,value)=>target;(${feedbackApp.toString()})(${settings});})();`;
    return new Response(body, { headers: { "Content-Type": "application/javascript; charset=utf-8", "Cache-Control": "no-store, no-cache, must-revalidate", "X-Content-Type-Options": "nosniff" } });
  }
  if (path !== API && !path.startsWith(`${API}/`)) return null;
  const route = path.slice(API.length), method = Object.hasOwn(ROUTES, route) ? ROUTES[route] : null;
  if (!method) return json({ ok: false, error: "not_found" }, 404);
  if (request.method !== method) return json({ ok: false, error: "method_not_allowed" }, 405);
  if (!env?.DB) return json({ ok: false, error: "missing_d1_binding" }, 503);
  try {
    if (route === "/send") return await send(request, env, now());
    const db = env.DB, auth = await telegramAuth(request, env, true);
    if (!auth.ok) return json({ ok: false, error: auth.error }, 401);
    if (!(await isAdmin(db, auth.user.id))) return json({ ok: false, error: "admins_only" }, 403);
    if (route === "/list") {
      const q = new URL(request.url).searchParams, before = Number(q.get("before") || 0);
      return json(await list(db, q.get("state") === "done" ? "done" : "new", Number.isSafeInteger(before) && before > 0 ? before : 0));
    }
    const body = await bodyOf(request), id = Number(body?.id);
    if (!Number.isSafeInteger(id) || id <= 0 || typeof body.done !== "boolean") return json({ ok: false, error: "invalid_body" }, 400);
    const r = await db.prepare("UPDATE app_feedback SET status=?1,done_by=?2,done_at=?3 WHERE feedback_id=?4;")
      .bind(body.done ? "done" : "new", body.done ? auth.user.id : null, body.done ? sqlTime(now()) : null, id).run();
    return Number(r?.meta?.changes) ? json({ ok: true }) : json({ ok: false, error: "not_found" }, 404);
  } catch (error) {
    console.error("v54 feedback failed", path, String(error?.message || error));
    return json({ ok: false, error: "feedback_failed" }, 503);
  }
}
