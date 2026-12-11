// Links from the bot's messages into the app: "/start <link>" (webhook and polling), the button under a notification about a match
// or a goal, the button of the morning digest. Every link the bot can put on a button is one the app (the v38 layer) opens.
import assert from "node:assert/strict";
import fs from "node:fs";
import { createHash } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { JSDOM } from "jsdom";
import { appLink, withAppLink, startLink, appKeyboard, matchKeyboard } from "../cloudflare-worker/src/telegram-center-app-links.js";
import { handleTelegramCenterV38, SCRIPT_PATH } from "../cloudflare-worker/src/telegram-center-v38-native.js";
import { handleTelegramProductBotRequest, pollTelegramCenterUpdates } from "../cloudflare-worker/src/telegram-product-bot.js";
import { runCenterNotificationTick } from "../cloudflare-worker/src/telegram-center-notification-engine.js";

const DOOR = "https://hoh.109-172-113-187.sslip.io";
const APP = `${DOOR}/telegram-app-v24`;

// ---- 1) the links ----------------------------------------------------------------------------------------------------------------
const GOOD = {
  match_2026020511: "match_2026020511", game_2026020511: "match_2026020511", goals_2026020511: "goals_2026020511", goal_2026020511: "goals_2026020511",
  player_8478864: "player_8478864", team_njd: "team_NJD", news_17: "news_17", predict: "predict", predictions: "predict", me: "me", tab_teams: "tab_teams", TAB_Players: "tab_players",
};
for (const [raw, want] of Object.entries(GOOD)) assert.equal(appLink(raw), want, raw);
const BAD = ["", null, undefined, "match_", "match_abc", "player_1", "team_12", "tab_nope", "login_abcdef", "match_1;alert(1)", "<script>", "a b", "x".repeat(65)];
for (const bad of BAD) assert.equal(appLink(bad), "", `ignored: ${bad}`);
assert.equal(appLink("predict_1"), "", "the bot is stricter than the app here");

assert.equal(withAppLink(`${APP}?build=24.8.0`, "match_2026020511"), `${APP}?build=24.8.0&go=match_2026020511`, "the build stays in the address");
assert.equal(withAppLink(APP, "predict"), `${APP}?go=predict`);
assert.equal(withAppLink(`${APP}?build=24.8.0`, "login_abc"), `${APP}?build=24.8.0`, "no link, the address is untouched");
assert.equal(withAppLink(`${APP}?go=me`, "team_njd"), `${APP}?go=team_NJD`, "one link, not two");
assert.equal(withAppLink("not an address", "predict"), "not an address");

assert.equal(startLink("/start match_2026020511"), "match_2026020511");
assert.equal(startLink("/start@HOH_NHL_Center_bot team_njd"), "team_NJD");
for (const text of ["/start", "/start ", "/start login_abcdefghijklmnopqrstuvwx", "/start a b", "/menu match_2026020511", "start match_2026020511", ""]) assert.equal(startLink(text), "", text);

assert.deepEqual(appKeyboard({}, "Открыть", "me"), { inline_keyboard: [[{ text: "Открыть", web_app: { url: `${APP}?go=me` } }]] });
assert.equal(appKeyboard({}, "Открыть", "nope"), null);
assert.equal(appKeyboard({ TELEGRAM_MINI_APP_URL: "https://app.test/a" }, "x", "me").inline_keyboard[0][0].web_app.url, "https://app.test/a?go=me", "the configured address wins");
assert.equal(matchKeyboard({}, 2026020511, "goal").inline_keyboard[0][0].web_app.url, `${APP}?go=goals_2026020511`);
assert.equal(matchKeyboard({}, 2026020511, "final").inline_keyboard[0][0].web_app.url, `${APP}?go=match_2026020511`);
assert.equal(matchKeyboard({}, 0, "goal"), null);
assert.equal(matchKeyboard({}, "abc", "final"), null);

