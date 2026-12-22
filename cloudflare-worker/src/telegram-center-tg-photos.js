// The Telegram photo of a fan, for the little circles of the voters (the owner, 2026-12-22: «да» to keeping the photo from Telegram).
//   - when a signed-in fan opens the app (Mini App initData, or the website session that withWebSession turns into the same signed
//     header), the worker asks the Bot API for the current profile photo (getUserProfilePhotos → getFile) in the background;
//     the smallest size (Telegram gives 160×160) is downloaded on the server and kept in D1, so the link never expires and the
//     bot token never reaches a browser. If the Bot API cannot be reached, the photo_url of the Mini App initData is the spare.
//   - a new photo in Telegram replaces the kept one at the next opening (checked again after CHECK_AGAIN_MS, or at once on a new
//     Mini App launch); a removed photo, or one hidden from bots by the privacy settings, clears it → the initials are shown.
//   - the photo uploaded by the fan in the profile (app_user_profiles.avatar_base64) always wins over the Telegram one.
//   - the picture is served only by a signed link (/api/telegram-center-photos/<id>/<sig>.jpg) that the app's own APIs give:
//     the id alone opens nothing, and the link changes with the photo.
//   photoUrlsFor(env, ids)  → Map(id → url | null): the photo to show for each person (profile > Telegram > null = initials)
import { telegramAuth } from "./telegram-center-v29-predictions.js";

export const PHOTO_API = "/api/telegram-center-photos";
const PROFILE_AVATAR = "/api/telegram-center-v22/avatars/";
export const CHECK_AGAIN_MS = 6 * 3600000;   // an open app asks Telegram again after 6 hours…
export const NEW_LAUNCH_MS = 5 * 60000;      // …or on a new launch of the Mini App, but not more often than every 5 minutes
const MAX_BYTES = 80000;
const WANT_SIZE = 96;
const TG = "https://api.telegram.org";
const MEMO_MS = 60000;
const memo = new Map(); // id → ms of the last look in this isolate: at most one D1 read a minute per person
export const forgetMemo = () => memo.clear();

const iso = (ms) => new Date(ms).toISOString();
const enc = new TextEncoder();
const hexOf = (bytes) => [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, "0")).join("");

