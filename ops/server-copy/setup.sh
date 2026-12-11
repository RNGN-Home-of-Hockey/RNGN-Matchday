#!/usr/bin/env bash
# One-time (and repeatable) setup of the hockey app's copy on the Moscow server. Run as root ON THE SERVER after
# deploy.sh has unpacked the code into /opt/hoh-app-copy:   bash /opt/hoh-app-copy/ops/server-copy/setup.sh
# It creates the user hohapp and its folders, installs wrangler, the base schema and the systemd units, and starts
# the copy on 127.0.0.1:8142 in the "copy" mode (sends nothing anywhere). It does NOT touch Caddy, the main
# address, Telegram or anything of other services: the Caddy file is only put next to the main one.
set -euo pipefail
APP=/opt/hoh-app-copy
DATA=/var/lib/hoh-app-copy
export PATH=/opt/node22/bin:$PATH

id hohapp >/dev/null 2>&1 || useradd --system --home-dir "$DATA" --shell /usr/sbin/nologin hohapp
install -d -o hohapp -g hohapp "$DATA" "$DATA/state"
install -d -m 700 /var/backups/hoh-app-copy
install -d /etc/hoh-app
chown -R hohapp:hohapp "$APP"
chmod +x "$APP"/ops/server-copy/*.sh

if [ ! -x "$APP/node_modules/.bin/wrangler" ]; then
  sudo -u hohapp env HOME="$DATA" PATH="$PATH" npm --prefix "$APP" install --no-audit --no-fund --loglevel=error
fi
[ -f "$APP/.dev.vars" ] || python3 "$APP/ops/server-copy/devvars.py" mode copy

# the schema, so the base file exists before the first sync swaps the full base in
sudo -u hohapp env HOME="$DATA" PATH="$PATH" CI=1 WRANGLER_SEND_METRICS=false sh -c \
  "cd $APP && node_modules/.bin/wrangler d1 migrations apply hoh-data-core --local --persist-to $DATA/state" | tail -3

install -m 644 "$APP"/ops/server-copy/systemd/hoh-app-copy*.service "$APP"/ops/server-copy/systemd/hoh-app-copy*.timer /etc/systemd/system/
[ -f /etc/hoh-app/app-copy.caddy ] || install -m 644 "$APP/deploy/app/app-copy.caddy" /etc/hoh-app/app-copy.caddy
systemctl daemon-reload
systemctl enable --now hoh-app-copy.service hoh-app-copy-tick.timer hoh-app-copy-backup.timer
if [ -f /etc/hoh-app/cloudflare.env ] && [ ! -f "$DATA/MAIN" ]; then systemctl enable --now hoh-app-copy-sync.timer; fi
sleep 15
curl -s -m 20 -o /dev/null -w "copy /api/telegram-app/bootstrap: %{http_code}\n" http://127.0.0.1:8142/api/telegram-app/bootstrap || true
