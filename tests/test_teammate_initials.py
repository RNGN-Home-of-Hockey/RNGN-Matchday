#!/usr/bin/env python3
"""Brothers on one team get a first-name initial in the result post.

"Б. Ткачак" / "М. Ткачак", "Д. Хьюз" / "Л. Хьюз"; namesakes on different
teams keep the plain surname.
"""
from datetime import datetime, timezone
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import nhl_single_result_bot as bot

BRADY, MATTHEW = 8480801, 8479314
JACK, LUKE, QUINN, CAMERON = 8481559, 8482684, 8480800, 8478888
BENNETT, STUTZLE, HISCHIER, KAPRIZOV = 9001, 9002, 9003, 9004

FULL_NAMES = {
    BRADY: "Брэди Ткачак",
    MATTHEW: "Мэттью Ткачак",
    JACK: "Джек Хьюз",
    LUKE: "Люк Хьюз",
    QUINN: "Куинн К. Хьюз",
    CAMERON: "Кэмерон Хьюз",
    BENNETT: "Сэм Беннетт",
    STUTZLE: "Тим Штютцле",
    HISCHIER: "Нико Хишир",
    KAPRIZOV: "Кирилл Капризов",
}
SHORT_NAMES = {pid: bot._sportsru_short_name(name) for pid, name in FULL_NAMES.items()}
TEAM_IDS = {"FLA": 13, "OTT": 9, "NJD": 1, "MIN": 30}


def pbp(home: str, away: str, rosters: dict, goals: list, shootout: list = ()) -> dict:
    spots = [
        {"teamId": TEAM_IDS[team], "playerId": pid, "firstName": {"default": "X"}, "lastName": {"default": str(pid)}}
        for team, pids in rosters.items()
        for pid in pids
    ]
    plays = []
    for period, time, h, a, scorer, assists in goals:
        det = {"scoringPlayerId": scorer, "homeScore": h, "awayScore": a}
        for idx, pid in enumerate(assists, start=1):
            det[f"assist{idx}PlayerId"] = pid
        plays.append({
            "typeDescKey": "goal",
            "periodDescriptor": {"number": period, "periodType": "REG" if period <= 3 else "OT"},
            "timeInPeriod": time,
            "details": det,
        })
    for scorer, h, a, winner in shootout:
        plays.append({
            "typeDescKey": "goal",
            "periodDescriptor": {"number": 5, "periodType": "SO"},
            "timeInPeriod": "00:00",
            "details": {"scoringPlayerId": scorer, "homeScore": h, "awayScore": a, "isGameWinningGoal": winner},
        })
    return {
        "homeTeam": {"id": TEAM_IDS[home], "abbrev": home},
        "awayTeam": {"id": TEAM_IDS[away], "abbrev": away},
        "rosterSpots": spots,
        "plays": plays,
    }


def render(game_pk: int, home: str, away: str, data: dict, hs: int, as_: int, so_winner=None) -> str:
    bot.http_get_json = lambda url, timeout=30: data
    bot.fetch_sportsru_goals = lambda h, a: ([], [], so_winner, "")
    meta = bot.GameMeta(
        gamePk=game_pk,
        gameDateUTC=datetime(2026, 12, 9, tzinfo=timezone.utc),
        state="OFF",
        home_tri=home,
        away_tri=away,
        home_score=hs,
        away_score=as_,
    )
    return bot.build_game_result_for_meta(meta, {}, dict(SHORT_NAMES))


