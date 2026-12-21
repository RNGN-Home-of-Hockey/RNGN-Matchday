# The app on the Moscow server (no VPN in Russia)

Since 2026-12 the Moscow server (ssh `hoh`) cannot reach `*.workers.dev`, so the door
`hoh.109-172-113-187.sslip.io` (`/etc/hoh-app/app.caddy`, a reverse proxy to the Worker) stops answering.
The fix is the one the tennis app uses (RNGN-Home-of-Hockey/BOLSHE-Live-Center `ops/server-copy/`): the same
Worker code runs on the server under `wrangler dev --local`, with its own copy of the D1 base.

| What | Where |
|---|---|
| the copy | `hoh-app-copy.service`, user `hohapp`, code `/opt/hoh-app-copy`, `127.0.0.1:8142` |
| its base | `/var/lib/hoh-app-copy/state/v3/d1/miniflare-D1DatabaseObject/*.sqlite` |
| settings and secrets | `/opt/hoh-app-copy/.dev.vars` (600), written by `devvars.py mode copy|main`; typed secrets in `/etc/hoh-app/secrets.env` (root, 600) |
| the schedule | `hoh-app-copy-tick.timer`, every minute: `tick.sh` fires the three crons of `wrangler.jsonc` by name |
| base from Cloudflare | `hoh-app-copy-sync.timer`, hourly at :37: `sync.sh` → `pull_d1.py` (SELECTs over `/d1/database/{id}/raw`, token "D1 Read" in `/etc/hoh-app/cloudflare.env`), checked, swapped in with one rename |
| backup | `hoh-app-copy-backup.timer`, 06:50 Moscow: `/var/backups/hoh-app-copy`, 14 kept |
| old bot after the switch | `hoh-app-copy-bot.service` (`bot_poll.py`, getUpdates → `POST /api/telegram`), off until the switch |
| public address | `https://hoh.winpro.media` (owner's domain, reg.ru; spares: `https://109.172.113.187`, `hoh.109-172-113-187.sslip.io`) — `/etc/hoh-app/app.caddy`, record in `deploy/app/app.caddy` |
| separate address | `hoh-copy.109-172-113-187.sslip.io` (`/etc/hoh-app/app-copy.caddy`) |

Deploy, both sides, from the repository root on the work PC: `bash ops/server-copy/deploy.sh`
(Cloudflare through the workflow `deploy-cloudflare.yml`, then the same commit to the server, its migrations, a
restart and a health check). First install on a clean server: unpack the code into `/opt/hoh-app-copy`, then
`bash /opt/hoh-app-copy/ops/server-copy/setup.sh`.

## Two switches in the code (`cloudflare-worker/src/server-copy-mode.js`)

- `SPARE_MODE=1`: no schedule, and the Telegram bots (webhook, polling, menu button) are left alone. For Cloudflare
  after the switch, or its cron would keep polling the product bot and setting the old bot's webhook.
- `TELEGRAM_LEGACY_POLLING=1`: the app never sets the old bot's webhook (the server reads that bot with getUpdates).

Both are off unless set, so Cloudflare behaves as before.

The checks of `deploy-cloudflare.yml` read `SPARE_MODE` from `wrangler.jsonc`: on the spare they expect idle bots and no
schedule, on the main one live bots (test: `tests/validate_deploy_cloudflare_roles.mjs`).

## Modes of the copy

`copy` (now): Cloudflare is the main one. The copy holds no bot, GitHub or VK token, `CLOUDFLARE_CRON_ENABLED=0`,
no notifications, no Winline sync: it shows the pages and sends nothing anywhere. Its writes are wiped by the
hourly sync.

`main` (after the owner's "yes"): the same switches Cloudflare has today, all secrets, `PUBLIC_BASE_URL` = the main
address. The sync timer is OFF from then on (it would wipe the server's new data); `/var/lib/hoh-app-copy/MAIN`
makes `sync.sh` refuse to run.

## The switch (only with the owner's "yes"; outside NHL games, i.e. not at night or in the Moscow morning)

1. The owner types the secrets on the server (hidden input, same values as on Cloudflare):
   `ssh -t hoh sudo python3 /opt/hoh-app-copy/ops/server-copy/devvars.py secrets`
2. Cloudflare becomes the spare: `SPARE_MODE: "1"` and `CLOUDFLARE_CRON_ENABLED: "0"` in `wrangler.jsonc` vars,
   merged to main (the workflow deploys it). From then on Cloudflare polls no bot and dispatches nothing.
3. On the server, one block:
   ```
   systemctl start hoh-app-copy-sync.service            # the last pull (wait for it to end)
   systemctl disable --now hoh-app-copy-sync.timer && touch /var/lib/hoh-app-copy/MAIN
   python3 /opt/hoh-app-copy/ops/server-copy/devvars.py mode main && systemctl restart hoh-app-copy
   systemctl enable --now hoh-app-copy-bot.service
   ```
4. Caddy: in `/etc/hoh-app/app.caddy` the `reverse_proxy https://hoh-nhl-daily-results.rngn.workers.dev {...}` block
   becomes `reverse_proxy 127.0.0.1:8142 { flush_interval -1; header_up CF-Connecting-IP {remote_host} }` (the Worker trusts that header for the clip-index push, so Caddy must set it to the real client) (keep the file as `app.caddy.bak-before-switch`),
   then `systemctl restart hoh-clips-caddy` (a second without every site of the server).

Back to Cloudflare: the `.bak` of `app.caddy` back + Caddy restart, `SPARE_MODE` off on Cloudflare,
`devvars.py mode copy` + restart on the server, `systemctl disable --now hoh-app-copy-bot`. The data written on the
server in between stays only on the server (the latest backup has it).

## Logins of the broadcast console

`/broadcast` opens with the e-mail and password of the hockey Break Screen (`hoh-pauza`, branch `nhl` of GotBall-Break-Screen):
`cloudflare-worker/src/broadcast-accounts.js` asks it about every login and session, nothing is stored here. People are added,
switched off and given a new password there, by its admins (`/account`); taken access closes the console within a minute.
While the Break Screen is down, people already signed in stay in for 12 hours, and the shared `BROADCAST_OPERATOR_KEY`
(«Войти по ключу») opens the console. `OPERATOR_ACCOUNTS_URL` points to another Break Screen (a local trial).

## VK broadcasts

The sync (cron `*/2`) needs `VK_REFRESH_TOKEN` and `VK_DEVICE_ID`. The server has its own VK login since 2026-12-18, not
the one of Cloudflare: VK gives a new refresh key with every renewal, so two copies must not share one. The renewed keys
live in the base (`data_core_meta`, `hoh_vk_oauth_*`), encrypted with `VK_REFRESH_TOKEN`: do not change it without a new login.

A new login: `sudo -u hohapp python3 /opt/hoh-app-copy/ops/server-copy/vk_login_link.py` on the server prints a one-time link.
Open it and log in with an account that sees Home of Hockey: the page (on the Cloudflare address, the only one VK app 54776626
accepts) hands the keys straight to hoh.winpro.media. Nothing is copied by hand, no restart. `VK_REFRESH_TOKEN` in `.dev.vars`
must stay: the keys in the base are encrypted with it.
A refresh key works once, so only one run renews it at a time (the lock `hoh_vk_oauth_lock_v1`): on 2026-12-19 many runs did it
together after a hang of the app, and VK closed the login.
The state of the sync: `last_sync` and `last_error` in `/api/telegram-center-v18/vk/status`.

## Hangs at night (2026-12-16 and 2026-12-19)

The server has one mirrored volume (`md2`: an Intel and a Crucial P2 drive), shared with the match recordings. Under hours of
recording the Crucial drive falls behind: on 2026-12-19 at 02:22-03:00 UTC it was 90-100% busy with 0.1-1 s per operation, while the
Intel one did the same writes mostly within 35 ms. The mirror waits for the slower drive, so `md2` took up to 10 s per operation (13 s later that morning), and
the app went silent for up to 14 minutes. On 14-19 December no request took over 20 s in any ten minutes where `md2`
answered within 0.1 s.

How to check: `sar -d -p -f /var/log/sysstat/saDD -s 01:00:00 -e 05:00:00 | grep -E 'nvme|md2'` (columns `await`, `%util`).

In this folder: `X_LOCAL_OBSERVABILITY=false` in `hoh-app-copy.service` stops wrangler's trace log, which wrote to the disk on
every request (`tests/validate_server_trace_log_off.mjs`). The app's own base still lives on the same volume, so this makes
hangs less likely but does not remove the cause: that is the drive.

## Known gaps at the switch

- Two GitHub workflows write straight into the Cloudflare base: `sync-nba-winline.yml` (every 10 min) and
  `sync-nhl-milestones.yml` (daily). After the switch their rows reach only Cloudflare, not the server.
- The repository's Refresh workflows change data files (salaries, pronunciations, YouTube list) and redeploy
  Cloudflare by themselves; the server gets them only with `deploy.sh`.
- `hoh-clip-push.service` pushes the clip index to workers.dev; the copy reads the clip index from the server itself.