function toBase64(bytes) {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

async function sigOf(token, id, version) {
  const key = await crypto.subtle.importKey("raw", enc.encode(`hoh-photo:${token}`), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hexOf(await crypto.subtle.sign("HMAC", key, enc.encode(`${id}:${version}`))).slice(0, 24);
}

// ---- reading Telegram ------------------------------------------------------------------------------------------------------------

async function tgCall(token, method, params, fetchImpl) {
  const r = await fetchImpl(`${TG}/bot${token}/${method}?${new URLSearchParams(params)}`);
  const d = await r.json().catch(() => ({}));
  if (!r.ok || !d.ok) throw new Error(`telegram_${method}_${r.status}`);
  return d.result;
}

async function download(url, fetchImpl) {
  const r = await fetchImpl(url);
  if (!r.ok) throw new Error(`photo_download_${r.status}`);
  const mime = String(r.headers.get("content-type") || "image/jpeg").split(";")[0].trim().toLowerCase();
  const bytes = new Uint8Array(await r.arrayBuffer());
  if (bytes.length < 100 || bytes.length > MAX_BYTES) throw new Error("photo_size");
  return { mime: /^image\/(jpeg|png|webp)$/.test(mime) ? mime : "image/jpeg", bytes };
}

// → {photo: null} (no photo, or hidden), {photo: {version, mime?, bytes?}} (bytes absent = the same as kept), throws if unreachable
async function fromBotApi(token, id, keptVersion, fetchImpl) {
  const res = await tgCall(token, "getUserProfilePhotos", { user_id: String(id), limit: "1" }, fetchImpl);
  const sizes = Array.isArray(res?.photos?.[0]) ? res.photos[0] : [];
  if (!Number(res?.total_count) || !sizes.length) return { photo: null };
  const sorted = [...sizes].sort((a, b) => Number(a.width) - Number(b.width));
  const size = sorted.find((s) => Number(s.width) >= WANT_SIZE && Number(s.file_size || 0) <= MAX_BYTES) || sorted[0];
  const version = `tg:${size.file_unique_id}`;
  if (version === keptVersion) return { photo: { version } };
  const file = await tgCall(token, "getFile", { file_id: size.file_id }, fetchImpl);
  if (!file?.file_path) throw new Error("telegram_file_path");
  // this address holds the token: it is fetched here, on the server, and never written anywhere
  const got = await download(`${TG}/file/bot${token}/${file.file_path}`, fetchImpl);
  return { photo: { version, ...got } };
}

function initPhotoUrl(initData) {
  try {
    const u = JSON.parse(new URLSearchParams(initData).get("user") || "{}");
    const url = new URL(String(u.photo_url || ""));
    return url.protocol === "https:" && /(^|\.)(t\.me|telegram\.org|telegram-cdn\.org|cdn-telegram\.org)$/.test(url.hostname) ? url.toString() : null;
  } catch { return null; }
}

async function fromInitData(url, keptVersion, fetchImpl) {
  const version = `url:${hexOf(await crypto.subtle.digest("SHA-256", enc.encode(url))).slice(0, 24)}`;
  if (version === keptVersion) return { photo: { version } };
  return { photo: { version, ...(await download(url, fetchImpl)) } };
}

// ---- keeping it fresh ------------------------------------------------------------------------------------------------------------

// Called for every /api/ request (worker-entry.js), off the response path. Never throws.
export async function refreshTelegramPhoto(request, env, { nowMs = Date.now(), fetchImpl = fetch } = {}) {
  try {
    const initData = String(request.headers.get("x-telegram-init-data") || "").trim();
    const token = String(env?.TELEGRAM_CENTER_BOT_TOKEN || "").trim();
    if (!initData || !token || !env?.DB) return { skipped: "no_identity" };
    const authDate = Number(new URLSearchParams(initData).get("auth_date") || 0);
    let quickId = null;
    try { quickId = Number(JSON.parse(new URLSearchParams(initData).get("user") || "{}").id) || null; } catch { /* checked below */ }
    const seen = quickId ? memo.get(quickId) : undefined;
    if (seen !== undefined && nowMs - seen < MEMO_MS) return { skipped: "recent" };
    if (memo.size > 5000) memo.clear();
    const auth = await telegramAuth(request, env, true);
    if (!auth.ok) return { skipped: auth.error };
    const id = auth.user.id;
    const kept = await env.DB.prepare("SELECT version,checked_at,last_auth_date FROM app_user_tg_photos WHERE telegram_user_id=? LIMIT 1;").bind(id).first();
    const since = kept ? nowMs - Date.parse(kept.checked_at) : Infinity;
    const newLaunch = authDate > Number(kept?.last_auth_date || 0);
    if (kept && since < CHECK_AGAIN_MS && !(newLaunch && since >= NEW_LAUNCH_MS)) { memo.set(id, nowMs); return { skipped: "fresh" }; }
    memo.set(id, nowMs);
    const keptVersion = kept?.version || null;
    let got;
    try { got = await fromBotApi(token, id, keptVersion, fetchImpl); } catch (error) {
      const url = initPhotoUrl(initData);
      if (!url) { console.error("telegram photo: bot api", String(error?.message || error)); return { skipped: "unreachable" }; }
      try { got = await fromInitData(url, keptVersion, fetchImpl); } catch (e2) { console.error("telegram photo: init url", String(e2?.message || e2)); return { skipped: "unreachable" }; }
    }
    const p = got.photo;
    if (p && !p.bytes) {
      await env.DB.prepare("UPDATE app_user_tg_photos SET checked_at=?,last_auth_date=? WHERE telegram_user_id=?;").bind(iso(nowMs), authDate, id).run();
      return { ok: true, state: "same" };
    }
    await env.DB.prepare(`INSERT INTO app_user_tg_photos(telegram_user_id,version,photo_mime,photo_base64,photo_bytes,checked_at,changed_at,last_auth_date)
      VALUES(?,?,?,?,?,?,?,?)
      ON CONFLICT(telegram_user_id) DO UPDATE SET version=excluded.version,photo_mime=excluded.photo_mime,photo_base64=excluded.photo_base64,
        photo_bytes=excluded.photo_bytes,checked_at=excluded.checked_at,changed_at=excluded.changed_at,last_auth_date=excluded.last_auth_date;`)
      .bind(id, p ? p.version : null, p ? p.mime : null, p ? toBase64(p.bytes) : null, p ? p.bytes.length : null, iso(nowMs), iso(nowMs), authDate).run();
    return { ok: true, state: p ? "saved" : "cleared" };
  } catch (error) {
    console.error("telegram photo refresh failed", String(error?.message || error));
    return { skipped: "error" };
  }
}

// ---- giving it to the app --------------------------------------------------------------------------------------------------------

// the photo to show for each person: the one of the profile, else the one of Telegram, else null (= initials)
export async function photoUrlsFor(env, ids) {
  const list = [...new Set((ids || []).map(Number).filter((x) => Number.isSafeInteger(x) && x > 0))].slice(0, 500);
  const out = new Map(list.map((id) => [id, null]));
  if (!list.length || !env?.DB) return out;
  const token = String(env.TELEGRAM_CENTER_BOT_TOKEN || "").trim();
  for (let i = 0; i < list.length; i += 90) {
    const part = list.slice(i, i + 90);
    const marks = part.map(() => "?").join(",");
    const [prof, tg] = await Promise.all([
      env.DB.prepare(`SELECT telegram_user_id id,updated_at FROM app_user_profiles WHERE telegram_user_id IN (${marks}) AND COALESCE(avatar_base64,'')<>'';`).bind(...part).all(),
      env.DB.prepare(`SELECT telegram_user_id id,version FROM app_user_tg_photos WHERE telegram_user_id IN (${marks}) AND COALESCE(photo_base64,'')<>'';`).bind(...part).all(),
    ]);
    if (token) for (const r of tg.results || []) out.set(Number(r.id), `${PHOTO_API}/${Number(r.id)}/${await sigOf(token, Number(r.id), r.version)}.jpg`);
    for (const r of prof.results || []) out.set(Number(r.id), `${PROFILE_AVATAR}${Number(r.id)}?v=${encodeURIComponent(r.updated_at || "")}`);
  }
  return out;
}

export async function handleTelegramPhotos(request, env, path) {
  if (!path.startsWith(PHOTO_API + "/")) return null;
  const m = /^\/api\/telegram-center-photos\/(\d{1,15})\/([0-9a-f]{24})\.jpg$/.exec(path);
  const none = () => new Response("not_found", { status: 404, headers: { "Cache-Control": "no-store" } });
  if (!m || request.method !== "GET") return none();
  const token = String(env?.TELEGRAM_CENTER_BOT_TOKEN || "").trim();
  if (!token || !env?.DB) return none();
  const id = Number(m[1]);
  const row = await env.DB.prepare("SELECT version,photo_mime,photo_base64 FROM app_user_tg_photos WHERE telegram_user_id=? LIMIT 1;").bind(id).first();
  if (!row?.photo_base64 || !row.version) return none();
  const good = await sigOf(token, id, row.version);
  let d = good.length ^ m[2].length;
  for (let i = 0; i < Math.min(good.length, m[2].length); i++) d |= good.charCodeAt(i) ^ m[2].charCodeAt(i);
  if (d !== 0) return none();
  const raw = atob(String(row.photo_base64));
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  // the link changes with the photo, so it may be kept long; only in this browser, never on shared caches or search engines
  return new Response(bytes, { headers: { "Content-Type": row.photo_mime || "image/jpeg", "Cache-Control": "private, max-age=604800, immutable", "X-Content-Type-Options": "nosniff", "X-Robots-Tag": "noindex, nofollow", "Referrer-Policy": "no-referrer" } });
}

// for the voter circles (v47, agreed with that session 2026-12-22): only the people who have a photo; a missing id = initials.
// Takes env, not env.DB: the link of a Telegram photo is signed with a key made from the bot token.
export async function photoUrlsOf(env, ids) {
  const all = await photoUrlsFor(env, ids);
  return new Map([...all].filter(([, url]) => url));
}