def main() -> None:
    original = (bot.http_get_json, bot.fetch_sportsru_goals, bot.SPORTSRU_ON_DEMAND_ENABLED)
    bot.SPORTSRU_ON_DEMAND_ENABLED = False
    bot.SPORTSRU_FULL_NAMES.clear()
    bot.SPORTSRU_FULL_NAMES.update(FULL_NAMES)
    try:
        # 1. Both Tkachuks in Florida: every mention gets an initial, and their
        #    stat marks are no longer merged into one "Ткачак".
        text = render(1, "FLA", "OTT", pbp("FLA", "OTT", {"FLA": [BRADY, MATTHEW, BENNETT], "OTT": [STUTZLE]}, [
            (1, "05:12", 1, 0, BRADY, [MATTHEW, BENNETT]),
            (2, "11:40", 2, 0, MATTHEW, [BRADY]),
            (3, "02:03", 2, 1, STUTZLE, []),
            (3, "18:30", 3, 1, BRADY, [MATTHEW]),
        ]), 3, 1)
        print(text, end="\n\n")
        assert "1:0 – 05.12 Б. Ткачак (М. Ткачак, Беннетт)" in text, text
        assert "2:0 – 11.40 М. Ткачак (Б. Ткачак)" in text, text
        assert "2:1 – 02.03 Штютцле" in text, text
        assert "3:1 – 18.30 Б. Ткачак 🔥 (М. Ткачак)" in text, text

        # 2. Brady in Ottawa, Matthew in Florida: namesakes on different teams stay plain.
        text = render(2, "OTT", "FLA", pbp("OTT", "FLA", {"OTT": [BRADY, STUTZLE], "FLA": [MATTHEW, BENNETT]}, [
            (1, "07:00", 1, 0, BRADY, [STUTZLE]),
            (2, "09:15", 1, 1, MATTHEW, [BENNETT]),
        ]), 1, 1)
        assert "1:0 – 07.00 Ткачак (Штютцле)" in text, text
        # (The pre-existing per-surname 🔥 mark is out of scope here.)
        assert "1:1 – 09.15 Ткачак" in text, text
        assert "Б. Ткачак" not in text and "М. Ткачак" not in text, text

        # 3. Jack and Luke in New Jersey, Quinn in Minnesota. Luke has no goal of
        #    his own, yet Jack still gets the initial: both are in the match roster.
        text = render(3, "NJD", "MIN", pbp("NJD", "MIN", {"NJD": [JACK, LUKE, HISCHIER], "MIN": [QUINN, KAPRIZOV]}, [
            (1, "03:33", 1, 0, JACK, [HISCHIER]),
            (2, "14:01", 1, 1, QUINN, [KAPRIZOV]),
            (3, "19:59", 2, 1, HISCHIER, [JACK, LUKE]),
        ]), 2, 1)
        print(text, end="\n\n")
        assert "1:0 – 03.33 Д. Хьюз (Хишир)" in text, text
        assert "1:1 – 14.01 Хьюз (Капризов)" in text, text
        assert "2:1 – 19.59 Хишир (Д. Хьюз, Л. Хьюз)" in text, text

        # 4. Same initial on one team ("К." for Quinn and Cameron) -> full first name.
        labels = bot.teammate_initial_labels({QUINN: "MIN", CAMERON: "MIN", KAPRIZOV: "MIN"}, FULL_NAMES)
        assert labels == {QUINN: "Куинн Хьюз", CAMERON: "Кэмерон Хьюз"}, labels

        # 5. Shootout winner comes from Sports.ru without an id: use the labelled official name.
        text = render(4, "FLA", "OTT", pbp("FLA", "OTT", {"FLA": [BRADY, MATTHEW], "OTT": [STUTZLE]}, [
            (1, "05:00", 1, 0, BRADY, []),
            (2, "06:00", 1, 1, STUTZLE, []),
        ], shootout=[(MATTHEW, 1, 0, True)]), 2, 1, so_winner=bot.SRUShootoutWinner("Мэттью Ткачак"))
        assert "2:1 – М. Ткачак" in text, text

        # 6. The real Sports.ru name cache has both brothers' first names.
        real = bot.load_sportsru_full_names(str(ROOT / "ru_full_names.json"))
        labels = bot.teammate_initial_labels({BRADY: "FLA", MATTHEW: "FLA", JACK: "NJD", LUKE: "NJD"}, real)
        assert labels == {BRADY: "Б. Ткачак", MATTHEW: "М. Ткачак", JACK: "Д. Хьюз", LUKE: "Л. Хьюз"}, labels
        labels = bot.teammate_initial_labels({BRADY: "OTT", MATTHEW: "FLA"}, real)
        assert labels == {}, labels

        # 7. Roster map from play-by-play.
        roster = bot._roster_team_map(pbp("NJD", "MIN", {"NJD": [JACK], "MIN": [QUINN]}, []))
        assert roster == {JACK: "NJD", QUINN: "MIN"}, roster
    finally:
        bot.http_get_json, bot.fetch_sportsru_goals, bot.SPORTSRU_ON_DEMAND_ENABLED = original
        bot.SPORTSRU_FULL_NAMES.clear()

    print("TEAMMATE_INITIALS_OK")


if __name__ == "__main__":
    main()
