#!/usr/bin/env python3
"""The recorded names of the players of МЧМ from Elite Prospects, kept in our own files (the owner, 2026-12-28).

The same two public addresses as for the NHL (tools/build_center_player_pronunciations_from_eliteprospects.py): the search by name
and the folder of the recordings. The pages of the players answer 403 to a program, so they are not asked at all, and only the YEAR
of birth can be compared. A recording is taken only when exactly one person of that full name is in the search, with the year of
birth and the country of our roster. No birth date in our roster, two people of one name, no recording: no button.

  python tools/wjc/build_wjc_pronunciations.py --players players.json
players.json = [{player_id, team, name_en, birth_date, birth_country}]
"""
import argparse
import json
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import requests

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "tools"))
import build_center_player_pronunciations_from_eliteprospects as ep  # noqa: E402

COUNTRY = {"SWE": "Sweden", "FIN": "Finland", "USA": "USA", "SVK": "Slovakia", "GER": "Germany", "CZE": "Czechia", "CAN": "Canada",
           "SUI": "Switzerland", "LAT": "Latvia", "NOR": "Norway"}


def the_one(player, found):
    """The only person of this full name; None when there are two, or the year or the country is another one."""
    # the search answers with a broken letter in some Czech names: «Nestra\x9ail»
    same = [x for x in found if ep.compact_token(str(x.get("fullname") or "").replace("\x9a", "s").replace("\x9e", "z")) == ep.compact_token(player["name_en"])]
    year = str(player.get("birth_date") or "")[:4]
    if len(same) != 1 or not year or str(same[0].get("age")) != year:
        return None
    return same[0] if same[0].get("countryName") == COUNTRY[player["team"]] else None


def one(player):
    s = requests.Session()
    if not player.get("birth_date"):
        return player, "no birth date", None, None
    try:
        r = s.get(ep.EP_AUTOCOMPLETE, params={"q": player["name_en"]}, headers={**ep.HEADERS, "Accept": "application/json"}, timeout=20)
    except requests.RequestException:
        return player, "no answer", None, None
    if r.status_code != 200:
        return player, f"search {r.status_code}", None, None
    who = the_one(player, [x for x in r.json() if isinstance(x, dict)])
    if not who:
        return player, "not the only one or other data", None, None
    first, last = player["name_en"].split(" ", 1)
    # the whole name only: «august_nilsson» may be another man than August Jones Nilsson
    for slug in [x for x in ep.candidate_slugs(first, last) if ep.compact_token(x) == ep.compact_token(player["name_en"])]:
        url = f"{ep.EP_BASE}/{slug}.mp3"
        if ep.verified_url(url, s):
            return player, "ok", url, f"{ep.EP_ORIGIN}/player/{who['id']}/{who['slug']}"
    return player, "no recording", None, None


def main():
    a = argparse.ArgumentParser()
    a.add_argument("--players", required=True)
    a.add_argument("--audio-dir", default=str(ROOT / "cloudflare-worker/public/player-audio/wjc"))
    a.add_argument("--out", default=str(ROOT / "state/wjc_player_audio.json"))
    o = a.parse_args()
    players = json.loads(Path(o.players).read_text(encoding="utf-8"))
    kept, why = {}, {}
    with ThreadPoolExecutor(4) as pool:
        for player, note, url, page in pool.map(one, players):
            pid = player["player_id"]
            if url and not ep.download_audio(url, Path(o.audio_dir) / f"{pid}.mp3", requests.Session()):
                note, url = "download failed", None
            why.setdefault(note, []).append(pid)
            if url:
                kept[pid] = {"audio": f"/player-audio/wjc/{pid}.mp3", "source_url": url, "eliteprospects_url": page}
    Path(o.out).write_text(json.dumps(dict(sorted(kept.items())), ensure_ascii=False, indent=1) + "\n", encoding="utf-8", newline="\n")
    for note, ids in why.items():
        print(note, len(ids), " ".join(ids) if note not in ("no birth date", "no recording") else "")


if __name__ == "__main__":
    main()
