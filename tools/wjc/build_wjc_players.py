#!/usr/bin/env python3
"""МЧМ-2027: put the sources of state/wjc2027/ together, check them and write the base.

    python tools/wjc/build_wjc_players.py                                       players.json + the summary for the owner
    python tools/wjc/build_wjc_players.py --migration 0064_wjc2027_players_data.sql   the same + a migration with the data

The migration replaces everything of the tournament, so new data = one more migration with the next free number (never edit an applied one).
Sources: rosters.json, nhl.json (refresh_wjc_sources.py), teams.json (status of the rosters, by hand), bio.json (federations and leagues),
summaries.json, pronunciation.json; Russian names: ru_full_names.json (Sports.ru), then names_ru.txt.
A value no source has stays null. Nothing here goes to the network.
"""
from __future__ import annotations

import argparse
import json
import re
import sys
import unicodedata
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
STATE = ROOT / "state" / "wjc2027"
TOURNAMENT = "wjc2027"
SEASON_ID = "20262027"
POSITIONS = {"G", "D", "F"}
NHL_TEAMS = {
    "Anaheim Ducks": "ANA", "Boston Bruins": "BOS", "Buffalo Sabres": "BUF", "Calgary Flames": "CGY", "Carolina Hurricanes": "CAR", "Chicago Blackhawks": "CHI",
    "Colorado Avalanche": "COL", "Columbus Blue Jackets": "CBJ", "Dallas Stars": "DAL", "Detroit Red Wings": "DET", "Edmonton Oilers": "EDM", "Florida Panthers": "FLA",
    "Los Angeles Kings": "LAK", "Minnesota Wild": "MIN", "Montreal Canadiens": "MTL", "Nashville Predators": "NSH", "New Jersey Devils": "NJD", "New York Islanders": "NYI",
    "New York Rangers": "NYR", "Ottawa Senators": "OTT", "Philadelphia Flyers": "PHI", "Pittsburgh Penguins": "PIT", "San Jose Sharks": "SJS", "Seattle Kraken": "SEA",
    "St. Louis Blues": "STL", "Tampa Bay Lightning": "TBL", "Toronto Maple Leafs": "TOR", "Utah Mammoth": "UTA", "Vancouver Canucks": "VAN", "Vegas Golden Knights": "VGK",
    "Washington Capitals": "WSH", "Winnipeg Jets": "WPG",
}
STAT_KEYS = ("league", "team", "gp", "g", "a", "p", "pim", "plus_minus", "gaa", "sv_pct")
BIO_KEYS = ("birth_date", "birth_city", "birth_country", "height_cm", "weight_kg", "shoots")


# Wikipedia gives the rights of a club, but neither the NHL drafts nor its player base know the player: the profile stays without them.
RIGHTS_NOT_CONFIRMED = {"CZE|Jiri Kamas"}


def read(name: str) -> dict:
    return json.loads((STATE / name).read_text(encoding="utf-8"))


def slug(text: str) -> str:
    text = text.lower().translate(str.maketrans({"ø": "o", "ł": "l", "æ": "ae", "ß": "ss"}))
    text = "".join(c for c in unicodedata.normalize("NFKD", text) if not unicodedata.combining(c))
    return re.sub(r"[^a-z0-9]+", "-", text).strip("-")


def russian_names() -> dict[str, str]:
    lines = (ROOT / "tools" / "wjc" / "names_ru.txt").read_text(encoding="utf-8").splitlines()
    rows = [x.split("|") for x in lines if x.strip() and not x.startswith("#")]
    return {f"{t.strip()}|{en.strip()}": ru.strip() for t, en, ru in rows}