// ---- 2) the app opens every link the bot can send --------------------------------------------------------------------------------
{
  const script = await (await handleTelegramCenterV38(new Request(`https://x.test${SCRIPT_PATH}`), {}, SCRIPT_PATH)).text();
  const dom = new JSDOM('<!doctype html><html><body><nav id="tabs"></nav><main id="view"></main></body></html>', { url: "https://x.test/telegram-app-v24", runScripts: "outside-only" });
  dom.window.HOHV15 = { state: {}, currentTab: () => "games" };
  dom.window.eval(script);
  for (const link of new Set(Object.values(GOOD))) assert.ok(dom.window.HOHV38.parse(link), `the app understands ${link}`);
  for (const bad of BAD) assert.equal(dom.window.HOHV38.parse(bad), null, `the app ignores ${bad}`);
  dom.window.close();
}

// ---- 3) /start <link>: the same answer in the webhook and in the polling -------------------------------------------------------
{
  const sha = (v) => createHash("sha256").update(String(v)).digest("hex");
  const MIG = new URL("../migrations/", import.meta.url);
  const migration = (file) => fs.readFileSync(new URL(file, MIG), "utf8");
  const createOf = (file, table) => migration(file).match(new RegExp(`CREATE TABLE IF NOT EXISTS ${table} \\(([\\s\\S]*?)\\n\\);`))[0];
  const raw = new DatabaseSync(":memory:");
  for (const t of ["teams", "games", "telegram_users"]) raw.exec(createOf("0001_hoh_data_core.sql", t));
  raw.exec(createOf("0010_data_core_meta.sql", "data_core_meta"));
  raw.exec(migration("0056_web_login.sql"));
  const stmt = (sql, args = []) => ({
    bind: (...a) => stmt(sql, a),
    all: async () => ({ results: raw.prepare(sql).all(...args).map((x) => ({ ...x })) }),
    first: async () => { const x = raw.prepare(sql).get(...args); return x ? { ...x } : null; },
    run: async () => { const r = raw.prepare(sql).run(...args); return { meta: { changes: Number(r.changes) } }; },
  });
  const env = { DB: { prepare: (sql) => stmt(sql), batch: async (l) => { for (const s of l) await s.run(); return []; } }, TELEGRAM_CENTER_BOT_TOKEN: "123456:TEST-BOT-TOKEN", TELEGRAM_WEBHOOK_VERIFY_SECRET: "webhook-secret", TELEGRAM_CENTER_DELIVERY_MODE: "polling" };
  const bot = [];
  let pendingUpdates = [];
  const realFetch = globalThis.fetch, realLog = console.log;
  console.log = () => {};
  globalThis.fetch = async (url, opts = {}) => {
    const m = /api\.telegram\.org\/bot[^/]+\/(\w+)/.exec(String(url));
    if (!m) throw new Error(`unexpected fetch ${url}`);
    const body = opts.body ? JSON.parse(opts.body) : {};
    bot.push({ method: m[1], body });
    if (m[1] === "getUpdates") { const result = pendingUpdates; pendingUpdates = []; return new Response(JSON.stringify({ ok: true, result })); }
    if (m[1] === "getChatMenuButton") return new Response(JSON.stringify({ ok: true, result: { type: "web_app", text: "Center", web_app: { url: `${APP}?build=24.8.0` } } }));
    if (m[1] === "getWebhookInfo") return new Response(JSON.stringify({ ok: true, result: { url: "" } }));
    return new Response(JSON.stringify({ ok: true, result: true }));
  };
  let updateId = 2000;
  const message = (text) => ({ update_id: ++updateId, message: { message_id: updateId, from: { id: 777, is_bot: false, first_name: "Иван" }, chat: { id: 777, type: "private" }, date: 1, text } });
  const viaPolling = async (update) => { pendingUpdates = [update]; const r = await pollTelegramCenterUpdates(env); assert.equal(r.ok, true, JSON.stringify(r)); };
  const viaWebhook = async (update) => {
    const res = await handleTelegramProductBotRequest(new Request("https://x.test/api/telegram/center", { method: "POST", headers: { "Content-Type": "application/json", "x-telegram-bot-api-secret-token": sha("webhook-secret") }, body: JSON.stringify(update) }), env, "/api/telegram/center");
    assert.equal(res.status, 200);
  };
  const lastButton = () => bot.filter((x) => x.method === "sendMessage").at(-1)?.body?.reply_markup?.inline_keyboard?.[0]?.[0];
  try {
    for (const [name, via] of [["webhook", viaWebhook], ["polling", viaPolling]]) {
      await via(message("/start match_2026020511"));
      assert.equal(lastButton().web_app.url, `${APP}?build=24.8.0&go=match_2026020511`, `${name}: the button opens the match`);
      assert.equal(lastButton().text, "🏒 Открыть HOH NHL Center");
      await via(message("/start team_njd"));
      assert.equal(lastButton().web_app.url, `${APP}?build=24.8.0&go=team_NJD`, name);
      await via(message("/start predict"));
      assert.equal(lastButton().web_app.url, `${APP}?build=24.8.0&go=predict`, name);
      for (const plain of ["/start", "/start something_else", "/start match_1;x", "/menu", "/app"]) {
        await via(message(plain));
        assert.equal(lastButton().web_app.url, `${APP}?build=24.8.0`, `${name}: ${plain} opens the app as before`);
      }
    }
    // the menu button of the bot is never given a link
    for (const call of bot.filter((x) => x.method === "setChatMenuButton")) assert.equal(call.body.menu_button?.web_app?.url, `${APP}?build=24.8.0`);
  } finally { globalThis.fetch = realFetch; console.log = realLog; }
}

