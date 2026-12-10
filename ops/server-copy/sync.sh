#!/usr/bin/env bash
# Cloudflare -> the copy on this server: the whole D1 base hoh-data-core. Run by hoh-app-copy-sync.timer (hourly).
# While Cloudflare is the MAIN one the copy is overwritten by it every hour. After the switch (the server becomes
# the main one) this timer must be OFF, or it would wipe what the server wrote since the last run:
#   systemctl disable --now hoh-app-copy-sync.timer; touch /var/lib/hoh-app-copy/MAIN
#
# Needs /etc/hoh-app/cloudflare.env (root only, chmod 600):
#   CLOUDFLARE_API_TOKEN=...   a token with "D1 Read" for the account
#   CLOUDFLARE_ACCOUNT_ID=f7f0376bf1c44c4e3cef4a24adf1b66a
# Without that file the script says so and exits: nothing is synced.
set -euo pipefail

ENVF=/etc/hoh-app/cloudflare.env
APP=/opt/hoh-app-copy
DATA=/var/lib/hoh-app-copy
D1="$DATA/state/v3/d1/miniflare-D1DatabaseObject"
if [ ! -f "$ENVF" ]; then echo "no $ENVF: the sync is off"; exit 0; fi
if [ -f "$DATA/MAIN" ]; then echo "$DATA/MAIN exists: this copy is the main one now, the sync from Cloudflare is refused"; exit 1; fi
set -a; . "$ENVF"; set +a

# Read with SELECTs (api.cloudflare.com, reachable from here), not `wrangler d1 export`: that needs a write token.
# The copy keeps serving while the base is read and checked; it stops only for the swap (a rename, a second).
python3 "$APP/ops/server-copy/pull_d1.py" "$DATA/d1.new.sqlite"

mapfile -t found < <(find "$D1" -maxdepth 1 -name '*.sqlite' ! -name metadata.sqlite)
if [ "${#found[@]}" -ne 1 ]; then echo "expected one base file in $D1, found ${#found[@]}"; rm -f "$DATA/d1.new.sqlite"; exit 1; fi
target="${found[0]}"
chown hohapp:hohapp "$DATA/d1.new.sqlite"
systemctl stop hoh-app-copy
trap 'systemctl start hoh-app-copy' EXIT
rm -f "$target-wal" "$target-shm"
mv -f "$DATA/d1.new.sqlite" "$target"
trap - EXIT
systemctl start hoh-app-copy
date -u +%FT%TZ > "$DATA/last-sync"
echo "swapped in: $(basename "$target")"
