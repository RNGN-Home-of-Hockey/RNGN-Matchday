#!/usr/bin/env python3
"""The OLD bot (TELEGRAM_BOT_TOKEN) for the copy on the Moscow server: read its updates with getUpdates and hand
each one to the app's own webhook handler (POST /api/telegram on 127.0.0.1) with the header Telegram would send.

Telegram cannot open a connection to this server, so a webhook here would time out; the server reaches
api.telegram.org, so the updates are pulled instead. The app's code is unchanged; TELEGRAM_LEGACY_POLLING=1 in
.dev.vars stops the app from setting the webhook back (cloudflare-worker/src/server-copy-mode.js).
The product bot (TELEGRAM_CENTER_BOT_TOKEN) needs nothing here: the app polls it itself every minute.

Only one reader per bot: start this (hoh-app-copy-bot.service) only on the switch, when Cloudflare has
SPARE_MODE=1 (or it would set the webhook back every 5 minutes). Secrets come from the app's .dev.vars.
"""
import hashlib
import json
import os
import pathlib
import sys
import time
import urllib.error
import urllib.request

APP_DIR = pathlib.Path(os.environ.get('APP_DIR', '/opt/hoh-app-copy'))
APP = os.environ.get('APP_LOCAL', 'http://127.0.0.1:8142') + '/api/telegram'
ALLOWED = ['message', 'channel_post', 'callback_query']      # index.js ensureLegacyTelegramWebhook


def dev_vars():
    values = {}
    for line in (APP_DIR / '.dev.vars').read_text(encoding='utf-8').splitlines():
        if '=' in line and not line.lstrip().startswith('#'):
            key, value = line.split('=', 1)
            values[key.strip()] = value.strip().strip('"')
    return values


VARS = dev_vars()
TOKEN = VARS['TELEGRAM_BOT_TOKEN']
SECRET = hashlib.sha256(VARS['TELEGRAM_WEBHOOK_VERIFY_SECRET'].encode()).hexdigest()  # index.js telegramWebhookDeliverySecret


def telegram(method, payload, timeout):
    req = urllib.request.Request(f'https://api.telegram.org/bot{TOKEN}/{method}', data=json.dumps(payload).encode(),
                                 headers={'Content-Type': 'application/json'})
    with urllib.request.urlopen(req, timeout=timeout) as res:
        return json.load(res)


def hand_over(update):
    body = json.dumps(update).encode()
    for attempt in range(5):
        req = urllib.request.Request(APP, data=body, headers={
            'Content-Type': 'application/json', 'X-Telegram-Bot-Api-Secret-Token': SECRET})
        try:
            with urllib.request.urlopen(req, timeout=30) as res:
                if res.status == 200:
                    return True
        except urllib.error.HTTPError as e:
            if e.code in (401, 403, 405, 503):   # the app refuses it for good: do not repeat
                print(f'update {update.get("update_id")}: the app answered {e.code}', flush=True)
                return False
        except (urllib.error.URLError, TimeoutError, ConnectionError):
            pass                                  # the app is restarting (the hourly sync, a deploy): wait, repeat
        time.sleep(3 * (attempt + 1))
    print(f'update {update.get("update_id")}: the app did not take it, dropped', flush=True)
    return False


def main():
    telegram('deleteWebhook', {'drop_pending_updates': False}, 30)
    print('reading updates of the old bot', flush=True)
    offset = None
    while True:
        try:
            got = telegram('getUpdates', {'timeout': 50, 'offset': offset, 'allowed_updates': ALLOWED}, 70)
        except urllib.error.HTTPError as e:
            # 409: a webhook is set or another reader runs. Say it (never the URL: it holds the token) and wait.
            print(f'Telegram answered {e.code}', flush=True)
            time.sleep(15)
            continue
        except (urllib.error.URLError, TimeoutError, ConnectionError, json.JSONDecodeError) as e:
            print(f'no answer from Telegram: {type(e).__name__}', flush=True)
            time.sleep(5)
            continue
        for update in got.get('result', []):
            hand_over(update)
            offset = update['update_id'] + 1


if __name__ == '__main__':
    try:
        main()
    except KeyboardInterrupt:
        sys.exit(0)
