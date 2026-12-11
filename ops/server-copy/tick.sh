#!/usr/bin/env bash
# The schedule of wrangler.jsonc for the copy (workerd under `wrangler dev` does not fire it by itself).
# Run every minute by hoh-app-copy-tick.timer. Cloudflare fires each cron expression on its own and the Worker
# tells them apart by name (cloudflare-worker/src/worker-entry.js scheduled), so this does the same:
# "* * * * *" every minute, "*/2 * * * *" on even minutes, "*/5 * * * *" every fifth minute.
set -u
PORT="${PORT:-8142}"
minute=$((10#$(date -u +%M)))
fire() {
  curl -s -o /dev/null -m 55 -w "$1 -> %{http_code}\n" "http://127.0.0.1:$PORT/cdn-cgi/handler/scheduled?cron=$2" || echo "$1 -> no answer"
}
fire '* * * * *' '*+*+*+*+*' &
if [ $((minute % 2)) -eq 0 ]; then fire '*/2 * * * *' '*/2+*+*+*+*' & fi
if [ $((minute % 5)) -eq 0 ]; then fire '*/5 * * * *' '*/5+*+*+*+*' & fi
wait
