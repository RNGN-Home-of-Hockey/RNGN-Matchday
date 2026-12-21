#!/usr/bin/env python3
"""МЧМ-2027: read the rosters (Wikipedia, MediaWiki API) and the profiles of drafted players (NHL API) again.

    python tools/wjc/refresh_wjc_sources.py            writes state/wjc2027/rosters.json and nhl.json, prints what changed
    python tools/wjc/build_wjc_players.py --help       then builds the base

A 403 or 429 stops the script: no retries, no way around. teams.json (status, date, source of a roster) is edited by hand,
because only a person can tell a camp roster from the final one.
"""
from __future__ import annotations

import json
import re
import time
import unicodedata
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from pathlib import Path

import requests

ROOT = Path(__file__).resolve().parents[2]
STATE = ROOT / "state" / "wjc2027"
WIKI = "https://en.wikipedia.org/w/api.php"
PAGE = "2027_World_Junior_Ice_Hockey_Championships_rosters"
SEARCH = "https://search.d3.nhle.com/api/v1/search/player"
LANDING = "https://api-web.nhle.com/v1/player/{}/landing"
SEASON = 20262027
OLDEST = "2007-01-01"  # the players of the tournament are born in 2007 or later
CODES = {"CHE": "SUI"}
S = requests.Session()
S.headers["User-Agent"] = "hoh-roster-data/1.0"


def get(url: str, **params) -> dict | list:
    r = S.get(url, params=params, timeout=30)
    if r.status_code in (403, 429):
        raise SystemExit(f"STOP: {r.status_code} from {url}")
    r.raise_for_status()
    return r.json()


def ascii_key(text: str) -> str:
    text = text.lower().translate(str.maketrans({"ø": "o", "ł": "l", "æ": "ae"}))
    return re.sub("[^a-z]", "", "".join(c for c in unicodedata.normalize("NFKD", text) if not unicodedata.combining(c)))


def clean(s: str) -> str:
    s = re.sub(r"<ref[^>]*/>|<ref.*?</ref>", "", s, flags=re.S)
    s = re.sub(r"\{\{sortname\|([^|}]*)\|([^|}]*)[^}]*\}\}", r"\1 \2", s)
    s = re.sub(r"\[\[(?:[^\]|]*\|)?([^\]]*)\]\]", r"\1", s)
    return re.sub(r"\{\{[^}]*\}\}|'''?|<[^>]+>", "", s).strip()


def parse_rosters(text: str) -> dict[str, list[dict]]:
    parts = re.split(r"^=== *\{\{ihj\|([A-Z]{3})[^}]*\}\} *===", text, flags=re.M)
    out: dict[str, list[dict]] = {}
    for code, body in zip(parts[1::2], parts[2::2]):
        rows = []
        for chunk in re.split(r"^\|-.*$", body, flags=re.M)[1:]:
            cells: list[str] = []
            for line in chunk.split("\n"):
                if line.startswith("|}"):
                    break
                if line.startswith("|"):
                    cells += [re.sub(r"^ *(?:style|align|data-sort-value|class|scope)=.*?\|(?!\|)", "", c).strip() for c in line[1:].split("||")]
            if len(cells) < 5 or clean(cells[0]) not in ("G", "D", "F"):
                continue
            number, rights = clean(cells[1]), clean(cells[5]) if len(cells) > 5 else ""
            eligible = re.search(r"eligible \((\d{4})\)", rights)
            rows.append({
                "name": clean(cells[2]), "pos": clean(cells[0]), "no": int(number) if number.isdigit() else None,
                "club": clean(cells[3]) or None, "league": clean(cells[4]) or None,
                "rights": None if eligible or not rights else rights, "eligible": int(eligible[1]) if eligible else None,
            })
        out[CODES.get(code, code)] = rows
    return out


def loc(v) -> str | None:
    v = v.get("default") if isinstance(v, dict) else v
    if not v:
        return None
    try:  # some team names of the NHL feed are UTF-8 read as cp1252: "Ã„ssÃ¤t"
        return v.encode("cp1252").decode("utf-8") if "Ã" in v else v
    except UnicodeError:
        return v


