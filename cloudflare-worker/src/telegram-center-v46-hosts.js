// Live Center v46: the form of a commentator and the summary for the admins (the owner, 2026-12-21).
//   - one link for everybody, https://t.me/<bot>?start=host: the account of Telegram says who it is. A person from the registry
//     (app_hosts) fills in the form at once; anybody else sends a request, and an admin accepts or declines it in the bot or here;
//   - the summary: who has filled in the form, how often each one comes, the picks, the bracket, the answers to the question of the week.
//   GET    /api/telegram-center-v46/me        my form (a guest gets signed_in: false)
//   POST   /api/telegram-center-v46/me        {full_name, city, favorite_team_tri, about, phone, consent, avatar_data_url?}
//   DELETE /api/telegram-center-v46/me        the form and the phone go away; the place in the registry stays
//   GET    /api/telegram-center-v46/summary   admins only
//   POST   /api/telegram-center-v46/decide    admins only: {id, accept}
//   POST   /api/telegram-center-v46/registry  admins only: {id, active} — take a person out of the registry or put back
// The bot: the buttons hr:ok:<id> and hr:no:<id> under a request (telegram-center-admin-bot.js passes them here).
import { hostFormApp } from "./telegram-center-v46-hosts-ui.js";
import { telegramAuth, upsertTelegramUser } from "./telegram-center-v29-predictions.js";
import { handleTelegramCenterV22Profiles } from "./telegram-center-v22-profiles.js";
import { TOURNAMENT } from "./telegram-center-v44-bracket-data.js";
import { appKeyboard } from "./telegram-center-app-links.js";

export const SCRIPT_PATH = "/telegram-app/v46-hosts.js";
export const BUILD = "46.1";
const API = "/api/telegram-center-v46";
const PROFILE = "/api/telegram-center-v22/me";
export const ABOUT_MAX = 200;
const NAME_RE = /^\p{L}[\p{L}'’.-]*(?: \p{L}[\p{L}'’.-]*)+$/u;

const squeeze = (v) => String(v ?? "").replace(/\s+/g, " ").trim();
export function cleanName(v) {
  const s = squeeze(v);
  return s.length >= 5 && s.length <= 60 && NAME_RE.test(s) ? s : null;
}
// "" = not given, null = not a phone number
export function cleanPhone(v) {
  const s = squeeze(v);
  if (!s) return "";
  if (!/^\+?[\d\s().-]+$/.test(s)) return null;
  let d = s.replace(/\D/g, "");
  if (d.length === 11 && d[0] === "8" && !s.startsWith("+")) d = `7${d.slice(1)}`;
  if (d.length === 10 && d[0] === "9") d = `7${d}`;
  return d.length >= 10 && d.length <= 15 ? `+${d}` : null;
}
const moscowDay = (ms) => new Date(ms + 3 * 3600000).toISOString().slice(0, 10);

const adminRow = (db, id) => db.prepare("SELECT 1 ok FROM app_admins WHERE telegram_user_id=? LIMIT 1;").bind(id).first();

async function tell(env, chatId, text, reply_markup) {
  const token = String(env?.TELEGRAM_CENTER_BOT_TOKEN || "").trim();
  if (!token) return false;
  try {
    const r = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST", headers: { "Content-Type": "application/json" }, signal: AbortSignal.timeout(5000),
      body: JSON.stringify({ chat_id: chatId, text, disable_web_page_preview: true, ...(reply_markup ? { reply_markup } : {}) }),
    });
    return r.ok;
  } catch { return false; } // the request stays in the summary, so nothing is lost with the message
}

