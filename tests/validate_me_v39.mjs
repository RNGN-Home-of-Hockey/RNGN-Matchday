// v39: the personal strip on the home screen — the level with its progress, the streak, how many matches of the next game day have
// no prediction yet; a tap opens the profile or the matches; a guest of the web version gets one sign-in button; no data, no strip.
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { handleTelegramCenterV39, SCRIPT_PATH, BUILD } from "../cloudflare-worker/src/telegram-center-v39-me.js";
import { handleTeamCurrentRequest } from "../cloudflare-worker/src/team-current-routes.js";

const tick = (ms = 0) => new Promise((r) => setTimeout(r, ms));
const script = await (await handleTelegramCenterV39(new Request(`https://x.test${SCRIPT_PATH}`), {}, SCRIPT_PATH)).text();
assert.equal(await handleTelegramCenterV39(new Request("https://x.test/other"), {}, "/other"), null);
assert.equal((await handleTelegramCenterV39(new Request(`https://x.test${SCRIPT_PATH}`, { method: "POST" }), {}, SCRIPT_PATH)).status, 405);
assert.match(script, /^\(function\(\)\{const __name=/, "wrapped like the other layers");
assert.doesNotThrow(() => new Function(script), "valid browser script");
{
  const shell = await (await handleTeamCurrentRequest(new Request("https://x.test/telegram-app-v24"), {}, "/telegram-app-v24")).text();
  const at = (s) => shell.indexOf(s);
  assert.ok(shell.includes(`/telegram-app/v39-me.js?build=${BUILD}`), "the script is in the app");
  assert.ok(at("/telegram-app/v39-me.js") > at("/telegram-app/v38-native.js") && at("/telegram-app/v39-me.js") < at("/telegram-app/game-follow.js"), "after the feature layers, before the reminder scripts");
  assert.equal((await handleTeamCurrentRequest(new Request(`https://x.test${SCRIPT_PATH}`), {}, SCRIPT_PATH)).status, 200, "reachable through the main router");
}

const ME = { ok: true, label: "@ivan", level: { key: "expert", n: 3, name: "Знаток", note: "", min: 300, xp: 1380, next: { key: "pro", n: 4, name: "Профи", min: 1500 }, to_next: 120, progress: 0.62 }, stats: { total: 40, settled: 38, correct: 22, pending: 2, accuracy: 58 }, streak: { current: 4, best: 7, stars: 1 } };
const game = (pk, open, my) => ({ game_pk: pk, open, my: my ? { pick: "home" } : null });
const SLATE = { ok: true, date: "2026-12-12", signed_in: true, games: [game(1, true, false), game(2, true, true), game(3, true, false), game(4, false, false), game(5, true, false)] };

function makeApp({ telegram = true, auth = null, me = ME, slate = SLATE, tab = "games", home = true, light = false } = {}) {
  const html = `<!doctype html><html class="${light ? "v15Light" : ""}"><head></head><body><div class="app">
<nav id="tabs">${["games", "broadcasts", "teams", "players", "follows"].map((t) => `<button class="tab${t === tab ? " active" : ""}" data-tab="${t}">${t}</button>`).join("")}</nav>
<main id="view">${home ? '<section class="v27Home"><div class="v27Sec" data-sec="days" style="order:0">дни</div><div class="v27Sec" data-sec="strip" style="order:1">матчи</div><div class="v27Sec" data-sec="hero" style="order:4">матч дня</div></section>' : ""}</main></div></body></html>`;
  const dom = new JSDOM(html, { url: "https://x.test/telegram-app-v24", runScripts: "outside-only", pretendToBeVisual: true });
  const { window } = dom, { document } = window;
  const calls = [], clicks = [];
  document.querySelectorAll(".tab").forEach((t) => t.addEventListener("click", () => {
    document.querySelectorAll(".tab").forEach((x) => x.classList.toggle("active", x === t));
    clicks.push(t.dataset.tab);
  }));
  const data = { me, slate };
  window.HOHV15 = {
    state: { profile: false },
    currentTab: () => document.querySelector(".tab.active")?.dataset.tab || "",
    api: async (url) => {
      calls.push(url);
      const value = url.endsWith("/me") ? data.me : url.endsWith("/slate") ? data.slate : null;
      if (!value) throw new Error("missing_telegram_init_data");
      return JSON.parse(JSON.stringify(value));
    },
  };
  if (telegram) window.Telegram = { WebApp: { initData: "user=1&hash=x" } };
  if (auth) window.HOHAuth = { signedIn: () => auth.signedIn };
  window.eval(script);
  const strip = () => document.getElementById("v39Me");
  return { window, document, calls, clicks, data, strip, text: () => strip()?.textContent.replace(/\s+/g, " ").trim() || "" };
}

// ---- 1) a signed-in fan: the level, the streak, the predictions not made --------------------------------------------------------
{
  const { window, document, calls, clicks, strip, text } = makeApp();
  assert.equal(strip(), null, "nothing before the data");
  await tick(30);
  assert.ok(strip(), "the strip is on the home screen");
  assert.deepEqual(calls.sort(), ["/api/telegram-center-v29/me", "/api/telegram-center-v29/slate"]);
  assert.match(text(), /Ур\. 3 · Знаток/);
  assert.match(text(), /до ур\. 4: 120 XP/);
  assert.equal(strip().querySelector(".v39Bar span").style.width, "62%");
  assert.match(text(), /🔥 4\s*подряд/);
  assert.match(text(), /3 прогноза\s*не сделаны · 12\.12/, "open matches without a pick; a started one does not count");
  assert.ok(strip().querySelector(".v39Todo.need"));
  // a child of the home grid right under the days, so the pinned order of the sections is untouched
  const home = document.querySelector(".v27Home");
  assert.equal(strip().parentNode, home);
  assert.equal(strip().previousElementSibling.dataset.sec, "days");
  assert.equal(strip().style.order, "0");
  assert.equal(document.querySelectorAll(".v39Me").length, 1, "one strip");
  assert.deepEqual([...home.querySelectorAll(".v27Sec")].map((x) => `${x.dataset.sec}:${x.style.order}`), ["days:0", "strip:1", "hero:4"]);
  // quiet: no new requests and no redraws while nothing changes
  const node = strip();
  home.querySelector('[data-sec="strip"]').innerHTML = "матчи обновились";
  await tick(250);
  assert.equal(strip(), node, "not redrawn without a reason");
  assert.equal(calls.length, 2);
  // taps
  strip().querySelector(".v39Todo").click();
  assert.deepEqual(clicks, ["broadcasts"], "the predictions are on the matches tab");
  await tick(250);
  assert.equal(strip(), null, "only on the home screen");
  document.querySelector('.tab[data-tab="games"]').click();
  await tick(250);
  assert.ok(strip(), "back on the home screen");
  strip().querySelector(".v39Lvl").click();
  assert.equal(clicks.at(-1), "follows", "the level opens the profile");
  window.close();
}

// ---- 2) the words and the edge cases ---------------------------------------------------------------------------------------------
{
  const all = { ...SLATE, games: [game(1, true, true), game(2, true, true)] };
  const { window, strip, text } = makeApp({ slate: all });
  await tick(30);
  assert.match(text(), /✓ Готово\s*прогнозы на 12\.12 сделаны/);
  assert.ok(strip().querySelector(".v39Todo.done"));
  window.close();
}
{
  const one = { ...SLATE, games: [game(1, true, false)] };
  const { window, text } = makeApp({ slate: one, me: { ...ME, streak: { current: 0, best: 7 }, level: { ...ME.level, n: 10, name: "Легенда", next: null, progress: 1 } } });
  await tick(30);
  assert.match(text(), /1 прогноз\s*не сделан ·/);
  assert.match(text(), /Ур\. 10 · Легенда/);
  assert.match(text(), /высший уровень/);
  assert.match(text(), /0\s*рекорд 7/, "no current streak: the best one");
  assert.doesNotMatch(text(), /🔥/);
  window.close();
}
{
  const five = { ...SLATE, games: [1, 2, 3, 4, 5].map((n) => game(n, true, false)) };
  const { window, text } = makeApp({ slate: five });
  await tick(30);
  assert.match(text(), /5 прогнозов\s*не сделано/);
  window.close();
}
{
  // no matches to predict, or the slate did not come: the level and the streak only
  for (const slate of [{ ...SLATE, games: [game(1, false, false)] }, null]) {
    const { window, strip, text } = makeApp({ slate });
    await tick(30);
    assert.ok(strip().classList.contains("two"));
    assert.equal(strip().querySelector(".v39Todo"), null);
    assert.match(text(), /Знаток/);
    window.close();
  }
}
{
  // a name from the server is text, never markup
  const { window, strip } = makeApp({ me: { ...ME, level: { ...ME.level, name: '<img src=x onerror="alert(1)">' } } });
  await tick(30);
  assert.equal(strip().querySelector("img"), null);
  window.close();
}

// ---- 3) no data: nothing in Telegram, one sign-in button for a guest of the web version -----------------------------------------
{
  const { window, strip } = makeApp({ me: null });
  await tick(30);
  assert.equal(strip(), null, "a failure in Telegram shows nothing");
  window.close();
}
{
  const { window, strip, calls, text } = makeApp({ telegram: false, auth: { signedIn: false } });
  await tick(30);
  assert.equal(calls.length, 0, "a guest asks the server nothing");
  assert.ok(strip().classList.contains("guest"));
  assert.match(text(), /Угадывайте победителей матчей/);
  assert.equal(strip().querySelectorAll("[data-hoh-login]").length, 1, "one sign-in button (the sign-in layer handles its tap)");
  assert.equal(window.document.querySelectorAll(".v39Me").length, 1, "seen in a real browser: the strip of a guest was drawn twice");
  // the home screen gives its blocks their final order a moment after it is built: the strip follows the days
  const days = window.document.querySelector('[data-sec="days"]');
  days.style.order = "7";
  window.document.querySelector(".v27Home").insertAdjacentHTML("beforeend", "<i></i>");
  await tick(250);
  assert.equal(strip().style.order, "7");
  assert.equal(window.document.querySelectorAll(".v39Me").length, 1);
  window.close();
}
{
  // signed in on the web: the same strip as in Telegram
  const { window, text } = makeApp({ telegram: false, auth: { signedIn: true } });
  await tick(30);
  assert.match(text(), /Ур\. 3 · Знаток/);
  window.close();
}
{
  // neither Telegram nor the sign-in layer (an old page): nothing
  const { window, strip } = makeApp({ telegram: false });
  await tick(30);
  assert.equal(strip(), null);
  window.close();
}

// ---- 4) where it lives -------------------------------------------------------------------------------------------------------------
{
  // not on other tabs, not on an inner page, and it waits for the home screen
  const other = makeApp({ tab: "teams" });
  await tick(30);
  assert.equal(other.strip(), null);
  assert.equal(other.calls.length, 0, "no requests away from the home screen");
  other.window.close();

  const late = makeApp({ home: false });
  await tick(30);
  assert.equal(late.strip(), null);
  late.document.getElementById("view").innerHTML = '<section class="v27Home"><div class="v27Sec" data-sec="days" style="order:0"></div></section>';
  await tick(250);
  assert.ok(late.strip(), "appears with the home screen");
  // the home screen is rebuilt (a tab switch and back): the strip returns
  late.document.getElementById("view").innerHTML = '<section class="v27Home"><div class="v27Sec" data-sec="days" style="order:0"></div></section>';
  await tick(250);
  assert.ok(late.strip());
  assert.equal(late.calls.length, 2, "the data is still fresh: no new requests");
  late.window.HOHV15.state.profile = true;
  late.document.getElementById("view").insertAdjacentHTML("beforeend", "<p>страница</p>");
  await tick(250);
  assert.equal(late.strip(), null, "not on an inner page");
  late.window.close();
}
{
  // a prediction made on the home screen changes the count on the next look
  const { window, document, data, calls, text } = makeApp();
  await tick(30);
  assert.match(text(), /3 прогноза/);
  data.slate = { ...SLATE, games: [game(1, true, true), game(2, true, true), game(3, true, false), game(5, true, false)] };
  document.querySelector('[data-sec="hero"]').innerHTML = '<button data-v29-pick="home" data-v29-game="1">BOS</button>';
  document.querySelector("[data-v29-pick]").click();
  await tick(1800);
  assert.equal(calls.length, 4, "asked again after the pick");
  assert.match(text(), /2 прогноза\s*не сделаны/);
  window.close();
}
{
  // a second copy of the script does not install twice; the light theme has its own colours
  const { window, document } = makeApp({ light: true });
  const first = window.HOHV39;
  window.eval(script);
  assert.equal(window.HOHV39, first);
  assert.match(document.getElementById("v39css").textContent, /html\.v15Light \.v39Cell\{/);
  window.close();
}

console.log("me strip v39 validation passed");