def build() -> tuple[list[dict], list[dict], list[str]]:
    rosters, nhl, teams = read("rosters.json"), read("nhl.json"), read("teams.json")
    bio, summaries, sounds = read("bio.json"), read("summaries.json"), read("pronunciation.json")
    names, sports = russian_names(), json.loads((ROOT / "ru_full_names.json").read_text(encoding="utf-8"))
    problems: list[str] = []
    out: list[dict] = []
    for code, rows in rosters["teams"].items():
        for r in rows:
            key = f"{code}|{r['name']}"
            n, b = nhl["players"].get(key) or {}, bio.get(key) or {}
            s, a = summaries.get(key) or {}, sounds.get(key) or {}
            known = sports.get(str(n.get("nhl_id")))
            ru = known or names.get(key)
            if not ru:
                problems.append(f"{key}: no Russian name, add it to names_ru.txt")
                continue
            # the league itself is closer to the player than the NHL feed only where the NHL has nothing
            season, from_nhl = (n["season"], True) if n.get("season") else (b.get("season") or [], False)
            season = [{k: x.get(k) for k in STAT_KEYS} for x in season if x.get("gp")]
            detail = n.get("position") or b.get("pos")
            row = {
                "player_id": f"{code.lower()}-{slug(b.get('name_en') or r['name'])}", "team": code, "name_en": b.get("name_en") or r["name"], "name_ru": ru,
                "name_ru_source": "sportsru" if known else "transcription", "number": r["no"] if r["no"] is not None else b.get("number"),
                "position": r["pos"], "position_detail": detail if r["pos"] == "F" and detail in ("C", "L", "R") else None,
                **{k: n.get(k) or b.get(k) for k in BIO_KEYS},
                "club": r["club"], "league": league_of(code, r["club"], r["league"]), "nhl_id": n.get("nhl_id"), "nhl_rights": NHL_TEAMS.get(r["rights"]) if r["rights"] and key not in RIGHTS_NOT_CONFIRMED else None,
                **{f"draft_{k}": (n.get("draft") or {}).get(k) for k in ("year", "round", "overall", "team")},
                "draft_eligible": r["eligible"], "season_id": SEASON_ID if season else None, "season": season,
                "stats_source_url": (f"https://www.nhl.com/player/{n['nhl_id']}" if from_nhl else b.get("stats_url")) if season else None,
                "stats_as_of": (nhl["read_at"][:10] if from_nhl else b.get("read_on")) if season else None,
                "audio_url": a.get("audio_url"), "pronunciation_text": a.get("text"), "pronunciation_source_url": a.get("source_url"),
                "summary_ru": s.get("summary_ru"), "summary_source_name": s.get("source_name") if s.get("summary_ru") else None,
                "summary_source_url": s.get("source_url") if s.get("summary_ru") else None,
            }
            sources = [{"fields": "состав, номер, клуб", "name": "Википедия", "url": rosters["source"]}, {"fields": "состав", "name": teams[code]["source_name"], "url": teams[code]["source_url"]}]
            if n:
                sources.append({"fields": "анкета, драфт" + (", статистика" if season else ""), "name": "NHL.com", "url": f"https://www.nhl.com/player/{n['nhl_id']}"})
            if b.get("bio_url") and any(b.get(k) and not n.get(k) for k in BIO_KEYS):
                sources.append({"fields": "анкета", "name": re.sub(r"^www\.", "", b["bio_url"].split("/")[2]), "url": b["bio_url"]})
            if season and not from_nhl:
                sources.append({"fields": "статистика", "name": re.sub(r"^www\.", "", b["stats_url"].split("/")[2]), "url": b["stats_url"]})
            row["sources"] = sources
            out.append(row)
            problems += [f"{key}: {p}" for p in check(row)]
    twice = [k for k, n in Counter(p["player_id"] for p in out).items() if n > 1]
    problems += [f"{k}: the id is not unique" for k in twice]
    for code in rosters["teams"]:
        numbers = Counter(p["number"] for p in out if p["team"] == code and p["number"] is not None)
        problems += [f"{code}: number {k} is taken twice" for k, n in numbers.items() if n > 1]
    team_rows = [{"code": c, "checked_on": t.get("checked_on") or rosters["read_at"][:10], **{k: t.get(k) for k in
                  ("name_ru", "group_code", "roster_status", "roster_note_ru", "announced_on", "source_name", "source_url", "head_coach")}} for c, t in teams.items()]
    if set(teams) != set(rosters["teams"]):
        problems.append("teams.json and rosters.json have different teams")
    return team_rows, out, problems


def league_of(team: str, club: str | None, league: str | None) -> str | None:
    """Wikipedia calls the top leagues of both countries «Extraliga»: only Slovaks play in the Slovak one here."""
    if league == "Extraliga":
        return "Slovak Extraliga" if team == "SVK" and "Praha" not in (club or "") else "Czech Extraliga"
    return "Czech 1. liga" if league == "1. Liga" else league


