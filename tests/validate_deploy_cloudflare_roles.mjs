// The post-deploy checks of deploy-cloudflare.yml must fit the role of Cloudflare (SPARE_MODE in wrangler.jsonc).
// Since the switch of 2026-12-11 Cloudflare is the spare: no bot setup, no polling, no cron. The checks still expected
// the main mode, so every deploy was red. Here the real scripts of the workflow run against a fake Cloudflare, and
// each role must accept its own healthy state and refuse the other one's.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8").replace(/\r/g, "");
const workflow = read(".github/workflows/deploy-cloudflare.yml");
const script = (step) => {
  const part = workflow.split("\n      - name: ").find((x) => x.startsWith(`${step}\n`));
  const body = /<<'JS'\n([\s\S]*?)\n {10}JS(?:\n|$)/.exec(part || "")?.[1];
  assert.ok(body, `script of the step "${step}" not found`);
  return body.replace(/^ {10}/gm, "");
};
const node = (code, options = {}) => spawnSync(process.execPath, ["--input-type=module"], { input: code, encoding: "utf8", timeout: 60000, ...options });

// 1. the role comes from wrangler.jsonc
const dir = mkdtempSync(join(tmpdir(), "hoh-role-"));
try {
  mkdirSync(join(dir, "cloudflare-worker/src"), { recursive: true });
  writeFileSync(join(dir, "package.json"), '{"type":"module"}');
  cpSync(new URL("../cloudflare-worker/src/server-copy-mode.js", import.meta.url), join(dir, "cloudflare-worker/src/server-copy-mode.js"));
  const config = read("wrangler.jsonc");
  const line = /^\s*"SPARE_MODE"\s*:\s*"[^"]*",?\n/m;
  const roleOf = (text) => {
    writeFileSync(join(dir, "wrangler.jsonc"), text);
    writeFileSync(join(dir, "env"), "");
    const run = node(script("Read the role of Cloudflare (main or spare)"), { cwd: dir, env: { ...process.env, GITHUB_ENV: join(dir, "env") } });
    assert.equal(run.status, 0, run.stderr);
    return readFileSync(join(dir, "env"), "utf8");
  };
  const base = config.replace(line, "");
  const withMode = (text) => base.replace(/("vars"\s*:\s*\{\n)/, `$1${text}\n`);
  assert.notEqual(withMode("x"), base, "vars block of wrangler.jsonc found");
  assert.equal(roleOf(withMode('    "SPARE_MODE": "1",')), "CLOUDFLARE_ROLE=spare\n");
  assert.equal(roleOf(withMode('    "SPARE_MODE": "0",')), "CLOUDFLARE_ROLE=main\n");
  assert.equal(roleOf(withMode('    // "SPARE_MODE": "1",')), "CLOUDFLARE_ROLE=main\n", "a commented line does not count");
  assert.equal(roleOf(base), "CLOUDFLARE_ROLE=main\n", "no switch means the strict main mode");
} finally {
  rmSync(dir, { recursive: true, force: true });
}

// 2. the checks themselves
const BASE = "https://hoh-nhl-daily-results.rngn.workers.dev";
const APP = "https://hoh.winpro.media/app?build=24.8.0";
const ago = (ms) => new Date(Date.now() - ms).toISOString();
const state = (spare) => ({
  center: {
    ok: !spare, runtime_marker: "telegram-center-2026-09-24-v24.2", center_token_configured: true, webhook_secret_configured: true,
    delivery_mode: "polling", bot: { ok: true, username: "HOH_NHL_Center_bot" }, webhook: { ok: true, url: "" },
    commands: { ok: true, items: [{ command: "menu" }] }, menu_button: { ok: true, value: { type: "web_app", web_app: { url: APP } } },
    mini_app_url: APP, menu_button_matches_build: true,
    delivery_setup: spare ? { ok: false, mode: "polling", error: "spare_mode" } : { ok: true, mode: "polling" },
    polling: { ok: true, polled_at: ago(spare ? 7 * 864e5 : 30e3) },
  },
  legacy: {
    ok: true, bot: { ok: true, username: "hoh_nhl_daily_results_bot" },
    webhook: { ok: true, url: spare ? "" : `${BASE}/api/telegram` },
    repair: spare ? { ok: true, skipped: "spare_mode" } : { ok: true },
  },
  live: { ok: true, cadence_target_seconds: 60, quote_max_age_seconds: 90, candidate_games: spare ? 17 : 1, healthy: !spare },
});
const notifications = { ok: true, engine: "center-v2", enabled: true, center_token_configured: true, delivery_shards: 5, max_sends_per_tick: 30, default_timezone: "Europe/Moscow", digest_catchup_hours: 4 };
const asset = "// .brand,.status{display:none t.textContent='Главное' reminder_only notify_pregame timezone_name telegram-center-notifications-v2/me"
  + " /telegram-app/game-follow.js?build=25.0.1 /telegram-app/preferences.js?build=25.0.1";

