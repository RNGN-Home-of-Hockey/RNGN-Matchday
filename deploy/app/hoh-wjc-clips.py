#!/usr/bin/env python3
"""The goals of МЧМ for the HOH app: light copies of the clips and the list of them (2026-12-28).

The highlights engine cuts every goal of our own broadcasts (RNGN-HoH-Highlights, hoh/wjc.py) into
  /opt/hoh-highlights/clips_wjc/<YYYYMMDD>/<aaa-bbb>/{manifest.json, <clip>.mp4 (~6 Mbit/s), _thumbs/<clip>.jpg}
This script only reads them. Next to them, in its own folder, it keeps what a phone needs:
  /var/lib/hoh-wjc-clips/<YYYYMMDD>/<aaa-bbb>/<clip>.{mp4,jpg}      served by Caddy at /wjc-clips/ (app.caddy)
and sends the app the list: which two teams, who scored, at which second of the game, which file. No secrets.
With it goes the whole list of goals of every finished game (games()): Wikipedia has the scores of some games for days
without the scorers, the engine has them from the page of the match, and a goal in the app belongs to its player.
Run every minute by hoh-wjc-clips.timer. The app takes the list only from this server's own address.
"""
import hashlib
import json
import os
import pathlib
import re
import subprocess
import sys
import time
import urllib.request

SRC = pathlib.Path(os.environ.get("WJC_CLIPS_SRC", "/opt/hoh-highlights/clips_wjc"))
OUT = pathlib.Path(os.environ.get("WJC_CLIPS_OUT", "/var/lib/hoh-wjc-clips"))
URL = os.environ.get("HOH_PUSH_URL", "http://127.0.0.1:8142/api/telegram-center-v44/clips")
PUSH_IP = os.environ.get("HOH_PUSH_IP", "").strip()
SETTLED_S = 60          # a file younger than this may still be written
PER_RUN = 12            # the server also cuts the NHL live: a few clips a minute are enough
RESEND_S = 30 * 60

DAY = re.compile(r"\d{8}")
GAME = re.compile(r"[a-z]{3}-[a-z]{3}")
CLIP = re.compile(r"[A-Za-z0-9_+-][A-Za-z0-9._+-]{0,118}\.mp4")


def encode(src, dst):
    tmp = dst.with_name(dst.stem + ".part.mp4")
    done = subprocess.run(["nice", "-n", "19", "ffmpeg", "-v", "error", "-y", "-threads", "4", "-i", str(src),
                           "-vf", "fps=30,scale=-2:720", "-c:v", "libx264", "-preset", "veryfast", "-crf", "24",
                           "-maxrate", "2400k", "-bufsize", "4800k", "-threads", "4", "-pix_fmt", "yuv420p",
                           "-c:a", "aac", "-b:a", "128k", "-movflags", "+faststart", str(tmp)],
                          capture_output=True, text=True, timeout=900)
    if done.returncode or not tmp.exists() or not tmp.stat().st_size:
        print("encode failed", src.name, done.stderr[-300:], file=sys.stderr)
        tmp.unlink(missing_ok=True)
        return False
    tmp.replace(dst)
    return True


def goals():
    """(day, game folder, manifest, goal) of every goal the engine has accepted."""
    for path in sorted(SRC.glob("*/*/manifest.json")):
        day, game = path.parent.parent.name, path.parent.name
        if not DAY.fullmatch(day) or not GAME.fullmatch(game):
            continue
        try:
            doc = json.loads(path.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            continue            # caught in the middle of a write: the next run reads it
        for goal in doc.get("goals") or []:
            if goal.get("status") == "PASS" and isinstance(goal.get("elapsed"), int) and CLIP.fullmatch(str(goal.get("file") or "")):
                yield day, game, doc, goal


def build(now, make=encode):
    clips, made = [], 0
    for day, game, doc, goal in goals():
        src = SRC / day / game / goal["file"]
        dst = OUT / day / game / goal["file"]
        thumb = src.parent / "_thumbs" / (src.stem + ".jpg")
        poster = dst.with_suffix(".jpg")
        try:
            cut = src.stat().st_mtime
        except OSError:
            continue
        if not dst.exists() or dst.stat().st_mtime < cut:
            if made < PER_RUN and now - cut >= SETTLED_S:
                dst.parent.mkdir(parents=True, exist_ok=True)
                made += 1
                make(src, dst)
        if not dst.exists():
            continue
        if thumb.exists() and (not poster.exists() or poster.stat().st_mtime < thumb.stat().st_mtime):
            poster.write_bytes(thumb.read_bytes())
        link = lambda f: f"{day}/{game}/{f.name}?v={int(f.stat().st_mtime)}"   # a clip that was cut anew gets a new address
        clips.append({"day": day, "teams": [doc.get("away"), doc.get("home")], "team": goal.get("team"), "second": goal["elapsed"],
                      "score": [goal.get("away_score"), goal.get("home_score")],     # after the goal, in the order of teams
                      "file": link(dst), "poster": link(poster) if poster.exists() else None, "duration": goal.get("duration")})
    return clips, made


def games():
    """The finished games whose every goal has a scorer: [{day, teams, score, goals: [{team, second, scorer, assists, tag}]}]."""
    out = []
    for path in sorted(SRC.glob("*/*/manifest.json")):
        day, game = path.parent.parent.name, path.parent.name
        try:
            doc = json.loads(path.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            continue
        listed = [g for g in doc.get("goals") or [] if not g.get("so_winner")]
        if not (DAY.fullmatch(day) and GAME.fullmatch(game) and doc.get("protocol_complete") and doc.get("score") and listed):
            continue
        if not all(g.get("scorer") and isinstance(g.get("elapsed"), int) for g in listed):
            continue            # read from the scoreboard alone: nobody is guessed
        out.append({"day": day, "teams": [doc.get("away"), doc.get("home")], "score": doc["score"],
                    "goals": [{"team": g.get("team"), "second": g["elapsed"], "scorer": g["scorer"], "assists": (g.get("assists") or [])[:2],
                               "tag": g.get("strength")} for g in listed]})
    return out


def push(clips, now, played=()):
    body = json.dumps({"clips": clips, "games": list(played)}).encode()
    digest, state = hashlib.sha256(body).hexdigest(), OUT / "last-push"
    try:
        if state.read_text() == digest and now - state.stat().st_mtime < RESEND_S:
            return True
    except OSError:
        pass
    request = urllib.request.Request(URL, data=body, method="POST", headers={
        "Content-Type": "application/json", **({"CF-Connecting-IP": PUSH_IP} if PUSH_IP else {})})
    try:
        with urllib.request.urlopen(request, timeout=25) as response:
            answer = json.loads(response.read() or b"{}")
    except Exception as error:  # the next run tries again
        print(f"push failed: {error}", file=sys.stderr)
        return False
    if not answer.get("ok"):
        print(f"push refused: {answer}", file=sys.stderr)
        return False
    state.write_text(digest)
    print(f"pushed {answer.get('clips')} clips")
    return True


def main():
    now = time.time()
    clips, made = build(now)
    # an empty folder (the engine moved, the disk is away) must not take the videos from the app
    if not clips:
        print("no clips")
        return 0
    if made:
        print(f"made {made} light copies")
    return 0 if push(clips, now, games()) else 1


if __name__ == "__main__":
    sys.exit(main())
