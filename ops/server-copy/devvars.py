#!/usr/bin/env python3
"""The copy's settings and secrets. Run on the server as root.

    devvars.py secrets [NAME ...]
                              the owner types the secrets one by one, hidden (Enter keeps the current value), all of them
                              or only the named ones; they go to /etc/hoh-app/secrets.env (root, chmod 600), NOT to the
                              running copy yet
    devvars.py mode copy      Cloudflare is the main one: the copy shows the pages, sends nothing, holds no bot token
    devvars.py mode main      the switch (only with the owner's "yes"): the copy becomes the main one
    devvars.py show           names and switches only, never the secret values

`mode` writes /opt/hoh-app-copy/.dev.vars (hohapp, chmod 600), which `wrangler dev` reads over the vars of
wrangler.jsonc; then: systemctl restart hoh-app-copy. The secrets are typed by the owner on the server:
    ssh -t hoh sudo python3 /opt/hoh-app-copy/ops/server-copy/devvars.py secrets
They never pass through a chat.

Why the bot tokens stay out of the copy until the switch: the app polls the product bot itself every minute,
so a copy holding TELEGRAM_CENTER_BOT_TOKEN would take the updates away from Cloudflare.
"""
import getpass
import os
import pathlib
import pwd
import sys

DEV_VARS = pathlib.Path(os.environ.get('DEV_VARS', '/opt/hoh-app-copy/.dev.vars'))
SECRETS_FILE = pathlib.Path(os.environ.get('SECRETS_FILE', '/etc/hoh-app/secrets.env'))
SECRETS = [   # the names `wrangler secret list` shows for hoh-nhl-daily-results (2026-12-10)
    'TELEGRAM_CENTER_BOT_TOKEN', 'TELEGRAM_BOT_TOKEN', 'TELEGRAM_WEBHOOK_VERIFY_SECRET', 'MANAGEMENT_API_SECRET',
    'GITHUB_DISPATCH_TOKEN', 'WINLINE_RELAY_TOKEN', 'VK_ACCESS_TOKEN', 'VK_REFRESH_TOKEN', 'VK_DEVICE_ID',
    'HOH_CLIPS_BASE', 'BROADCAST_OPERATOR_KEY',
    'COMMENTATORS_SHEET',   # the address of the tab with the schedule of the broadcasts (v55); the repository is public, so only here
]
# safe in the copy while Cloudflare is the main one: they send nothing by themselves
# (BROADCAST_OPERATOR_KEY: the broadcast desk's key since PR 70, which drops BROADCAST_OPERATOR_OPEN)
COPY_SECRETS = ['TELEGRAM_WEBHOOK_VERIFY_SECRET', 'MANAGEMENT_API_SECRET', 'WINLINE_RELAY_TOKEN', 'HOH_CLIPS_BASE',
                'BROADCAST_OPERATOR_KEY']
# Cloudflare main: the copy reads and shows; no GitHub dispatch, no Telegram, no Winline sync (wiped hourly anyway)
COPY = {
    'CLOUDFLARE_CRON_ENABLED': '0',
    'TELEGRAM_LIVE_NOTIFICATIONS_ENABLED': '0',
    'FAN_PREDICTIONS_DIGEST_ENABLED': '0',
    'WINLINE_FEED_SYNC_ENABLED': '0',
    'BACKFILL_CANARY_ENABLED': '0',
    'FULL_BACKFILL_ENABLED': '0',
    'TELEGRAM_LEGACY_POLLING': '1',
    'SPARE_MODE': '0',
    # the Winline relay of the same server, straight on its local port: a local reader needs no token. Through the public
    # door (winline-relay.…sslip.io, the code's default for Cloudflare) the relay answers 401 without WINLINE_RELAY_TOKEN,
    # and the server main had none: no Winline odds from 11.12 to 14.12.2026.
    'WINLINE_RELAY_URL': 'http://127.0.0.1:8140/banners/',
}
# the server main: the switches wrangler.jsonc has on Cloudflare today
MAIN = dict(COPY, **{
    'CLOUDFLARE_CRON_ENABLED': '1',
    'TELEGRAM_LIVE_NOTIFICATIONS_ENABLED': '1',
    'FAN_PREDICTIONS_DIGEST_ENABLED': '1',
    'WINLINE_FEED_SYNC_ENABLED': '1',
    'PUBLIC_BASE_URL': 'https://hoh.winpro.media',
})
NEEDED_FOR_MAIN = ['TELEGRAM_CENTER_BOT_TOKEN', 'TELEGRAM_BOT_TOKEN', 'TELEGRAM_WEBHOOK_VERIFY_SECRET',
                   'GITHUB_DISPATCH_TOKEN']
