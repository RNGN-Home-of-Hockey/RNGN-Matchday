"""deploy/app/hoh-wjc-clips.py: which goals get a light copy and what goes to the app. No ffmpeg and no network here."""
import importlib.util
import json
import os
import pathlib
import tempfile

spec = importlib.util.spec_from_file_location("clips", pathlib.Path(__file__).parents[1] / "deploy/app/hoh-wjc-clips.py")
clips = importlib.util.module_from_spec(spec)
spec.loader.exec_module(clips)

with tempfile.TemporaryDirectory() as tmp:
    clips.SRC, clips.OUT = pathlib.Path(tmp, "src"), pathlib.Path(tmp, "out")
    assert clips.build(1000.0) == ([], 0), "an empty source is no error"
    game = clips.SRC / "20261226" / "swe-fin"
    (game / "_thumbs").mkdir(parents=True)
    goal = lambda n, **o: {"status": "PASS", "team": "SWE", "elapsed": 100 * n, "away_score": n, "home_score": 0, "file": f"g{n}.mp4", "duration": 40.5, **o}
    goals = [goal(1), goal(2), goal(3, status="WAIT"), goal(4, file="../../x.mp4"), goal(5, elapsed=None), goal(6)]
    for n in (1, 2, 3, 5, 6):
        (game / f"g{n}.mp4").write_bytes(b"cut")
        os.utime(game / f"g{n}.mp4", (500, 500))
    os.utime(game / "g6.mp4", (990, 990))  # still being written
    (game / "_thumbs" / "g1.jpg").write_bytes(b"jpg")
    (game / "manifest.json").write_text(json.dumps({"away": "SWE", "home": "FIN", "goals": goals}))
    made = []

    def make(src, dst):
        made.append(src.name)
        if src.name == "g2.mp4":
            return False  # ffmpeg failed: no file, so no video in the app
        dst.write_bytes(b"light")
        return True

    out, n = clips.build(1000.0, make)
    assert made == ["g1.mp4", "g2.mp4"] and n == 2
    assert [(c["teams"], c["team"], c["second"], c["day"]) for c in out] == [(["SWE", "FIN"], "SWE", 100, "20261226")]
    assert out[0]["score"] == [1, 0], "the score after the goal finds the clip when the times differ"
    assert out[0]["file"].startswith("20261226/swe-fin/g1.mp4?v=") and out[0]["poster"].startswith("20261226/swe-fin/g1.jpg?v=")
    listed = [goal(1, scorer="Adam Ek", assists=["Bo Dahl"], strength="PP"), goal(2, scorer="Carl Lind", status="REJECT"), goal(9, so_winner=True)]
    full = {"away": "SWE", "home": "FIN", "score": [2, 0], "protocol_complete": True, "goals": listed}
    (game / "manifest.json").write_text(json.dumps(full))
    sent = clips.games()
    assert [(g["score"], [(x["scorer"], x["second"], x["assists"], x["tag"]) for x in g["goals"]]) for g in sent] == [
        ([2, 0], [("Adam Ek", 100, ["Bo Dahl"], "PP"), ("Carl Lind", 200, [], None)])], "a goal without a clip has its scorer too"
    (game / "manifest.json").write_text(json.dumps({**full, "goals": [{**listed[0], "scorer": None}, listed[1]]}))
    assert clips.games() == [], "nobody is guessed"
    (game / "manifest.json").write_text(json.dumps({"away": "SWE", "home": "FIN", "goals": goals}))
    made.clear()
    clips.build(1000.0, make)
    assert made == ["g2.mp4"], "a ready copy is not made again"
    (game / "manifest.json").write_text('{"goals": [')
    assert clips.build(1000.0, make)[0] == [], "a half-written list is skipped"
print("wjc clips: ok")