// ---- the form ------------------------------------------------------------------------------------------------------------------
async function formOf(env, user) {
  const db = env.DB, id = user.id;
  const [host, form, person, admin, teams] = await Promise.all([
    db.prepare("SELECT display_name,active FROM app_hosts WHERE telegram_user_id=? LIMIT 1;").bind(id).first(),
    db.prepare("SELECT full_name,about,phone,status FROM host_profiles WHERE telegram_user_id=? LIMIT 1;").bind(id).first(),
    db.prepare("SELECT city,favorite_team_tri,CASE WHEN COALESCE(avatar_base64,'')<>'' THEN 1 ELSE 0 END has_avatar,updated_at FROM app_user_profiles WHERE telegram_user_id=? LIMIT 1;").bind(id).first(),
    adminRow(db, id),
    db.prepare("SELECT tri_code tri,COALESCE(name_ru,name_en) name FROM teams WHERE active=1 ORDER BY name;").all(),
  ]);
  const isHost = Number(host?.active) === 1;
  return {
    ok: true, signed_in: true, admin: Boolean(admin),
    status: isHost ? "host" : form?.status === "pending" || form?.status === "declined" ? form.status : "new",
    filled: Boolean(form),
    form: {
      full_name: form?.full_name || host?.display_name || squeeze(`${user.first_name || ""} ${user.last_name || ""}`),
      about: form?.about || "", phone: form?.phone || "", city: person?.city || "", favorite_team_tri: person?.favorite_team_tri || "",
      avatar_url: Number(person?.has_avatar) ? `/api/telegram-center-v22/avatars/${id}?v=${encodeURIComponent(person.updated_at || "")}` : null,
    },
    teams: (teams.results || []).map((t) => ({ tri: t.tri, name: t.name })),
  };
}

async function saveForm(request, env, auth) {
  const db = env.DB, id = auth.user.id;
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") return json({ ok: false, error: "invalid_json" }, 400);
  const name = cleanName(body.full_name), phone = cleanPhone(body.phone), about = squeeze(body.about);
  if (!name) return json({ ok: false, error: "invalid_name" }, 400);
  if (phone === null) return json({ ok: false, error: "invalid_phone" }, 400);
  if (about.length > ABOUT_MAX) return json({ ok: false, error: "about_too_long" }, 400);
  if (body.consent !== true) return json({ ok: false, error: "no_consent" }, 400);
  await upsertTelegramUser(db, auth.user);
  const [host, before] = await Promise.all([
    db.prepare("SELECT active FROM app_hosts WHERE telegram_user_id=? LIMIT 1;").bind(id).first(),
    db.prepare("SELECT status FROM host_profiles WHERE telegram_user_id=? LIMIT 1;").bind(id).first(),
  ]);
  const isHost = Number(host?.active) === 1;
  if (!isHost && before?.status === "declined") return json({ ok: false, error: "declined" }, 403);
  // the photo, the city and the team belong to the ordinary profile: its own rules check them
  const person = await handleTelegramCenterV22Profiles(new Request(new URL(PROFILE, request.url), {
    method: "PUT", headers: { "Content-Type": "application/json", "X-Telegram-Init-Data": request.headers.get("x-telegram-init-data") || "" },
    body: JSON.stringify({ city: body.city ?? "", favorite_team_tri: body.favorite_team_tri ?? "", ...(typeof body.avatar_data_url === "string" ? { avatar_data_url: body.avatar_data_url } : {}) }),
  }), env, PROFILE);
  if (!person.ok) return person;
  const status = isHost ? "approved" : "pending";
  await db.prepare(`
    INSERT INTO host_profiles(telegram_user_id,full_name,about,phone,status,consent_at) VALUES(?,?,?,?,?,CURRENT_TIMESTAMP)
    ON CONFLICT(telegram_user_id) DO UPDATE SET full_name=excluded.full_name,about=excluded.about,phone=excluded.phone,status=excluded.status,updated_at=CURRENT_TIMESTAMP;
  `).bind(id, name, about || null, phone || null, status).run();
  if (isHost) await db.prepare("UPDATE app_hosts SET display_name=? WHERE telegram_user_id=?;").bind(name, id).run();
  else if (before?.status !== "pending") {
    const admins = (await db.prepare("SELECT telegram_user_id id FROM app_admins;").all()).results || [];
    const nick = auth.user.username ? ` (@${auth.user.username})` : "";
    await Promise.all(admins.map((a) => tell(env, a.id, `🎙 Заявка в комментаторы HOH\n\n${name}${nick}${about ? `\n${about}` : ""}\n\nПринять в реестр?`, {
      inline_keyboard: [[{ text: "✅ Принять", callback_data: `hr:ok:${id}` }, { text: "Отклонить", callback_data: `hr:no:${id}` }]],
    })));
  }
  return json(await formOf(env, auth.user));
}

async function deleteForm(env, auth) {
  const db = env.DB, id = auth.user.id;
  // a declined person stays declined, without the details; everybody else leaves no row
  await db.batch([
    db.prepare("UPDATE host_profiles SET about=NULL,phone=NULL WHERE telegram_user_id=? AND status='declined';").bind(id),
    db.prepare("DELETE FROM host_profiles WHERE telegram_user_id=? AND status<>'declined';").bind(id),
  ]);
  return json(await formOf(env, auth.user));
}

