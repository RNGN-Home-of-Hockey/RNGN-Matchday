// v50: the greeting of the bot and the slides about what the app can do, shown once to everybody, in one way with the questions of v33.
import assert from "node:assert/strict";
import fs from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { JSDOM } from "jsdom";
import { botWelcome, handleTelegramCenterV50, wjcPhase, SCRIPT_PATH } from "../cloudflare-worker/src/telegram-center-v50-welcome.js";
import { handleTelegramCenterV33 } from "../cloudflare-worker/src/telegram-center-v33-fan.js";
import { handleTeamCurrentRequest } from "../cloudflare-worker/src/team-current-routes.js";

const BEFORE = Date.parse("2026-12-26T17:59:59Z"), AFTER = Date.parse("2026-12-26T18:00:00Z"), FINAL = Date.parse("2027-01-06T01:30:00Z"), OVER = Date.parse("2027-01-08T10:00:00Z");
const tick = (ms = 20) => new Promise((r) => setTimeout(r, ms));

// ---- the bot ---------------------------------------------------------------------------------------------------------------------
assert.deepEqual([BEFORE, AFTER, FINAL - 1, FINAL, OVER].map(wjcPhase), ["bracket", "bracket", "bracket", "games", "over"], "the bracket may be filled in until the final starts");
for (const at of [BEFORE, AFTER]) assert.match(botWelcome(at).text, /МЧМ-2027: сетка турнира и прогнозы на матчи/);
assert.doesNotMatch(botWelcome(BEFORE).text, /26 декабря/, "no deadline any more");
assert.doesNotMatch(botWelcome(FINAL).text, /сетк/i, "closed: nobody is called to fill it in");
assert.match(botWelcome(FINAL).text, /МЧМ-2027: прогнозы на матчи/);
assert.doesNotMatch(botWelcome(OVER).text, /МЧМ/);
for (const at of [BEFORE, AFTER, FINAL, OVER]) {
  const { text, button } = botWelcome(at), lines = text.split("\n\n")[1].split("\n");
  assert.ok(lines.length >= 4 && lines.length <= 6 && text.length < 600, "short: 4–6 lines");
  assert.equal(button, "🏒 Открыть приложение");
  assert.doesNotMatch(text, /голы .*(придут|пришл)/i, "no goal alerts are promised: the bot does not send them");
}

// ---- the page and the script ---------------------------------------------------------------------------------------------------------
const shell = await (await handleTeamCurrentRequest(new Request("https://x.test/app"), {}, "/app")).text();
assert.ok(shell.indexOf(SCRIPT_PATH) > shell.indexOf("/telegram-app/v42-shell.js"), "after every layer it asks");
assert.equal(handleTelegramCenterV50(new Request("https://x.test/x"), "/x"), null);
const script = async (now) => (await handleTelegramCenterV50(new Request(`https://x.test${SCRIPT_PATH}`), SCRIPT_PATH, now)).text();
const v33 = await (await handleTelegramCenterV33(new Request("https://x.test/telegram-app/v33-fan.js"), {}, "/telegram-app/v33-fan.js")).text();