# the main one works without these, but a part of it stands still: said aloud, not refused
WARN_FOR_MAIN = {
    # both come from one VK login, see "VK broadcasts" in README.md (left empty at the switch: no new broadcasts
    # from 11.12 to 18.12.2026)
    'VK_REFRESH_TOKEN': 'no new VK broadcasts will appear on the site',
    'VK_DEVICE_ID': 'the VK key cannot be renewed, no new VK broadcasts will appear on the site',
}


def read(path):
    values = {}
    if path.exists():
        for line in path.read_text(encoding='utf-8').splitlines():
            if '=' in line and not line.lstrip().startswith('#'):
                key, value = line.split('=', 1)
                values[key.strip()] = value.strip()
    return values


def write(path, values, owner=None):
    tmp = path.with_name(path.name + '.new')
    fd = os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    with os.fdopen(fd, 'w', encoding='utf-8') as f:
        f.write('# written by ops/server-copy/devvars.py; secrets are typed on the server, never in a chat\n')
        for key in sorted(values):
            f.write(f'{key}={values[key]}\n')
    if owner:
        user = pwd.getpwnam(owner)
        os.chown(tmp, user.pw_uid, user.pw_gid)
    os.replace(tmp, path)


def main():
    what = sys.argv[1] if len(sys.argv) > 1 else 'show'
    secrets = read(SECRETS_FILE)
    if what == 'secrets':
        print('Secrets of hoh-nhl-daily-results, the same values as on Cloudflare. Input is hidden.')
        names = sys.argv[2:] or SECRETS
        unknown = [k for k in names if k not in SECRETS]
        if unknown:
            raise SystemExit(f'unknown names: {unknown}; known: {SECRETS}')
        for key in names:
            have = 'set' if secrets.get(key) else 'empty'
            typed = getpass.getpass(f'{key} [{have}, Enter keeps it]: ').strip()
            if typed:
                secrets[key] = typed
        SECRETS_FILE.parent.mkdir(parents=True, exist_ok=True)
        write(SECRETS_FILE, secrets)
        print(f'saved to {SECRETS_FILE}; the running copy is unchanged until `devvars.py mode ...`')
    elif what == 'mode':
        mode = sys.argv[2] if len(sys.argv) > 2 else ''
        if mode == 'copy':
            values = dict(COPY, **{k: secrets[k] for k in COPY_SECRETS if secrets.get(k)})
        elif mode == 'main':
            missing = [k for k in NEEDED_FOR_MAIN if not secrets.get(k)]
            if missing:
                raise SystemExit(f'type the secrets first (devvars.py secrets): missing {missing}')
            values = dict(MAIN, **{k: v for k, v in secrets.items() if v})
            for key, what_stops in WARN_FOR_MAIN.items():
                if not secrets.get(key):
                    print(f'WARNING: {key} is empty: {what_stops}')
        else:
            raise SystemExit('devvars.py mode copy | main')
        write(DEV_VARS, values, owner='hohapp')
        print(f'mode {mode} written to {DEV_VARS}; now: systemctl restart hoh-app-copy')
    elif what == 'show':
        for key, value in sorted(read(DEV_VARS).items()):
            print(f'{key}={"<set>" if key in SECRETS else value}')
        print('typed secrets:', ', '.join(k for k in SECRETS if secrets.get(k)) or 'none')
    else:
        raise SystemExit(__doc__)


if __name__ == '__main__':
    main()