def slim(d: dict) -> dict:
    season = []
    for x in d.get("seasonTotals") or []:
        if x.get("season") != SEASON or x.get("gameTypeId") != 2:
            continue
        row = {"league": x.get("leagueAbbrev"), "team": loc(x.get("teamName")), "gp": x.get("gamesPlayed")}
        if d.get("position") == "G":
            row |= {"gaa": x.get("goalsAgainstAvg"), "sv_pct": x.get("savePctg")}
        else:
            row |= {"g": x.get("goals"), "a": x.get("assists"), "p": x.get("points"), "pim": x.get("pim"), "plus_minus": x.get("plusMinus")}
        if row not in season:
            season.append(row)
    dd = d.get("draftDetails") or {}
    return {
        "nhl_id": d["playerId"], "name": f"{loc(d['firstName'])} {loc(d['lastName'])}", "position": d.get("position"),
        "birth_date": d.get("birthDate"), "birth_city": loc(d.get("birthCity")), "birth_country": d.get("birthCountry"),
        "height_cm": d.get("heightInCentimeters"), "weight_kg": d.get("weightInKilograms"), "shoots": d.get("shootsCatches"),
        "draft": {"year": dd["year"], "round": dd["round"], "overall": dd["overallPick"], "team": dd["teamAbbrev"]} if dd else None,
        "season": season,
    }


def find_nhl(key: str, player: dict) -> int | None:
    """A drafted player we do not know yet: the same surname, born 2007+, drafted. Anything but one match is left to a person."""
    last = ascii_key(player["name"].split()[-1])
    query = unicodedata.normalize("NFKD", player["name"].split()[-1]).encode("ascii", "ignore").decode()
    found = []
    for x in get(SEARCH, culture="en-us", limit=40, q=query):
        if ascii_key(x["name"].split()[-1]) != last or int(x["playerId"]) < 8484000:
            continue
        d = get(LANDING.format(x["playerId"]))
        if (d.get("birthDate") or "") >= OLDEST and ascii_key(loc(d["firstName"]))[:1] == ascii_key(player["name"])[:1]:
            found.append(d["playerId"])
    if len(found) != 1:
        print(f"CHECK BY HAND {key}: NHL candidates {found}")
        return None
    return found[0]


def main() -> int:
    STATE.mkdir(parents=True, exist_ok=True)
    now = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    read = lambda n: json.loads((STATE / n).read_text(encoding="utf-8")) if (STATE / n).exists() else {}
    old, old_nhl = read("rosters.json").get("teams", {}), read("nhl.json").get("players", {})
    page = get(WIKI, action="parse", page=PAGE, prop="wikitext|revid", format="json", formatversion=2)["parse"]
    teams = parse_rosters(page["wikitext"])
    if len(teams) != 10 or any(len(v) < 20 for v in teams.values()):
        raise SystemExit(f"the page does not look like ten rosters: { {k: len(v) for k, v in teams.items()} }")
    for code, rows in teams.items():
        a, b = {p["name"] for p in old.get(code, [])}, {p["name"] for p in rows}
        if a != b:
            print(f"{code}: {len(a)} -> {len(b)}; new {sorted(b - a)}; gone {sorted(a - b)}")
    keys = {f"{c}|{p['name']}": p for c, rows in teams.items() for p in rows}
    ids = {k: old_nhl[k]["nhl_id"] if k in old_nhl else find_nhl(k, p) for k, p in keys.items() if k in old_nhl or p["rights"]}

    def load(item):
        time.sleep(0.2)
        return item[0], slim(get(LANDING.format(item[1])))

    with ThreadPoolExecutor(4) as pool:
        players = dict(pool.map(load, [(k, v) for k, v in ids.items() if v]))
    dump = lambda n, v: (STATE / n).write_text(json.dumps(v, ensure_ascii=False, indent=1) + "\n", encoding="utf-8", newline="\n")
    dump("rosters.json", {"read_at": now, "source": f"https://en.wikipedia.org/wiki/{PAGE}", "revision": page["revid"], "teams": teams})
    dump("nhl.json", {"read_at": now, "source": "https://api-web.nhle.com/v1/player/<id>/landing", "season": SEASON, "players": players})
    print(f"players {len(keys)}, with an NHL profile {len(players)}, with stats of the season {sum(bool(p['season']) for p in players.values())}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
