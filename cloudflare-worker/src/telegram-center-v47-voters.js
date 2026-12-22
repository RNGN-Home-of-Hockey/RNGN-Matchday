// Live Center v47: the little round photos of who voted (the owner, 2026-12-22: «кто как проголосовал — маленькие круглые фото без
// подписей»; the surnames under a played game «сбили вообще всё»).
//   - under every answer (a team of a prediction, a variant of the question of the week): at most 3 circles, then «+N»;
//   - the commentators of HOH (app_hosts) first, marked by a thick orange ring (v48), no name; then me; then the fans;
//   - only people with a photo (the one of the profile, else the one of Telegram: photoUrlsOf) when more than 3 voted; with 3 or
//     fewer everybody is shown, a person without a photo as the initials;
//   - three commentators and fans too: 2 commentators + 1 fan;
//   - a fan who hid the name from the tables (fan_profiles.public_board = 0) is counted but never drawn.
// The circles are given only where the split itself is given (after one's own answer, or once the vote is closed).
// The screen part (telegram-center-v47-voters-ui.js) draws them and makes them run apart under a finger that holds the button.
import { votersApp } from "./telegram-center-v47-voters-ui.js";
import { photoUrlsOf } from "./telegram-center-tg-photos.js";

export const SCRIPT_PATH = "/telegram-app/v47-voters.js";
export const BUILD = "47.1";
export const SHOW = 3;
const MAX_ROWS = 20000;

// «Иван Петров» → «ИП», «@hockey_fan» → «H»
export function initialsOf(...names) {
  for (const raw of names) {
    const words = String(raw || "").replace(/^@/, "").replace(/[^\p{L}\p{N}\s]+/gu, " ").trim().split(/\s+/).filter(Boolean);
    if (words.length) return (words[0][0] + (words[1] ? words[1][0] : "")).toUpperCase();
  }
  return "";
}

// people of one answer, each {id, host, photo, pub} → {show: [...], rest}; me is the id of the person who asks
export function chooseCircles(people, me = null) {
  const seen = people.filter((p) => p.pub || p.id === me);
  const mine = seen.filter((p) => p.id === me);
  const hosts = seen.filter((p) => p.host && p.id !== me);
  const fans = seen.filter((p) => !p.host && p.id !== me);
  const byPhoto = (a, b) => Number(Boolean(b.photo)) - Number(Boolean(a.photo));
  hosts.sort(byPhoto);
  fans.sort(byPhoto);
  let show;
  if (people.length <= SHOW) show = [...hosts, ...mine, ...fans];
  else {
    const h = hosts.filter((p) => p.photo), f = fans.filter((p) => p.photo);
    const lead = h.length >= SHOW && (f.length || mine.length) ? h.slice(0, SHOW - 1) : h;
    show = [...lead, ...mine, ...f];
  }
  show = show.slice(0, SHOW);
  return { show, rest: Math.max(0, people.length - show.length) };
}

// rows: [{g: the game or the question, side: the answer, id}] → Map(String(g) → {side → {n, rest, circles: [{photo_url, initials, host, me}]}})
export async function circlesOf(env, rows, me = null) {
  const out = new Map();
  if (!rows.length || !env?.DB) return out;
  const ids = [...new Set(rows.map((r) => Number(r.id)))];
  const info = new Map();
  for (let i = 0; i < ids.length; i += 90) {
    const part = ids.slice(i, i + 90);
    const marks = part.map(() => "?").join(",");
    const r = await env.DB.prepare(`
      SELECT u.telegram_user_id id,u.first_name,u.last_name,u.username,a.display_username nick,COALESCE(f.public_board,1) pub,
             EXISTS(SELECT 1 FROM app_hosts h WHERE h.telegram_user_id=u.telegram_user_id AND h.active=1) host,
             (COALESCE(a.avatar_base64,'')<>'' OR EXISTS(SELECT 1 FROM app_user_tg_photos t WHERE t.telegram_user_id=u.telegram_user_id AND COALESCE(t.photo_base64,'')<>'')) photo
      FROM telegram_users u LEFT JOIN app_user_profiles a ON a.telegram_user_id=u.telegram_user_id
      LEFT JOIN fan_profiles f ON f.telegram_user_id=u.telegram_user_id
      WHERE u.telegram_user_id IN (${marks});
    `).bind(...part).all().catch(() => ({ results: [] }));
    for (const x of r.results || []) info.set(Number(x.id), x);
  }
  const groups = new Map();
  for (const r of rows) {
    const x = info.get(Number(r.id)) || {};
    const key = String(r.g);
    if (!groups.has(key)) groups.set(key, new Map());
    const sides = groups.get(key);
    if (!sides.has(r.side)) sides.set(r.side, []);
    sides.get(r.side).push({ id: Number(r.id), host: Number(x.host) === 1, photo: Number(x.photo) === 1, pub: Number(x.pub ?? 1) !== 0, x });
  }
  const picked = [];
  for (const [g, sides] of groups) {
    const res = {};
    for (const [side, people] of sides) {
      const c = chooseCircles(people, me);
      picked.push(...c.show);
      res[side] = { n: people.length, show: c.show, rest: c.rest };
    }
    out.set(g, res);
  }
  const photos = await photoUrlsOf(env, [...new Set(picked.map((p) => p.id))]).catch(() => new Map());
  for (const res of out.values()) {
    for (const side of Object.keys(res)) {
      const s = res[side];
      res[side] = {
        n: s.n, rest: s.rest,
        circles: s.show.map((p) => {
          const url = photos.get(p.id) || null;
          return { photo_url: url, initials: url ? null : initialsOf(p.x.nick, [p.x.first_name, p.x.last_name].filter(Boolean).join(" "), p.x.username) || "•", host: p.host, me: p.id === me };
        }),
      };
    }
  }
  return out;
}

// the rows {g, side, id} of a query
export async function votersRows(db, sql, args) {
  const r = await db.prepare(`${sql} LIMIT ${MAX_ROWS};`).bind(...args).all().catch(() => ({ results: [] }));
  return r.results || [];
}

export function handleTelegramCenterV47(request, env, path) {
  if (path !== SCRIPT_PATH) return null;
  if (request.method !== "GET") return new Response("method_not_allowed", { status: 405 });
  const body = `(function(){const __name=(target,value)=>target;(${votersApp.toString()})();})();`;
  return new Response(body, { headers: { "Content-Type": "application/javascript; charset=utf-8", "Cache-Control": "no-store, no-cache, must-revalidate", "X-Content-Type-Options": "nosniff" } });
}
