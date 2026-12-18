// One report of the NHL stats API (api.nhle.com/stats/rest), read whole.
// Since about 2026-11-20 the API gives at most 100 rows whatever the limit, and since 2026-12-17 it answers 400 to any
// other form of the request than the one of nhl.com:
//   PAGINATION       limit 1..100 (limit=-1 is refused)
//   SORT             a JSON list that ends with the id of the row: playerId, for a team report teamId
//   SEASON           a range of seasons, not seasonId=…
//   CANONICAL_ORDER  gameTypeId, then seasonId<=, then seasonId>=
// So the report is read page by page, by that id (an order that does not move while a game is on), and it is whole
// only when the rows are as many as the API's own total: a cut report must never pass for the league.
const NHL_STATS = "https://api.nhle.com/stats/rest/en";
const PAGE = 100;
const MAX_PAGES = 60;

// parallel: how many pages are asked at a time (a page the user waits for: 4; the maintenance: one by one)
export async function fetchStatsReport(fetcher, path, { from, to = from, aggregate = false, gameType = 2, parallel = 1, timeoutMs = 20000 }) {
  const id = path.startsWith("team/") ? "teamId" : "playerId";
  const sort = JSON.stringify([{ property: id, direction: "ASC" }]);
  const exp = `gameTypeId=${gameType} and seasonId<=${to} and seasonId>=${from}`;
  const rows = new Map();
  let total = 0;
  const readPage = async (page) => {
    const r = await fetcher(`${NHL_STATS}/${path}?isAggregate=${aggregate}&isGame=false&start=${page * PAGE}&limit=${PAGE}&sort=${encodeURIComponent(sort)}&cayenneExp=${encodeURIComponent(exp)}`,
      { headers: { Accept: "application/json", "User-Agent": "HOH-NHL-Center/31" }, signal: AbortSignal.timeout(timeoutMs) });
    if (!r.ok) {
      // the API names what it did not like: keep it for the log
      const reason = String((await r.json().catch(() => null))?.message || "").slice(0, 80);
      throw new Error(`nhl_stats_${path}_${r.status}${reason ? ` ${reason}` : ""}`);
    }
    const d = await r.json();
    if (!Array.isArray(d?.data) || !Number.isInteger(d.total)) throw new Error(`nhl_stats_${path}_unexpected_answer`);
    total = Math.max(total, d.total);
    for (const row of d.data) rows.set(Number(row[id]), row);
  };
  await readPage(0);
  for (let page = 1; page < MAX_PAGES && page * PAGE < total; page += parallel) {
    const count = Math.min(parallel, Math.ceil(total / PAGE) - page);
    await Promise.all(Array.from({ length: count }, (_, i) => readPage(page + i)));
  }
  if (rows.size < total) throw new Error(`nhl_stats_${path}_incomplete_${rows.size}_of_${total}`);
  return [...rows.values()];
}

// The season of the whole league for a page of the app: nine requests, so the answer is kept for ten minutes.
// Only the finished rows are kept, never a promise: a Worker must not wait for the request of another visitor.
const LEAGUE_FRESH_MS = 10 * 60 * 1000;
const LEAGUE_KEPT = 6;
const league = new Map();
export async function leagueSeason(path, season, { fetcher = fetch, now = Date.now() } = {}) {
  const key = `${path}:${season}`, kept = league.get(key);
  if (kept && now - kept.at < LEAGUE_FRESH_MS) return kept.rows;
  const rows = await fetchStatsReport(fetcher, path, { from: season, parallel: 4, timeoutMs: 8000 });
  league.delete(key);
  league.set(key, { at: now, rows });
  if (league.size > LEAGUE_KEPT) league.delete(league.keys().next().value);
  return rows;
}
