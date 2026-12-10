#!/usr/bin/env python3
"""Read the whole Cloudflare D1 base hoh-data-core into a new SQLite file, table by table, with SELECTs only.

`wrangler d1 export` needs a token that may WRITE to D1; this needs only "D1 Read", so the token kept on the
server cannot change the main base. The schema comes from sqlite_master, the rows from the D1 `/raw` endpoint
in pages by rowid. The tables are read one after another, not in one snapshot: a row written between two reads
may be in one table and not yet in the other until the next run.

The new file is checked (integrity, the core tables are not empty) before this script ends; a bad file is
deleted and the run fails, so sync.sh never swaps a broken base in. Same recipe as the tennis copy
(RNGN-Home-of-Hockey/BOLSHE-Live-Center ops/server-copy/pull_d1.py).

    pull_d1.py /var/lib/hoh-app-copy/d1.new.sqlite     (CLOUDFLARE_API_TOKEN, CLOUDFLARE_ACCOUNT_ID in env)
"""
import json
import os
import pathlib
import sqlite3
import sys
import time
import urllib.error
import urllib.request

DATABASE = 'bc570e12-3416-453b-ad31-42a27612379a'   # hoh-data-core (wrangler.jsonc)
PAGE = 2000
SKIP = ('_cf_', 'sqlite_')
# the base is refused when one of these has fewer rows (2026-12-10: 32 teams, ~2.7k players, ~6.6k games)
MINIMUM = {'teams': 32, 'players': 1000, 'games': 1000, 'd1_migrations': 50}


def ask(sql, params=()):
    url = (f"https://api.cloudflare.com/client/v4/accounts/{os.environ['CLOUDFLARE_ACCOUNT_ID']}"
           f'/d1/database/{DATABASE}/raw')
    body = json.dumps({'sql': sql, 'params': list(params)}).encode()
    last = None
    for attempt in range(5):
        req = urllib.request.Request(url, data=body, headers={
            'Authorization': f"Bearer {os.environ['CLOUDFLARE_API_TOKEN']}",
            'Content-Type': 'application/json',
        })
        try:
            with urllib.request.urlopen(req, timeout=90) as res:
                data = json.load(res)
            if data.get('success'):
                found = data['result'][0]['results']
                return found.get('columns', []), found.get('rows', [])
            last = data.get('errors')
        except urllib.error.HTTPError as e:
            last = f'HTTP {e.code}: {e.read()[:200]!r}'
            if e.code in (401, 403):
                break
        except (urllib.error.URLError, TimeoutError, ConnectionError, json.JSONDecodeError) as e:
            last = repr(e)
        time.sleep(2 * (attempt + 1))
    raise RuntimeError(f'D1 refused: {last}')


def copy_table(db, name):
    quoted = '"' + name.replace('"', '""') + '"'
    after, total, page = None, 0, PAGE
    while True:
        where = '' if after is None else 'WHERE rowid > ?'
        args = () if after is None else (after,)
        try:
            columns, rows = ask(f'SELECT rowid AS __rid, * FROM {quoted} {where} ORDER BY rowid LIMIT {page}', args)
        except RuntimeError:
            if page <= 10:
                raise
            page = max(10, page // 4)     # a page of very long rows can be over the answer's size limit
            continue
        if not rows:
            return total
        names = ', '.join('"' + c.replace('"', '""') + '"' for c in columns[1:])
        marks = ', '.join('?' * (len(columns) - 1))
        db.executemany(f'INSERT INTO {quoted} ({names}) VALUES ({marks})', [r[1:] for r in rows])
        total += len(rows)
        after = rows[-1][0]
        if len(rows) < page:
            return total
        page = min(PAGE, page * 2)        # back up after a page of long rows


def main():
    out = pathlib.Path(sys.argv[1])
    out.unlink(missing_ok=True)
    started = time.time()
    _, schema = ask("SELECT type, name, sql FROM sqlite_master WHERE sql IS NOT NULL ORDER BY rowid")
    tables = [(n, s) for t, n, s in schema if t == 'table' and not n.startswith(SKIP)]
    others = [s for t, n, s in schema if t != 'table' and not n.startswith(SKIP)]
    db = sqlite3.connect(out)
    try:
        db.execute('PRAGMA synchronous = OFF')
        db.execute('PRAGMA journal_mode = MEMORY')
        db.execute('BEGIN')
        rows = 0
        for name, sql in tables:
            db.execute(sql)
            rows += copy_table(db, name)
        for sql in others:      # indexes, triggers and views after the rows: faster, and triggers do not fire
            db.execute(sql)
        db.execute('COMMIT')
        check = db.execute('PRAGMA quick_check').fetchone()[0]
        counts = {t: db.execute(f'SELECT COUNT(*) FROM "{t}"').fetchone()[0] for t in MINIMUM}
    finally:
        db.close()
    short = {t: c for t, c in counts.items() if c < MINIMUM[t]}
    if check != 'ok' or short:
        out.unlink(missing_ok=True)
        raise SystemExit(f'pull refused: check={check} too few rows={short}')
    print(f'pulled: {len(tables)} tables, {rows} rows, {out.stat().st_size // 1048576} MB, '
          f'{counts}, {int(time.time() - started)} s', flush=True)


if __name__ == '__main__':
    main()
