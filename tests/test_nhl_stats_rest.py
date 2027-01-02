"""The reader of the NHL stats reports for the backfill scripts: the form the API accepts, every page, never a cut report."""
import sys
import urllib.parse
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "tools"))
from nhl_stats_rest import fetch_report_rows  # noqa: E402

asked = []


def nhl(size, cut=False):
    def fetch(url):
        query = dict(urllib.parse.parse_qsl(urllib.parse.urlparse(url).query))
        asked.append(query)
        start = int(query["start"])
        rows = [{"playerId": i} for i in range(size)][start:start + int(query["limit"])]
        return {"data": [] if cut and start else rows, "total": size}
    return fetch


def fails(fetch, text):
    try:
        fetch_report_rows(fetch, "skater", "summary", "20252026", 2)
    except RuntimeError as error:
        assert text in str(error), error
    else:
        raise AssertionError("must fail: " + text)


assert [r["playerId"] for r in fetch_report_rows(nhl(250), "skater", "summary", "20252026", 2)] == list(range(250))
assert [q["start"] for q in asked] == ["0", "100", "200"]
assert asked[0]["limit"] == "100"
assert asked[0]["sort"] == '[{"property":"playerId","direction":"ASC"}]'
assert asked[0]["cayenneExp"] == "gameTypeId=2 and seasonId<=20252026 and seasonId>=20252026"
asked.clear()
fetch_report_rows(nhl(100), "team", "penalties", "20252026", 3, is_game=True)
assert len(asked) == 1 and asked[0]["isGame"] == "true"
assert asked[0]["sort"] == '[{"property":"gameId","direction":"ASC"},{"property":"teamId","direction":"ASC"}]'
assert fetch_report_rows(nhl(0), "goalie", "summary", "20262027", 3) == [], "no playoffs yet: empty, not an error"
fails(nhl(250, cut=True), "incomplete, 100 rows of 250")
fails(lambda url: {"data": []}, "unexpected answer")
print("nhl stats rest reader passed")
