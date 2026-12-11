#!/usr/bin/env bash
# One command, both places: the committed code goes to Cloudflare and to the copy on the Moscow server.
# Run from the repository root on the work PC (Git Bash):   bash ops/server-copy/deploy.sh
#   - Cloudflare: the repository's own workflow deploy-cloudflare.yml (D1 migrations, team snapshots, wrangler
#     deploy, smoke). A push to main starts it by itself; this waits for that run of HEAD, or starts one.
#   - the server (ssh host `hoh`): the files of HEAD are unpacked into /opt/hoh-app-copy, the new D1 migrations
#     and the team snapshots are applied to the copy's base, hoh-app-copy restarts and its health is checked
#     (.dev.vars, node_modules and the base are left alone).
# Only committed and pushed main is sent, so the two sides run the same commit. SKIP_CF=1 or SKIP_SERVER=1 skips a
# side; ALLOW_BRANCH=1 sends the server a commit that is not origin/main (a test of the copy only, with SKIP_CF=1).
set -euo pipefail

if [ -n "$(git status --porcelain --untracked-files=no)" ]; then echo "Uncommitted changes: commit first (both sides get HEAD)."; exit 1; fi
head=$(git rev-parse HEAD)
git fetch -q origin main
if [ "$head" != "$(git rev-parse origin/main)" ] && [ -z "${ALLOW_BRANCH:-}" ]; then
  echo "HEAD is not origin/main: push to main first (or ALLOW_BRANCH=1 SKIP_CF=1 for a test of the copy)."; exit 1
fi

if [ -z "${SKIP_CF:-}" ]; then
  run=$(gh run list --workflow deploy-cloudflare.yml --commit "$head" --limit 1 --json databaseId --jq '.[0].databaseId' 2>/dev/null || true)
  if [ -z "$run" ]; then
    gh workflow run deploy-cloudflare.yml --ref main
    sleep 8
    run=$(gh run list --workflow deploy-cloudflare.yml --limit 1 --json databaseId --jq '.[0].databaseId')
  fi
  echo "Cloudflare: run $run"
  gh run watch "$run" --exit-status >/dev/null || { echo "Cloudflare deploy failed: the server is NOT updated."; exit 1; }
  echo "Cloudflare: deployed"
fi

if [ -z "${SKIP_SERVER:-}" ]; then
  # core.autocrlf=false: on Windows git archive would otherwise turn the scripts into CRLF
  git -c core.autocrlf=false archive HEAD | ssh -o BatchMode=yes hoh 'set -e
    APP=/opt/hoh-app-copy; DATA=/var/lib/hoh-app-copy
    before=$(sha256sum $APP/package.json 2>/dev/null | cut -c1-16 || true)
    # stopped while the files change: wrangler dev rebuilds on every file and would serve half a tree
    systemctl stop hoh-app-copy
    mkdir -p $APP && tar -x -C $APP && chown -R hohapp:hohapp $APP && chmod +x $APP/ops/server-copy/*.sh
    run() { sudo -u hohapp env HOME=$DATA PATH=/opt/node22/bin:/usr/bin:/bin CI=1 WRANGLER_SEND_METRICS=false sh -c "cd $APP && $1"; }
    [ "$before" = "$(sha256sum $APP/package.json | cut -c1-16)" ] || run "npm install --no-audit --no-fund --loglevel=error"
    run "node_modules/.bin/wrangler d1 migrations apply hoh-data-core --local --persist-to $DATA/state" | tail -2
    run "node_modules/.bin/wrangler d1 execute hoh-data-core --local --persist-to $DATA/state --file tools/refresh_team_current_snapshots.sql" >/dev/null
    install -m 644 $APP/ops/server-copy/systemd/hoh-app-copy*.service $APP/ops/server-copy/systemd/hoh-app-copy*.timer /etc/systemd/system/
    systemctl daemon-reload
    systemctl start hoh-app-copy
    for i in $(seq 1 30); do sleep 3; code=$(curl -s -o /dev/null -m 10 -w "%{http_code}" http://127.0.0.1:8142/api/telegram-app/bootstrap || true); [ "$code" = 200 ] && break; done
    echo "copy /api/telegram-app/bootstrap: $code"; [ "$code" = 200 ]'
fi
git log -1 --format='deployed %h %s'