def check(p: dict) -> list[str]:
    bad = []
    if p["position"] not in POSITIONS:
        bad.append("position")
    if p["birth_date"] and not re.fullmatch(r"20(0[7-9]|1[0-2])-\d\d-\d\d", p["birth_date"]):
        bad.append(f"born {p['birth_date']}: too old or not a date, a namesake?")
    if p["height_cm"] and not 160 <= p["height_cm"] <= 215:
        bad.append(f"height {p['height_cm']}")
    if p["weight_kg"] and not 55 <= p["weight_kg"] <= 125:
        bad.append(f"weight {p['weight_kg']}")
    if p["shoots"] and p["shoots"] not in ("L", "R"):
        bad.append(f"shoots {p['shoots']}")
    if re.search(r"[A-Za-zÀ-ž]", p["name_ru"]):
        bad.append("Latin letters in the Russian name")
    if p["draft_team"] and not p["nhl_rights"]:
        bad.append("drafted, but the roster gives no NHL rights")
    if p["nhl_rights"] and not p["draft_year"]:
        bad.append("NHL rights, but no draft found")
    if p["summary_ru"] and not (p["summary_source_url"] or "").startswith("https://"):
        bad.append("a summary without its source")
    if p["summary_ru"] and len(p["summary_ru"]) > 260:
        bad.append("the summary is too long")
    for x in p["season"]:
        if x["g"] is not None and x["a"] is not None and x["p"] != x["g"] + x["a"]:
            bad.append(f"points do not add up in {x['league']}")
        if x["sv_pct"] is not None and not 0.6 <= x["sv_pct"] <= 1:
            bad.append(f"sv_pct {x['sv_pct']}")
    return bad


def quote(v) -> str:
    if v is None:
        return "NULL"
    return str(v) if isinstance(v, (int, float)) else "'" + str(v).replace("'", "''") + "'"


def sql(teams: list[dict], players: list[dict], stamp: str) -> str:
    lines = [
        "-- Written by tools/wjc/build_wjc_players.py, do not edit. The teams and the players of МЧМ-2027; replaces all the data of the tournament.",
        f"DELETE FROM tournament_players WHERE tournament='{TOURNAMENT}';", f"DELETE FROM tournament_teams WHERE tournament='{TOURNAMENT}';",
    ]
    def insert(table: str, row: dict) -> str:
        row = {"tournament": TOURNAMENT, **row, "updated_at": stamp}
        return f"INSERT INTO {table}({','.join(row)}) VALUES({','.join(quote(v) for v in row.values())});"
    lines += [insert("tournament_teams", t) for t in teams]
    for p in players:
        row = {k: v for k, v in p.items() if k not in ("season", "sources")}
        row |= {"season_json": json.dumps(p["season"], ensure_ascii=False), "sources_json": json.dumps(p["sources"], ensure_ascii=False)}
        lines.append(insert("tournament_players", {k: v for k, v in row.items() if v is not None}))
    return "\n".join(lines) + "\n"


def summary(teams: list[dict], players: list[dict]) -> str:
    cols = [("игроков", lambda p: True), ("номер", lambda p: p["number"] is not None), ("дата рожд.", lambda p: p["birth_date"]), ("рост/вес", lambda p: p["height_cm"] and p["weight_kg"]),
            ("драфт", lambda p: p["draft_year"]), ("статистика", lambda p: p["season"]), ("произн.", lambda p: p["audio_url"] or p["pronunciation_text"]), ("характ.", lambda p: p["summary_ru"])]
    lines = ["| Сборная | Статус | " + " | ".join(c for c, _ in cols) + " |", "|---|---|" + "---|" * len(cols)]
    for t in teams:
        mine = [p for p in players if p["team"] == t["code"]]
        lines.append(f"| {t['name_ru']} | {'окончат.' if t['roster_status'] == 'final' else 'предварит.'} | " + " | ".join(str(sum(1 for p in mine if f(p))) for _, f in cols) + " |")
    lines.append("| Всего | | " + " | ".join(str(sum(1 for p in players if f(p))) for _, f in cols) + " |")
    return "\n".join(lines)


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--migration", help="file name in migrations/, e.g. 0064_wjc2027_players_data.sql")
    ap.add_argument("--allow", action="store_true", help="write although there are problems (they are printed)")
    args = ap.parse_args()
    sys.stdout.reconfigure(encoding="utf-8")
    teams, players, problems = build()
    print("\n".join(f"PROBLEM {p}" for p in problems))
    if problems and not args.allow:
        return 1
    stamp = read("rosters.json")["read_at"]
    (STATE / "players.json").write_text(json.dumps({"tournament": TOURNAMENT, "updated_at": stamp, "teams": teams, "players": players}, ensure_ascii=False, indent=1) + "\n", encoding="utf-8", newline="\n")
    if args.migration:
        if not re.fullmatch(r"\d{4}_[a-z0-9_]+\.sql", args.migration):
            raise SystemExit("bad migration name")
        (ROOT / "migrations" / args.migration).write_text(sql(teams, players, stamp), encoding="utf-8", newline="\n")
    print(summary(teams, players))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