// ---- 4) notifications about a match carry the button; a refused button never costs the message ---------------------------------
{
  const USER = 100, GAME = 2026020102, LIVE_GAME = 2026020103;
  const subs = [
    { subscription_id: 3, telegram_user_id: USER, subject_type: "game", subject_key: String(GAME), notify_pregame: 1, notify_start: 0, notify_goal: 0, notify_assist: 0, notify_point: 0, notify_period_end: 0, notify_final: 0, max_pushes_per_day: 12 },
    { subscription_id: 4, telegram_user_id: USER, subject_type: "team", subject_key: "BOS", notify_pregame: 0, notify_start: 1, notify_goal: 1, notify_assist: 0, notify_point: 0, notify_period_end: 0, notify_final: 0, max_pushes_per_day: 12 },
  ];
  const makeDb = () => {
    const state = { cursor: null, log: [] };
    const statement = (sql, args = []) => ({
      bind: (...a) => statement(sql, a),
      all: async () => ({ results: sql.includes("FROM subscriptions s JOIN telegram_users u") ? subs : [] }),
      first: async () => (sql.includes("FROM live_notification_cursors") ? state.cursor : null),
      run: async () => { if (sql.includes("INTO notification_log")) state.log.push(args[0]); return { meta: { changes: 1 } }; },
    });
    return { state, prepare: (sql) => statement(sql) };
  };
  const schedule = { games: [
    { id: GAME, gameDate: "2026-10-10", startTimeUTC: "2026-10-10T20:15:00Z", gameState: "FUT", homeTeam: { id: 10, abbrev: "TOR", score: 0 }, awayTeam: { id: 8, abbrev: "MTL", score: 0 } },
    { id: LIVE_GAME, gameDate: "2026-10-10", startTimeUTC: "2026-10-10T19:00:00Z", gameState: "LIVE", homeTeam: { id: 6, abbrev: "BOS", score: 1 }, awayTeam: { id: 7, abbrev: "BUF", score: 0 } },
  ] };
  const pbp = { homeTeam: { id: 6 }, awayTeam: { id: 7 }, rosterSpots: [{ playerId: 8477956, firstName: { default: "David" }, lastName: { default: "Pastrnak" } }],
    plays: [{ sortOrder: 50, typeDescKey: "goal", details: { scoringPlayerId: 8477956, eventOwnerTeamId: 6, homeScore: 1, awayScore: 0 } }] };
  const sent = [];
  let refuseButtons = false;
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url, opts = {}) => {
    const u = String(url);
    if (u.includes("/schedule/2026-10-10")) return new Response(JSON.stringify(schedule));
    if (u.includes("/schedule/")) return new Response(JSON.stringify({ games: [] }));
    if (u.includes(`/gamecenter/${LIVE_GAME}/play-by-play`)) return new Response(JSON.stringify(pbp));
    if (u.includes("api.telegram.org")) {
      const body = JSON.parse(opts.body);
      if (refuseButtons && body.reply_markup) return new Response(JSON.stringify({ ok: false, description: "Bad Request: BUTTON_URL_INVALID" }), { status: 400 });
      sent.push(body);
      return new Response(JSON.stringify({ ok: true, result: {} }));
    }
    throw new Error(`unexpected fetch ${u}`);
  };
  const base = { TELEGRAM_CENTER_BOT_TOKEN: "fixture", TELEGRAM_CENTER_EVENT_STREAM_ENABLED: "1" };
  const now = "2026-10-10T20:00:00Z"; // 15 minutes before the first game; user 100 is in the delivery shard of minute 0
  const button = (m) => m?.reply_markup?.inline_keyboard?.[0]?.[0];
  try {
    // a dry run shows what would be sent
    const dry = await runCenterNotificationTick({ ...base, DB: makeDb() }, { dryRun: true, now });
    assert.equal(dry.ok, true, JSON.stringify(dry));
    const reminder = dry.events.find((x) => x.type === "reminder_15m");
    assert.equal(button(reminder).web_app.url, `${APP}?go=match_${GAME}`, "the reminder opens the match");
    assert.equal(button(reminder).text, "🏒 Открыть матч");

    // the real sending: the reminder, the start of the live game and its goal
    const db = makeDb();
    db.state.cursor = { last_sort_order: 10 };
    const live = await runCenterNotificationTick({ ...base, DB: db }, { dryRun: false, now });
    assert.equal(live.failed, 0, JSON.stringify(live));
    const goal = sent.find((m) => /ГОЛ BOS/.test(m.text));
    assert.ok(goal, "the goal is sent");
    assert.deepEqual(button(goal), { text: "🚨 Смотреть гол", web_app: { url: `${APP}?go=goals_${LIVE_GAME}` } });
    assert.equal(button(sent.find((m) => /Матч начался/.test(m.text))).web_app.url, `${APP}?go=match_${LIVE_GAME}`);
    assert.equal(button(sent.find((m) => /около 15 минут/.test(m.text))).web_app.url, `${APP}?go=match_${GAME}`);
    assert.ok(sent.every((m) => m.chat_id === USER && m.reply_markup.inline_keyboard.length === 1));

    // Telegram refuses the button: the message itself still arrives, once, without it
    const withButtons = sent.length;
    sent.length = 0;
    refuseButtons = true;
    const db2 = makeDb();
    db2.state.cursor = { last_sort_order: 10 };
    const plain = await runCenterNotificationTick({ ...base, DB: db2 }, { dryRun: false, now });
    assert.equal(plain.failed, 0, JSON.stringify(plain));
    assert.equal(sent.length, withButtons);
    assert.ok(sent.every((m) => !m.reply_markup), "sent without the button");
    assert.equal(plain.sent, withButtons);

    // the configured address of the app is used for the buttons too
    const other = await runCenterNotificationTick({ ...base, DB: makeDb(), TELEGRAM_MINI_APP_URL: "https://app.test/telegram-app-v24" }, { dryRun: true, now });
    assert.equal(button(other.events.find((x) => x.type === "reminder_15m")).web_app.url, `https://app.test/telegram-app-v24?go=match_${GAME}`);
  } finally { globalThis.fetch = realFetch; }
}

// ---- 5) the morning digest opens the predictions ----------------------------------------------------------------------------------
{
  const v29 = fs.readFileSync(new URL("../cloudflare-worker/src/telegram-center-v29-predictions.js", import.meta.url), "utf8");
  assert.match(v29, /web_app: \{ url: withAppLink\(String\(env\.TELEGRAM_MINI_APP_URL \|\| ""\)\.trim\(\) \|\| MINI_APP_URL, "predict"\) \}/);
}

console.log("app links validation passed");