// ---- the decision of an admin ----------------------------------------------------------------------------------------------------
// A declined person can be accepted later; an accepted one is taken out with the registry button. Returns {done, name}.
export async function decide(env, id, accept, adminId) {
  const db = env.DB;
  const form = await db.prepare("SELECT full_name,status FROM host_profiles WHERE telegram_user_id=? LIMIT 1;").bind(id).first();
  if (!form) return { done: false, name: null };
  let done;
  if (accept) {
    const r = await db.batch([
      db.prepare(`INSERT INTO app_hosts(telegram_user_id,display_name,active,added_by)
        SELECT telegram_user_id,full_name,1,? FROM host_profiles WHERE telegram_user_id=? AND status IN ('pending','declined')
        ON CONFLICT(telegram_user_id) DO UPDATE SET display_name=excluded.display_name,active=1;`).bind(adminId, id),
      db.prepare("UPDATE host_profiles SET status='approved',decided_by=?,decided_at=CURRENT_TIMESTAMP WHERE telegram_user_id=? AND status IN ('pending','declined');").bind(adminId, id),
    ]);
    done = Number(r?.[1]?.meta?.changes ?? 0) > 0;
  } else {
    const r = await db.prepare("UPDATE host_profiles SET status='declined',decided_by=?,decided_at=CURRENT_TIMESTAMP WHERE telegram_user_id=? AND status='pending';").bind(adminId, id).run();
    done = Number(r?.meta?.changes ?? 0) > 0;
  }
  if (done && accept) await tell(env, id, "🎙 Готово: вы в списке комментаторов Home of Hockey. Рядом с вашим именем теперь галочка проверенного комментатора ✅", appKeyboard(env, "🏒 Заполнить сетку МЧМ", "bracket"));
  return { done, name: form.full_name };
}

export async function handleHostRequestCallback(env, callback, send, answer, isAdmin) {
  const m = /^hr:(ok|no):(\d{1,15})$/.exec(String(callback?.data || ""));
  if (!m) return { handled: false };
  const adminId = Number(callback?.from?.id), chatId = callback?.message?.chat?.id;
  if (!env?.DB || !(await isAdmin(env.DB, adminId))) { await answer(callback.id, "Только для админов"); return { handled: true }; }
  const accept = m[1] === "ok", r = await decide(env, Number(m[2]), accept, adminId);
  await answer(callback.id, r.done ? (accept ? "Принят" : "Отклонён") : "Уже решено");
  if (r.done && chatId) await send({ chat_id: chatId, text: accept ? `✅ ${r.name} — в реестре комментаторов` : `${r.name}: заявка отклонена. Передумаете — примите в сводке.` });
  return { handled: true };
}

// ---- the summary -------------------------------------------------------------------------------------------------------------------
const day = (n) => `(SELECT COUNT(*) FROM fan_activity a WHERE a.telegram_user_id=h.telegram_user_id AND a.opens>0 AND a.day>=?${n})`;
async function summary(env, now) {
  const db = env.DB;
  const [hosts, requests] = await Promise.all([
    db.prepare(`
      SELECT h.telegram_user_id id,h.display_name name,h.active,u.username,CASE WHEN u.telegram_user_id IS NULL THEN 0 ELSE 1 END started,
        CASE WHEN p.telegram_user_id IS NULL THEN 0 ELSE 1 END filled,p.phone,p.about,f.city,f.favorite_team_tri team,
        (SELECT MAX(a.day) FROM fan_activity a WHERE a.telegram_user_id=h.telegram_user_id AND a.opens>0) last_day,
        ${day(1)} week,${day(2)} month,
        (SELECT COUNT(*) FROM fan_predictions x WHERE x.telegram_user_id=h.telegram_user_id)
          +(SELECT COUNT(*) FROM tournament_picks x WHERE x.telegram_user_id=h.telegram_user_id) picks,
        (SELECT COUNT(*) FROM tournament_brackets x WHERE x.telegram_user_id=h.telegram_user_id AND x.tournament=?3) bracket,
        (SELECT COUNT(*) FROM week_answers x WHERE x.telegram_user_id=h.telegram_user_id AND x.entered_by IS NULL) answers
      FROM app_hosts h LEFT JOIN telegram_users u ON u.telegram_user_id=h.telegram_user_id
      LEFT JOIN host_profiles p ON p.telegram_user_id=h.telegram_user_id
      LEFT JOIN app_user_profiles f ON f.telegram_user_id=h.telegram_user_id
      ORDER BY h.active DESC,last_day IS NULL,last_day DESC,started DESC,h.display_name;
    `).bind(moscowDay(now - 6 * 86400000), moscowDay(now - 29 * 86400000), TOURNAMENT.id).all(),
    db.prepare(`SELECT p.telegram_user_id id,p.full_name name,p.about,p.phone,p.status,p.created_at,u.username FROM host_profiles p
      LEFT JOIN telegram_users u ON u.telegram_user_id=p.telegram_user_id WHERE p.status IN ('pending','declined') ORDER BY p.status DESC,p.created_at;`).all(),
  ]);
  const list = (hosts.results || []).map((h) => ({
    id: Number(h.id), name: h.name, username: h.username || null, active: Number(h.active) === 1, started: Number(h.started) === 1, filled: Number(h.filled) === 1,
    phone: h.phone || null, about: h.about || null, city: h.city || null, team: h.team || null, last_day: h.last_day || null,
    week: Number(h.week), month: Number(h.month), picks: Number(h.picks), bracket: Number(h.bracket) > 0, answers: Number(h.answers),
  }));
  return {
    ok: true, today: moscowDay(now), hosts: list,
    requests: (requests.results || []).map((r) => ({ id: Number(r.id), name: r.name, username: r.username || null, about: r.about || null, phone: r.phone || null, status: r.status })),
    invite: `https://t.me/${String(env.TELEGRAM_CENTER_BOT_USERNAME || "HOH_NHL_Center_bot").replace(/^@/, "")}?start=host`,
  };
}

