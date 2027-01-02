"""One report of the NHL stats API (api.nhle.com/stats/rest), read whole.

Since 2026-12-17 the API answers 400 to any other form of the request than this one: at most 100 rows a page, a JSON sort
that ends with the id of the row, gameTypeId first and the season as a range. A report is whole only when the rows are as
many as the API's own total. The same rules in the app: cloudflare-worker/src/nhl-stats-report.js.
"""

from __future__ import annotations

import json
import urllib.parse

BASE="https://api.nhle.com/stats/rest/en"
PAGE=100
MAX_PAGES=200

def report_url(entity,report,season,game_type,is_game=False,start=0):
    ids=["teamId" if entity=="team" else "playerId"]
    if is_game:ids.insert(0,"gameId")
    query=urllib.parse.urlencode({
        "isAggregate":"false","isGame":"true" if is_game else "false","start":start,"limit":PAGE,
        "sort":json.dumps([{"property":i,"direction":"ASC"} for i in ids],separators=(",",":")),
        "cayenneExp":f"gameTypeId={game_type} and seasonId<={season} and seasonId>={season}",
    },quote_via=urllib.parse.quote)
    return f"{BASE}/{entity}/{report}?{query}"

def fetch_report_rows(fetch,entity,report,season,game_type,is_game=False):
    """fetch(url) gives the parsed JSON; the retries are its business."""
    rows=[]
    total=None
    for _ in range(MAX_PAGES):
        payload=fetch(report_url(entity,report,season,game_type,is_game,len(rows)))
        if not isinstance(payload,dict) or not isinstance(payload.get("data"),list) or not isinstance(payload.get("total"),int):
            raise RuntimeError(f"{entity}/{report}: unexpected answer")
        total=payload["total"]
        rows.extend(payload["data"])
        if len(rows)>=total or not payload["data"]:break
    if len(rows)!=total:
        raise RuntimeError(f"{entity}/{report}: incomplete, {len(rows)} rows of {total}")
    return rows