const CENTER = "Verify production Telegram Center";
const LIVE = "Verify player notification wave";
const LEGACY = "Repair and verify legacy Telegram bot";
const TICK = "Verify Telegram Center polling tick";
const check = (step, role, data) => {
  const answers = {
    "/api/telegram/center/status": data.center, "/api/telegram/legacy/status": data.legacy,
    "/api/winline/live/status": data.live, "/api/telegram-center-notifications-v2/status": notifications,
  };
  const prelude = `const A=${JSON.stringify(answers)};globalThis.fetch=async u=>{const a=A[new URL(u).pathname]||(new URL(u).hostname==='site.api.espn.com'?{}:null);`
    + `return new Response(a?JSON.stringify(a):${JSON.stringify(asset)},{status:200})};globalThis.setTimeout=f=>{queueMicrotask(f);return 0};\n`;
  const env = { ...process.env, CLOUDFLARE_ROLE: role };
  if (!role) delete env.CLOUDFLARE_ROLE;
  return node(prelude + script(step), { env });
};
const passes = (step, role, data, why) => { const run = check(step, role, data); assert.equal(run.status, 0, `${why}: ${step}\n${run.stderr}`); };
const fails = (step, role, data, message, why) => {
  const run = check(step, role, data);
  assert.notEqual(run.status, 0, `${why}: ${step} must fail`);
  assert.match(run.stderr, message, why);
};
const broken = (spare, change) => { const data = state(spare); change(data); return data; };

for (const step of [CENTER, LIVE, LEGACY, TICK]) {
  passes(step, "main", state(false), "healthy main");
  passes(step, "spare", state(true), "healthy spare");
}
const refusal = { [CENTER]: /Telegram Center unhealthy/, [LIVE]: /Winline live feed is stale/, [LEGACY]: /webhook unhealthy/, [TICK]: /did not produce a fresh tick/ };
for (const step of [CENTER, LIVE, LEGACY, TICK]) {
  fails(step, "main", state(true), refusal[step], "the main mode refuses an idle Cloudflare");
  fails(step, "", state(true), refusal[step], "no role means the main mode");
}
fails(CENTER, "spare", state(false), /Telegram Center unhealthy/, "a spare that sets the bot up");
fails(LEGACY, "spare", state(false), /webhook unhealthy/, "a spare that took the webhook of the old bot");
fails(TICK, "spare", state(false), /still polls/, "a spare that polls the bot");

// the spare forgives only its own reason
fails(CENTER, "spare", broken(true, (d) => { d.center.delivery_setup.error = "telegram_set_webhook_failed"; }), /unhealthy/, "another setup error");
fails(CENTER, "spare", broken(true, (d) => { d.center.bot = { ok: false }; }), /bot unavailable/, "a dead bot token");
fails(CENTER, "spare", broken(true, (d) => { d.center.webhook.url = `${BASE}/telegram/center`; }), /webhook was not disabled/, "a webhook on the product bot");
// a new build: the server, updated after Cloudflare, has not moved the button yet. Red here would stop deploy.sh for good
const oldButton = (d) => { d.center.menu_button.value.web_app.url = "https://hoh.winpro.media/app?build=24.7.0"; d.center.menu_button_matches_build = false; };
passes(CENTER, "spare", broken(true, oldButton), "the button still opens the previous build");
fails(CENTER, "main", broken(false, oldButton), /not on exact current build/, "the main mode sets the button itself");
fails(CENTER, "spare", broken(true, (d) => { d.center.mini_app_url = "https://hoh.winpro.media/app?build=24.7.0"; }), /menu build contract/, "a spare with the old address");
fails(CENTER, "spare", broken(true, (d) => { d.center.menu_button = { ok: false }; }), /menu button missing/, "no menu button at all");
fails(LIVE, "spare", broken(true, (d) => { d.live.ok = false; }), /live status unhealthy/, "a broken live status");

console.log("DEPLOY_CLOUDFLARE_ROLES_OK");
