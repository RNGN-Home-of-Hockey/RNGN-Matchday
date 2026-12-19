#!/usr/bin/env python3
"""A one-time link for a new VK login of the sync (README.md, «VK broadcasts»). Run on the server:
    sudo -u hohapp python3 /opt/hoh-app-copy/ops/server-copy/vk_login_link.py [hours]
Whoever opens it logs in with VK; the keys go straight into this base, encrypted. Only the sha256 of the code is kept."""
import glob
import hashlib
import json
import secrets
import sqlite3
import sys
import time

STATE = '/var/lib/hoh-app-copy/state/v3/d1/**/*.sqlite'
PAGE = 'https://hoh-nhl-daily-results.rngn.workers.dev/vk-oauth'    # the only address VK app 54776626 accepts


def base():
    for path in glob.glob(STATE, recursive=True):
        db = sqlite3.connect(path, timeout=20)
        if db.execute("SELECT 1 FROM sqlite_master WHERE name='data_core_meta'").fetchone():
            return db
        db.close()
    sys.exit('the base of the copy was not found')


hours = float(sys.argv[1]) if len(sys.argv) > 1 else 12
code = secrets.token_urlsafe(24)
saved = {'hash': hashlib.sha256(code.encode()).hexdigest(),
         'exp': time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime(time.time() + hours * 3600))}
db = base()
with db:
    db.execute("INSERT INTO data_core_meta(meta_key,meta_value,updated_at) VALUES('hoh_vk_oauth_setup_code_v1',?,CURRENT_TIMESTAMP) "
               'ON CONFLICT(meta_key) DO UPDATE SET meta_value=excluded.meta_value,updated_at=CURRENT_TIMESTAMP', (json.dumps(saved),))
db.close()
print(f'{PAGE}?code={code}')
