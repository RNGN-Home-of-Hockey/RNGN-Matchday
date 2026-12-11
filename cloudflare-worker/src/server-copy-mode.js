// Two places run this same code: the Worker on Cloudflare and its copy on the Moscow server
// (ops/server-copy/, hoh-app-copy.service). Only the MAIN one may run the schedule and talk to the Telegram bots,
// or the two would answer the same updates twice and take the webhook from each other.
//
// SPARE_MODE=1 (vars of the spare, see wrangler.jsonc): no schedule at all, and the bots' webhook, polling and
// menu button are left alone. The pages and the API still answer from this side's own base.
// TELEGRAM_LEGACY_POLLING=1 (.dev.vars on the server): the old bot (TELEGRAM_BOT_TOKEN) is read by
// ops/server-copy/bot_poll.py with getUpdates, because Telegram cannot reach the server; the Worker must then
// never set that bot's webhook (getUpdates and a webhook cannot live together).

function flag(value) {
  return ["1", "true", "yes", "on"].includes(String(value ?? "").trim().toLowerCase());
}

export function spareMode(env) {
  return flag(env?.SPARE_MODE);
}

export function legacyBotPolled(env) {
  return flag(env?.TELEGRAM_LEGACY_POLLING);
}