async function visit({ now = BEFORE, me = null, guest = false, link = null, storage = {}, tab = "games", html = "" } = {}) {
  const dom = new JSDOM(`<!doctype html><html><body><main id="view">${html}</main></body></html>`, { url: "https://x.test/app", runScripts: "outside-only", pretendToBeVisual: true });
  const { window } = dom, calls = [];
  for (const [k, v] of Object.entries(storage)) window.localStorage.setItem(k, v);
  let logins = 0;
  if (guest) window.HOHAuth = { signedIn: () => false, login: () => { logins += 1; } };
  else window.Telegram = { WebApp: { initData: "x" } };
  window.HOHV38 = { startLink: link };
  window.HOHV15 = {
    V2: "/api/telegram-center-v2", state: { profile: false }, currentTab: () => tab,
    api: async (url, opt = {}) => {
      calls.push({ url, method: opt.method || "GET", body: opt.body ? JSON.parse(opt.body) : null });
      if (url.endsWith("v33/me") && !opt.method) { if (!me) throw new Error("offline"); return { ok: true, achievements: [], interests: [], ...me }; }
      if (url.endsWith("/onboarding")) return { teams: [{ tri: "UTA", name_ru: "Юта Маммот", logo: "" }] };
      if (url.endsWith("/week")) return { question: { status: "open", text: "Кто <b>выиграет</b>?", options: [{ label: "Да" }, { label: "Нет" }] } };
      return { ok: true };
    },
  };
  window.eval(v33);
  window.eval(await script(now));
  await tick(40);
  const d = window.document;
  return {
    window, d, calls, logins: () => logins,
    title: () => d.querySelector(".v50 h2")?.textContent || null,
    tap: (name) => d.querySelector(`[data-v50="${name}"]`).click(),
    puts: () => calls.filter((c) => c.method === "PUT").map((c) => c.body),
    saved: () => Object.fromEntries(Object.entries({ ...window.localStorage }).filter(([k]) => /welcome|onboard/.test(k))),
  };
}
const toEnd = (v) => { const seen = [v.title()]; while (v.d.querySelector('[data-v50="next"]')) { v.tap("next"); seen.push(v.title()); } return seen; };
const NEW = { onboarded: false, welcome: false, follows: 0 };

