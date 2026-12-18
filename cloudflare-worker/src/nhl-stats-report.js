// One report of the NHL stats API (api.nhle.com/stats/rest), read whole.
// Since about 2026-11-20 the API gives at most 100 rows whatever the limit, and since 2026-12-17 it answers 400 to any
// other form of the request than the one of nhl.com:
//   PAGINATION       limit 1..100 (limit=-1 is refused)
//   SORT             a JSON list that ends with playerId
//   SEASON           a range of seasons, not seasonId=…
//   CANONICAL_ORDER  gameTypeId, then seasonId<=, then seasonId>=
// So the report is read page by page, by playerId (an order that does not move while a game is on), and it is whole
// only when the rows are as many as the API's own total: a cut report must never pass for the league.
const NHL_STATS = "https://api.nhle.com/stats/rest/en";
const PAGE = 100;
const MAX_PAGES = 60;
const SORT = JSON.stringify([{ property: "playerId", direction: "ASC" }]);

export async function fetchPlayerReport(fetcher, path, { from, to = from, aggregate = false, gameType = 2 }) {
  const exp = `gameTypeId=${gameType} and seasonId<=${to} and seasonId>=${from}`;
  const rows = new Map();
  let start = 0, total = null;
  for (let page = 0; page < MAX_PAGES && (total === null || start < total); page++) {
    const r = await fetcher(`${NHL_STATS}/${path}?isAggregate=${aggregate}&isGame=false&start=${start}&limit=${PAGE}&sort=${encodeURIComponent(SORT)}&cayenneExp=${encodeURIComponent(exp)}`,
      { headers: { Accept: "application/json", "User-Agent": "HOH-NHL-Center/31" }, signal: AbortSignal.timeout(20000) });
    if (!r.ok) {
      // the API names what it did not like: keep it for the log
      const reason = String((await r.json().catch(() => null))?.message || "").slice(0, 80);
      throw new Error(`nhl_stats_${path}_${r.status}${reason ? ` ${reason}` : ""}`);
    }
    const d = await r.json();
    if (!Array.isArray(d?.data) || !Number.isInteger(d.total)) throw new Error(`nhl_stats_${path}_unexpected_answer`);
    total = d.total;
    if (!d.data.length) break;
    for (const row of d.data) rows.set(Number(row.playerId), row);
    start += d.data.length;
  }
  if (rows.size < total) throw new Error(`nhl_stats_${path}_incomplete_${rows.size}_of_${total}`);
  return [...rows.values()];
}
