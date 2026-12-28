// The broadcast of a game of the tournament that is on right now, for the card «Сейчас в эфире» of «Главное» (v56).
// Source: vk_broadcasts, the videos of our own VK channel, read every two minutes (telegram-center-vk-maintenance.js). Only the games of
// the NHL are linked to it in the database, so a game of the tournament is found by the title:
//   «Словакия — США | Групповой этап МЧМ 2027 | 28.12.2026» (the day is the one of Moscow)
import { broadcastLengthEligible } from "./telegram-center-vk-maintenance.js";

const HOUR = 3600000;
// a deleted stream stays in the table as «upcoming» for good, it only stops being updated (Швейцария — Норвегия, 27.12.2026)
const FRESH_MS = 10 * 60000;
// a stream that broke off early is «finished» too: before this the game is not over
const SHORTEST_GAME_MS = 2 * HOUR;
const AIR_MS = 5 * HOUR;

const mskDay = (iso) => new Date(Date.parse(iso) + 3 * HOUR).toISOString().slice(0, 10).split("-").reverse().join(".");
const utc = (v) => Date.parse(`${String(v || "").replace(" ", "T").replace(/Z$/, "")}Z`);

export const onAirNow = (g, now) => Boolean(g.home && g.away) && !g.result && Date.parse(g.start) <= now && now < Date.parse(g.start) + AIR_MS;

// { url: the page of the stream or null, live: VK says it is on, over: VK says it has ended }
export function airOf(rows, g, names, now) {
  const day = mskDay(g.start);
  const list = rows.filter((r) => {
    const title = String(r.title || "");
    return /МЧМ|молод[её]жн/i.test(title) && title.includes(day) && [g.home, g.away].every((k) => title.includes(names[k].name)) && broadcastLengthEligible(r);
  });
  const fresh = list.filter((r) => now - utc(r.updated_at) < FRESH_MS);
  const live = fresh.find((r) => r.status === "started");
  if (live) return { url: live.web_url, live: true, over: false };
  if (now - Date.parse(g.start) > SHORTEST_GAME_MS && list.some((r) => /^(waiting|finished)$/.test(r.status))) return { url: null, live: false, over: true };
  const soon = fresh.find((r) => r.status === "upcoming");
  return { url: soon ? soon.web_url : null, live: false, over: false };
}

// the answer by the number of the game; a trouble with the videos must not stop the schedule
export async function broadcastsNow(db, games, names, now) {
  const on = games.filter((g) => onAirNow(g, now)), out = {};
  if (!on.length) return out;
  try {
    const since = new Date(now - 30 * 24 * HOUR).toISOString();
    for (const g of on) {
      const rows = (await db.prepare("SELECT title,status,web_url,duration_seconds,updated_at FROM vk_broadcasts WHERE published_at>=? AND title LIKE ? AND title LIKE ? ORDER BY published_at DESC LIMIT 20")
        .bind(since, `%${names[g.home].name}%`, `%${names[g.away].name}%`).all()).results || [];
      out[g.no] = airOf(rows, g, names, now);
    }
  } catch (error) { console.error("v44 broadcasts not read", String(error?.message || error)); }
  return out;
}
