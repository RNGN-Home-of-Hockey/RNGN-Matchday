// The Telegram photo of a fan, for the little circles of the voters (the owner, 2026-12-22: «да» to keeping the photo from Telegram).
//   - when a signed-in fan opens the app (Mini App initData, or the website session that withWebSession turns into the same signed
//     header), the worker asks the Bot API for the current profile photo (getUserProfilePhotos → getFile) in the background;
//     the smallest size (Telegram gives 160×160) is downloaded on the server and kept in D1, so the link never expires and the
//     bot token never reaches a browser. If the Bot API cannot be reached, the photo_url of the Mini App initData is the spare.
//   - a new photo in Telegram replaces the kept one at the next opening (checked again after CHECK_AGAIN_MS, or at once on a new
//     Mini App launch); a removed photo, or one hidden from bots by the privacy settings, clears it → the initials are shown.
//   - the photo uploaded by the fan in the profile (app_user_profiles.avatar_base64) always wins over the Telegram one.
//   - the picture is served only by a signed link (/api/telegram-center-photos/<public id>/<sig>.jpg) that the app's own APIs
//     give: the public id is random (user_public_ids, migration 0071), the number of the Telegram account is never in an address;
//     the public id alone opens nothing, and the link changes with the photo.
//   photoUrlsFor(env, ids)  → Map(id → url | null): the photo to show for each person (profile > Telegram > null = initials)
import { telegramAuth } from "./telegram-center-v29-predictions.js";

export const PHOTO_API = "/api/telegram-center-photos";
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

async function sigOf(token, pid, version) {
  const key = await crypto.subtle.importKey("raw", enc.encode(`hoh-photo:${token}`), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hexOf(await crypto.subtle.sign("HMAC", key, enc.encode(`${pid}:${version}`))).slice(0, 24);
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

// Map(telegram id → random public id) of these people; a new one gets the number here. The base cannot do it → an empty Map: the
// screen then shows the initials, never an address with the number of the account.
async function publicIdsOf(db, ids) {
  const marks = ids.map(() => "?").join(",");
  const read = async () => (await db.prepare(`SELECT telegram_user_id id,public_id pid FROM user_public_ids WHERE telegram_user_id IN (${marks});`).bind(...ids).all()).results || [];
  try {
    let rows = await read();
    const known = new Set(rows.map((r) => Number(r.id))), fresh = ids.filter((id) => !known.has(id));
    if (fresh.length) {
      await db.prepare(`INSERT INTO user_public_ids(telegram_user_id,public_id) VALUES ${fresh.map(() => "(?,lower(hex(randomblob(8))))").join(",")} ON CONFLICT(telegram_user_id) DO NOTHING;`).bind(...fresh).run();
      rows = await read();
    }
    return new Map(rows.map((r) => [Number(r.id), r.pid]));
  } catch (error) {
    console.error("photo public ids failed", String(error?.message || error));
    return new Map();
  }
}
// a photo of the profile and one of Telegram never share a version
const ownVersion = (updatedAt) => `own:${updatedAt || ""}`;

// the photo to show for each person: the one of the profile, else the one of Telegram, else null (= initials).
// profileOnly: only the photo the person uploaded himself (the table of the fans, the comments of the news, the profile)
export async function photoUrlsFor(env, ids, { profileOnly = false } = {}) {
  const list = [...new Set((ids || []).map(Number).filter((x) => Number.isSafeInteger(x) && x > 0))].slice(0, 500);
  const out = new Map(list.map((id) => [id, null]));
  const token = String(env?.TELEGRAM_CENTER_BOT_TOKEN || "").trim();
  if (!list.length || !env?.DB || !token) return out;
  for (let i = 0; i < list.length; i += 90) {
    const part = list.slice(i, i + 90);
    const marks = part.map(() => "?").join(",");
    const [prof, tg] = await Promise.all([
      env.DB.prepare(`SELECT telegram_user_id id,updated_at FROM app_user_profiles WHERE telegram_user_id IN (${marks}) AND COALESCE(avatar_base64,'')<>'';`).bind(...part).all(),
      profileOnly ? { results: [] } : env.DB.prepare(`SELECT telegram_user_id id,version FROM app_user_tg_photos WHERE telegram_user_id IN (${marks}) AND COALESCE(photo_base64,'')<>'';`).bind(...part).all(),
    ]);
    const versions = new Map((tg.results || []).filter((r) => r.version).map((r) => [Number(r.id), r.version]));
    for (const r of prof.results || []) versions.set(Number(r.id), ownVersion(r.updated_at));
    if (!versions.size) continue;
    const pids = await publicIdsOf(env.DB, [...versions.keys()]);
    for (const [id, version] of versions) {
      const pid = pids.get(id);
      if (pid) out.set(id, `${PHOTO_API}/${pid}/${await sigOf(token, pid, version)}.jpg`);
    }
  }
  return out;
}

// the photo one person uploaded himself, or null
export const profilePhotoUrl = async (env, id) => (await photoUrlsFor(env, [id], { profileOnly: true }).catch(() => new Map())).get(Number(id)) || null;

function sameText(a, b) {
  let d = a.length ^ b.length;
  for (let i = 0; i < Math.min(a.length, b.length); i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

export async function handleTelegramPhotos(request, env, path) {
  if (!path.startsWith(PHOTO_API + "/")) return null;
  const m = /^\/api\/telegram-center-photos\/([0-9a-f]{16})\/([0-9a-f]{24})\.jpg$/.exec(path);
  const none = () => new Response("not_found", { status: 404, headers: { "Cache-Control": "no-store" } });
  if (!m || request.method !== "GET") return none();
  const token = String(env?.TELEGRAM_CENTER_BOT_TOKEN || "").trim();
  if (!token || !env?.DB) return none();
  // the photo of the profile and the one of Telegram: the signature says which of them this link was given for
  const row = await env.DB.prepare(`SELECT a.avatar_mime,a.avatar_base64,a.updated_at,p.version,p.photo_mime,p.photo_base64 FROM user_public_ids u
    LEFT JOIN app_user_profiles a ON a.telegram_user_id=u.telegram_user_id LEFT JOIN app_user_tg_photos p ON p.telegram_user_id=u.telegram_user_id
    WHERE u.public_id=? LIMIT 1;`).bind(m[1]).first();
  if (!row) return none();
  const kept = [
    { mime: row.avatar_mime || "image/webp", data: row.avatar_base64, version: ownVersion(row.updated_at) },
    { mime: row.photo_mime || "image/jpeg", data: row.photo_base64, version: row.version },
  ].filter((p) => p.data && p.version);
  let photo = null;
  for (const p of kept) if (sameText(await sigOf(token, m[1], p.version), m[2])) photo = p;
  if (!photo) return none();
  const raw = atob(String(photo.data));
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  // the link changes with the photo, so it may be kept long; only in this browser, never on shared caches or search engines
  return new Response(bytes, { headers: { "Content-Type": photo.mime, "Cache-Control": "private, max-age=604800, immutable", "X-Content-Type-Options": "nosniff", "X-Robots-Tag": "noindex, nofollow", "Referrer-Policy": "no-referrer" } });
}

// for the voter circles (v47, agreed with that session 2026-12-22): only the people who have a photo; a missing id = initials.
// Takes env, not env.DB: the link of a Telegram photo is signed with a key made from the bot token.
export async function photoUrlsOf(env, ids) {
  const all = await photoUrlsFor(env, ids);
  return new Map([...all].filter(([, url]) => url));
}