async function adminCall(request, env, path, auth, now) {
  if (!(await adminRow(env.DB, auth.user.id))) return json({ ok: false, error: "admins_only" }, 403);
  if (path !== `${API}/summary`) {
    const body = await request.json().catch(() => null), id = Number(body?.id);
    if (!Number.isSafeInteger(id) || id <= 0) return json({ ok: false, error: "invalid_id" }, 400);
    if (path === `${API}/decide`) {
      if (typeof body.accept !== "boolean") return json({ ok: false, error: "invalid_decision" }, 400);
      await decide(env, id, body.accept, auth.user.id);
    } else {
      if (typeof body.active !== "boolean") return json({ ok: false, error: "invalid_state" }, 400);
      await env.DB.prepare("UPDATE app_hosts SET active=? WHERE telegram_user_id=?;").bind(body.active ? 1 : 0, id).run();
    }
  }
  return json(await summary(env, now));
}

function json(payload, status = 200) {
  return new Response(JSON.stringify(payload), { status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });
}

const ROUTES = { [`${API}/me`]: ["GET", "POST", "DELETE"], [`${API}/summary`]: ["GET"], [`${API}/decide`]: ["POST"], [`${API}/registry`]: ["POST"] };
export async function handleTelegramCenterV46(request, env, path, { now = () => Date.now() } = {}) {
  if (path === SCRIPT_PATH) {
    if (request.method !== "GET") return new Response("method_not_allowed", { status: 405 });
    const body = `(function(){const __name=(target,value)=>target;(${hostFormApp.toString()})(${ABOUT_MAX});})();`;
    return new Response(body, { headers: { "Content-Type": "application/javascript; charset=utf-8", "Cache-Control": "no-store, no-cache, must-revalidate", "X-Content-Type-Options": "nosniff" } });
  }
  if (path !== API && !path.startsWith(`${API}/`)) return null;
  const methods = ROUTES[path];
  if (!methods) return json({ ok: false, error: "not_found" }, 404);
  if (!methods.includes(request.method)) return json({ ok: false, error: "method_not_allowed" }, 405);
  if (!env?.DB) return json({ ok: false, error: "missing_d1_binding" }, 503);
  try {
    const auth = await telegramAuth(request, env, true);
    if (!auth.ok) return path === `${API}/me` && request.method === "GET" ? json({ ok: true, signed_in: false }) : json({ ok: false, error: auth.error }, 401);
    if (path !== `${API}/me`) return await adminCall(request, env, path, auth, now());
    if (request.method === "GET") return json(await formOf(env, auth.user));
    return request.method === "POST" ? await saveForm(request, env, auth) : await deleteForm(env, auth);
  } catch (error) {
    console.error("v46 hosts failed", path, error);
    return json({ ok: false, error: "hosts_failed" }, 503);
  }
}