{ // a new fan: the slides, then the favourite team by a tap: one way
  const v = await visit({ me: NEW });
  assert.equal(v.title(), "Соберите сетку МЧМ");
  assert.deepEqual(v.puts(), [{ welcome: true }], "remembered as soon as shown");
  assert.equal(toEnd(v).length, 5);
  assert.equal(v.d.querySelector('[data-v50="skip"]'), null);
  assert.equal(v.d.querySelector(".v33Shade"), null, "never two windows");
  v.tap("team");
  await tick();
  assert.equal(v.title(), null);
  assert.ok(v.d.querySelector(".v33Shade"), "the questions about the team");
  v.window.close();
}
for (const how of ["skip", "done"]) { // skipped, or «Позже»: the questions do not come up by themselves later
  const v = await visit({ me: NEW });
  if (how === "done") toEnd(v);
  v.tap(how);
  await tick(60);
  assert.equal(v.d.querySelector(".v50,.v33Shade"), null);
  assert.deepEqual(v.puts(), [{ welcome: true }, { onboarded: true }]);
  assert.deepEqual(v.saved(), { "hoh-welcome-v1": "1", "hoh-welcome-sent-v1": "1", "hoh-onboard-v1": "1" });
  v.window.close();
}
{ // who passed the old questions, or follows somebody, sees the slides too, without the team
  for (const me of [{ onboarded: true, follows: 2 }, { onboarded: false, follows: 3 }]) {
    const v = await visit({ me: { ...NEW, ...me }, storage: { "hoh-onboard-v1": "1" } });
    toEnd(v);
    assert.equal(v.d.querySelector('[data-v50="done"]').textContent, "Начать");
    assert.equal(v.d.querySelector('[data-v50="team"]'), null);
    v.window.close();
  }
}
{ // once: on this device, or on another one (the server knows)
  const a = await visit({ me: { onboarded: true, follows: 1 }, storage: { "hoh-welcome-v1": "1" } });
  assert.equal(a.title(), null);
  assert.deepEqual(a.puts(), [{ welcome: true }], "seen as a guest, then signed in: the server learns it");
  a.window.close();
  const b = await visit({ me: { onboarded: true, welcome: true, follows: 1 } });
  assert.deepEqual([b.title(), b.saved()["hoh-welcome-v1"], b.puts().length], [null, "1", 0]);
  b.window.close();
  const c = await visit({ me: null });
  assert.deepEqual([c.title(), c.saved()], [null, {}], "the server is silent: the next visit decides");
  c.window.close();
}
{ // a guest
  const v = await visit({ guest: true });
  toEnd(v);
  v.tap("login");
  assert.deepEqual([v.logins(), v.title(), v.saved(), v.calls.filter((c) => c.url.includes("v33")).length], [1, null, { "hoh-welcome-v1": "1" }, 0]);
  v.window.close();
  const again = await visit({ guest: true, storage: { "hoh-welcome-v1": "1" } });
  assert.equal(again.title(), null);
  again.window.close();
}
for (const o of [{ link: { kind: "bracket" } }, { link: { kind: "match", id: 1 } }, { link: { kind: "host" } }, { tab: "broadcasts" }, { html: '<main id="v44Page"></main>' }, { storage: { "hoh-web-login-v1": "{}" } }]) {
  // came for something else: nothing in the way, and nothing marked as seen
  for (const guest of [true, false]) {
    const v = await visit({ me: NEW, guest, ...o });
    assert.deepEqual([v.title(), v.d.querySelector(".v33Shade"), v.saved()], [null, null, {}], JSON.stringify(o));
    v.window.close();
  }
}
{ // after the start of the final the clock of the server changes the slide; after the final it is gone
  const during = await visit({ now: AFTER, guest: true });
  assert.equal(during.title(), "Соберите сетку МЧМ");
  assert.match(during.d.querySelector(".v50").textContent, /Заполнить можно в любой день турнира/);
  during.window.close();
  const a = await visit({ now: FINAL, guest: true });
  assert.equal(a.title(), "Прогнозы на МЧМ");
  assert.doesNotMatch(a.d.querySelector(".v50").textContent, /сетк/i);
  a.window.close();
  const b = await visit({ now: OVER, guest: true });
  assert.deepEqual(toEnd(b), ["Прогнозы на НХЛ", "Голы на видео", "Трибуна", "Любимые игроки"]);
  b.window.close();
}
{ // the question of the week is a text of an admin: escaped; «Профиль» opens the slides again, without questions at the end
  const v = await visit({ guest: true, storage: { "hoh-welcome-v1": "1" }, html: '<div id="v42Top"><div><button data-v42-spoilers></button></div></div>' });
  await tick(120);
  assert.equal(v.d.querySelectorAll("[data-v50-again]").length, 1);
  v.d.querySelector("[data-v50-again]").click();
  await tick();
  for (let i = 0; i < 3; i++) v.tap("next");
  assert.match(v.d.querySelector(".v50Q").innerHTML, /Кто &lt;b&gt;выиграет&lt;\/b&gt;\?/);
  v.window.dispatchEvent(new v.window.KeyboardEvent("keydown", { key: "ArrowRight" }));
  assert.equal(v.d.querySelector('[data-v50="done"]').textContent, "Понятно");
  v.window.dispatchEvent(new v.window.KeyboardEvent("keydown", { key: "Escape" }));
  assert.equal(v.title(), null);
  v.window.close();
}
{ // a slow line: v50 comes long after v33, the questions about the team still do not open by themselves
  const dom = new JSDOM("<!doctype html><html><body><main id=view></main></body></html>", { url: "https://x.test/app", runScripts: "outside-only", pretendToBeVisual: true });
  const { window } = dom;
  Object.defineProperty(window.document, "readyState", { value: "loading", configurable: true });
  window.Telegram = { WebApp: { initData: "x" } };
  window.HOHV15 = { state: {}, currentTab: () => "games", api: async () => ({ ok: true, teams: [], ...NEW, achievements: [] }) };
  await tick(60); // the real DOMContentLoaded of jsdom is over
  window.eval(v33);
  await tick(1700);
  assert.equal(window.document.querySelector(".v33Shade"), null, "waits for the rest of the page");
  window.eval(await script(BEFORE));
  await tick(40);
  window.document.dispatchEvent(new window.Event("DOMContentLoaded"));
  await tick(1700);
  assert.deepEqual([Boolean(window.document.querySelector(".v50")), window.document.querySelector(".v33Shade")], [true, null]);
  window.close();
}
{ // the migration only adds a column: what was answered before stays
  const db = new DatabaseSync(":memory:");
  db.exec("CREATE TABLE fan_profiles(telegram_user_id INTEGER PRIMARY KEY, onboarded_at TEXT); INSERT INTO fan_profiles VALUES(1,'2026-11-01');");
  db.exec(fs.readFileSync(new URL("../migrations/0068_fan_welcome.sql", import.meta.url), "utf8"));
  assert.deepEqual({ ...db.prepare("SELECT * FROM fan_profiles").get() }, { telegram_user_id: 1, onboarded_at: "2026-11-01", welcome_at: null });
}
console.log("welcome v50 validation passed");
