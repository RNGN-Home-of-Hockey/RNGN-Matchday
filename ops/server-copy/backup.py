#!/usr/bin/env python3
"""Daily copy of the hockey app's base on the Moscow server (hoh-app-copy-backup.timer, 06:50 Moscow time).

Uses SQLite's own backup, so it is safe while the app is running and writing. The copy is checked (integrity,
the core tables are not empty) before it is kept; a bad copy is deleted and the run fails. Keeps the last KEEP.

    backup.py /var/lib/hoh-app-copy/state /var/backups/hoh-app-copy

To restore: systemctl stop hoh-app-copy; gunzip a copy over the .sqlite file in
<state>/v3/d1/miniflare-D1DatabaseObject/ (remove its -wal and -shm); chown hohapp:hohapp; systemctl start hoh-app-copy.
"""
import datetime
import gzip
import pathlib
import shutil
import sqlite3
import sys

KEEP = 14
MINIMUM = {'teams': 32, 'players': 1000, 'games': 1000}


def main():
    state, out = pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2])
    folder = state / 'v3' / 'd1' / 'miniflare-D1DatabaseObject'
    sources = [f for f in folder.glob('*.sqlite') if f.name != 'metadata.sqlite']
    if len(sources) != 1:
        raise SystemExit(f'expected one database file in {folder}, found {len(sources)}')
    out.mkdir(parents=True, exist_ok=True)
    stamp = datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%d_%H%M')
    plain = out / f'hoh-data-core-{stamp}.sqlite'
    src = sqlite3.connect(f'file:{sources[0]}?mode=ro', uri=True)
    dst = sqlite3.connect(plain)
    try:
        src.backup(dst, pages=4096)
        check = dst.execute('PRAGMA quick_check').fetchone()[0]
        counts = {t: dst.execute(f'SELECT COUNT(*) FROM "{t}"').fetchone()[0] for t in MINIMUM}
    finally:
        dst.close()
        src.close()
    short = {t: c for t, c in counts.items() if c < MINIMUM[t]}
    if check != 'ok' or short:
        plain.unlink(missing_ok=True)
        raise SystemExit(f'backup refused: check={check} too few rows={short}')
    packed = plain.with_suffix('.sqlite.gz')
    with open(plain, 'rb') as a, gzip.open(packed, 'wb', compresslevel=6) as b:
        shutil.copyfileobj(a, b, 1 << 20)
    plain.unlink()
    copies = sorted(out.glob('hoh-data-core-*.sqlite.gz'))
    for old in copies[:-KEEP]:
        old.unlink()
    print(f'backup: {packed.name}, {packed.stat().st_size // 1048576} MB, {counts}, kept {min(len(copies), KEEP)}')


if __name__ == '__main__':
    main()
