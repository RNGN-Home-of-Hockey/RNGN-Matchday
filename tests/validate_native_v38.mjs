// v38: the app feels native in Telegram — the theme follows Telegram until the viewer picks one, the system Back button works on
// inner pages, taps vibrate, and a link (startapp / ?go=) opens the app on a match, a player, a team, the predictions or a tab.
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { handleTelegramCenterV38, SCRIPT_PATH, BUILD } from "../cloudflare-worker/src/telegram-center-v38-native.js";
import { handleTeamCurrentRequest } from "../cloudflare-worker/src/team-current-routes.js";

const tick = (ms = 0) => new Promise((r) => setTimeout(r, ms));
const script = await (await handleTelegramCenterV38(new Request(`https://x.test${SCRIPT_PATH}`), {}, SCRIPT_PATH)).text();
assert.equal(await handleTelegramCenterV38(new Request("https://x.test/other"), {}, "/other"), null);
assert.equal((await handleTelegramCenterV38(new Request(`https://x.test${SCRIPT_PATH}`, { method: "POST" }), {}, SCRIPT_PATH)).status, 405);
assert.match(script, /^\(function\(\)\{const __name=/, "wrapped like the other layers");
assert.doesNotThrow(() => new Function(script), "valid browser script");
{
  const shell = await (await handleTeamCurrentRequest(new Request("https://x.test/telegram-app-v24"), {}, "/telegram-app-v24")).text();
  const at = (s) => shell.indexOf(s);
  assert.ok(shell.includes(`/telegram-app/v38-native.js?build=${BUILD}`), "the script is in the app");
  assert.ok(at("/telegram-app/v38-native.js") > at("/telegram-app/v37-week.js"), "after the last feature layer");
  assert.ok(at("/telegram-app/v38-native.js") < at("/telegram-app/game-follow.js"), "before the reminder scripts");
  assert.equal((await handleTeamCurrentRequest(new Request(`https://x.test${SCRIPT_PATH}`), {}, SCRIPT_PATH)).status, 200, "reachable through the main router");
}

function fakeTelegram({ colorScheme = "dark", initData = "user=1&hash=x", start_param = "", back = true } = {}) {
  const calls = { header: [], background: [], show: 0, hide: 0, impact: [], select: 0 }, events = {};
  const tg = {
    initData, colorScheme, initDataUnsafe: start_param ? { start_param } : {},
    setHeaderColor: (c) => calls.header.push(c), setBackgroundColor: (c) => calls.background.push(c),
    onEvent: (name, fn) => { events[name] = fn; },
    HapticFeedback: { impactOccurred: (k) => calls.impact.push(k), selectionChanged: () => { calls.select += 1; } },
  };
  if (back) tg.BackButton = { show: () => { calls.show += 1; }, hide: () => { calls.hide += 1; }, onClick: (fn) => { events.back = fn; } };
  return { tg, calls, events };
}

function makeApp({ telegram = null, storage = {}, url = "https://x.test/telegram-app-v24", home = true, light = true } = {}) {
  const html = `<!doctype html><html class="${light ? "v15Light" : ""}"><head></head><body><div class="app">
<nav id="tabs" class="tabs">${["games", "broadcasts", "teams", "players", "follows"].map((t, i) => `<button class="tab${i ? "" : " active"}" data-tab="${t}">${t}</button>`).join("")}</nav>
<main id="view">${home ? '<section class="v27Home"><button data-v29-pick="home">Победа хозяев</button><a data-v29-bet="x" href="#">ставка</a><p id="plain">текст</p></section>' : ""}</main></div></body></html>`;
  const dom = new JSDOM(html, { url, runScripts: "outside-only", pretendToBeVisual: true });
  const { window } = dom, { document } = window;
  for (const [k, v] of Object.entries(storage)) window.localStorage.setItem(k, v);
  const opened = [];
  document.querySelectorAll(".tab").forEach((tab) => tab.addEventListener("click", () => {
    document.querySelectorAll(".tab").forEach((x) => x.classList.toggle("active", x === tab));
    opened.push(["tab", tab.dataset.tab]);
  }));
  const H = (window.HOHV15 = {
    state: { profile: false, returnTab: "games" },
    currentTab: () => document.querySelector(".tab.active")?.dataset.tab || "",
    setTheme: (v) => { window.localStorage.setItem("hoh-center-theme", v); opened.push(["coreTheme", v]); },
    openGameV26: (id, ctx) => { page(); opened.push(["match", id, ctx?.returnTab]); },
    openPlayer: (id) => { page(); opened.push(["player", id]); },
    openTeam: (tri) => { page(); opened.push(["team", tri]); },
    // like the real one: it returns to the tab and then fails on a name that does not exist
    goBack: () => { H.state.profile = false; opened.push(["goBack"]); throw new ReferenceError("run is not defined"); },
  });
  // an inner page of the app: the back row on top
  const page = () => { H.state.profile = true; document.getElementById("view").innerHTML = '<div class="v15BackRow"><button class="v15Back" id="v15Back">‹</button></div><p>страница</p>'; };
  if (telegram) window.Telegram = { WebApp: telegram.tg };
  window.eval(script);
  return { dom, window, document, H, opened, isLight: () => document.documentElement.classList.contains("v15Light") };
}

// ---- 1) outside Telegram nothing breaks: dark by default, no vibration, no Back button -----------------------------------------------------------
{
  const { window, document, isLight } = makeApp();
  assert.ok(window.HOHV38, "the layer started without Telegram");
  assert.equal(isLight(), false, "dark is the main theme");
  assert.equal(window.localStorage.getItem("hoh-center-theme"), "dark", "the core layer paints the same theme on the next start");
  assert.equal(window.localStorage.getItem("hoh-center-theme-choice"), null, "a default is not the viewer's pick");
  document.querySelector("[data-v29-pick]").click();
  assert.equal(window.HOHV38.back(), false, "nothing to go back from on the home screen");
  {
    // «Админка» (v51) lies on top of everything: the way back is its own
    const page = window.document.createElement("main");
    page.id = "v51Page";
    page.innerHTML = "<button data-v51-back></button>";
    let taps = 0;
    page.firstChild.onclick = () => { taps += 1; };
    window.document.body.appendChild(page);
    assert.deepEqual([window.HOHV38.back(), taps], [true, 1]);
    page.remove();
  }
  window.close();
}
{
  // a second copy of the script does not install twice
  const { window } = makeApp();
  const first = window.HOHV38;
  window.eval(script);
  assert.equal(window.HOHV38, first);
  window.close();
}

// ---- 2) dark is the main theme, also in a light Telegram (owner 14.12.2026) -------------------------------------------------------------------
{
  const telegram = fakeTelegram({ colorScheme: "light" });
  const { window, isLight } = makeApp({ telegram, storage: { "hoh-center-theme": "light", "hoh-center-theme-default-24.7": "1" }, light: true });
  assert.equal(isLight(), false, "light Telegram, still the dark app");
  assert.equal(telegram.calls.header.at(-1), "#07080d");
  assert.equal(telegram.calls.background.at(-1), "#07080d");
  telegram.tg.colorScheme = "dark";
  telegram.events.themeChanged();
  assert.equal(isLight(), false);
  assert.equal(window.localStorage.getItem("hoh-center-theme"), "dark");
  assert.equal(window.HOHV15.theme(), "dark", "older layers read the same theme");
  window.close();
}
{
  // everybody was moved to light once (24.7): a stored light is not a pick, so a dark Telegram wins
  const telegram = fakeTelegram({ colorScheme: "dark" });
  const { isLight } = makeApp({ telegram, storage: { "hoh-center-theme": "light" } });
  assert.equal(isLight(), false);
}
{
  // a stored dark could only be the viewer's own pick: it stays even in a light Telegram
  const telegram = fakeTelegram({ colorScheme: "light" });
  const { window, isLight } = makeApp({ telegram, storage: { "hoh-center-theme": "dark" } });
  assert.equal(isLight(), false);
  assert.equal(window.localStorage.getItem("hoh-center-theme-choice"), "dark");
  assert.equal(window.localStorage.getItem("hoh-center-theme-v38"), "1");
  window.close();
}
{
  // a stored light that was never picked (the old default) gives way to the dark one
  const telegram = fakeTelegram({ colorScheme: "light" });
  const { isLight } = makeApp({ telegram, storage: { "hoh-center-theme": "light", "hoh-center-theme-v38": "1" } });
  assert.equal(isLight(), false);
}

// ---- 3) the viewer's own pick wins over Telegram, a default set by an older layer does not --------------------------------------------------------
{
  const telegram = fakeTelegram({ colorScheme: "dark" });
  const { window, document, H, opened, isLight } = makeApp({ telegram });
  H.setTheme("light"); // an older layer applies its default before any tap
  assert.equal(isLight(), false, "a default before the first tap is not a pick");
  assert.equal(window.localStorage.getItem("hoh-center-theme-choice"), null);
  assert.deepEqual(opened.filter((x) => x[0] === "coreTheme").at(-1), ["coreTheme", "light"], "the core setter is still called");
  assert.equal(window.localStorage.getItem("hoh-center-theme"), "dark", "… and the stored copy returns to the real theme");
  document.getElementById("plain").click();
  H.setTheme("light");
  assert.equal(isLight(), true, "picked in the settings");
  assert.equal(window.localStorage.getItem("hoh-center-theme-choice"), "light");
  telegram.events.themeChanged();
  assert.equal(isLight(), true, "Telegram no longer overrides the pick");
  window.HOHV38.followTelegramTheme();
  assert.equal(isLight(), false, "back to the main, dark theme");
  window.close();
}

// ---- 4) the Back button of Telegram ----------------------------------------------------------------------------------------------------------------
{
  const telegram = fakeTelegram();
  const { window, document, opened } = makeApp({ telegram });
  await tick(100);
  assert.equal(telegram.calls.show, 0, "hidden on the home screen");
  const view = document.getElementById("view");
  view.innerHTML = '<div class="v15BackRow"><button class="v15Back" id="v15Back">‹</button></div><p>матч</p>';
  let clicks = 0;
  document.getElementById("v15Back").onclick = () => { clicks += 1; view.innerHTML = '<section class="v27Home"></section>'; };
  await tick(120);
  assert.equal(telegram.calls.show, 1, "shown on an inner page");
  view.insertAdjacentHTML("beforeend", "<p>ещё</p>");
  await tick(120);
  assert.equal(telegram.calls.show, 1, "not called again while nothing changed");
  telegram.events.back();
  assert.equal(clicks, 1, "the same action as the arrow on the page");
  await tick(120);
  assert.equal(telegram.calls.hide >= 1, true, "hidden again on the home screen");
  // a page of the oldest layer has its own back button
  view.innerHTML = '<button id="back">Назад</button>';
  await tick(120);
  assert.equal(telegram.calls.show, 2);
  // no button on the page, but an inner page is open: the common way back
  view.innerHTML = "<p>страница</p>";
  window.HOHV15.state.profile = true;
  assert.equal(window.HOHV38.back(), true, "the error of the old way back does not reach Telegram");
  assert.deepEqual(opened.at(-1), ["goBack"]);
  window.close();
}
{
  // an old Telegram without the Back button
  const telegram = fakeTelegram({ back: false });
  const { window } = makeApp({ telegram });
  assert.ok(window.HOHV38);
  window.close();
}

// ---- 5) vibration ----------------------------------------------------------------------------------------------------------------------------------
{
  const telegram = fakeTelegram();
  const { window, document } = makeApp({ telegram });
  document.querySelector("[data-v29-pick]").click();
  assert.deepEqual(telegram.calls.impact, ["medium"], "a prediction is felt");
  await tick(60);
  document.querySelector('.tab[data-tab="teams"]').click();
  assert.equal(telegram.calls.select, 1, "a tab is a selection");
  await tick(60);
  document.getElementById("plain").click();
  assert.deepEqual(telegram.calls.impact, ["medium"], "plain text does not vibrate");
  await tick(60);
  // a layer that stops the click on document does not silence it
  document.addEventListener("click", (e) => e.stopImmediatePropagation(), true);
  document.getElementById("view").insertAdjacentHTML("beforeend", '<button id="any">Кнопка</button>');
  document.getElementById("any").click();
  assert.deepEqual(telegram.calls.impact, ["medium", "light"]);
  document.getElementById("any").click();
  assert.equal(telegram.calls.impact.length, 2, "a double tap is one vibration");
  window.close();
}
{
  // the web version (no initData) never vibrates
  const telegram = fakeTelegram({ initData: "" });
  const { window, document } = makeApp({ telegram });
  document.querySelector("[data-v29-pick]").click();
  assert.deepEqual(telegram.calls.impact, []);
  window.close();
}

// ---- 6) links into the app ---------------------------------------------------------------------------------------------------------------------------
{
  const { window } = makeApp();
  const p = window.HOHV38.parse;
  // objects made inside the page belong to another realm: compare their content
  const same = (a, b) => assert.equal(JSON.stringify(a), JSON.stringify(b));
  same(p("match_2026020511"), { kind: "match", id: 2026020511 });
  same(p("goals_2026020511"), { kind: "match", id: 2026020511 });
  same(p("player_8478864"), { kind: "player", id: 8478864 });
  same(p("team_njd"), { kind: "team", id: "NJD" });
  same(p("news_17"), { kind: "news", id: 17 });
  same(p("predict"), { kind: "tab", id: "broadcasts" });
  same(p("me"), { kind: "tab", id: "follows" });
  same(p("tab_teams"), { kind: "tab", id: "teams" });
  for (const bad of ["", null, "match_", "match_abc", "player_1", "team_12", "tab_nope", "login_abc", "match_1;alert(1)", "<script>", "x".repeat(65)]) {
    assert.equal(p(bad), null, `ignored: ${bad}`);
  }
  assert.equal(window.HOHV38.startLink, null, "no link, the app opens as usual");
  window.close();
}
{
  // a direct link of Telegram: t.me/<bot>?startapp=match_…
  const telegram = fakeTelegram({ start_param: "match_2026020511" });
  const { window, opened } = makeApp({ telegram });
  await tick(1500);
  assert.deepEqual(opened.filter((x) => x[0] === "match"), [["match", 2026020511, "games"]], "the match is opened once, back leads to the home screen");
  window.close();
}
{
  // seen in a real browser: the old list of games is drawn late and replaces the opened match — it is opened again
  const telegram = fakeTelegram({ start_param: "match_2026020511" });
  const { window, document, opened } = makeApp({ telegram });
  await tick(200);
  assert.equal(opened.length, 1);
  document.getElementById("view").innerHTML = "<div>старый список матчей</div>";
  await tick(900);
  assert.equal(opened.length, 2, "opened again after the late redraw");
  assert.ok(document.getElementById("v15Back"));
  // once the viewer taps something the app no longer insists
  document.getElementById("view").innerHTML = '<p id="p">главная</p>';
  document.getElementById("p").click();
  await tick(900);
  assert.equal(opened.length, 2);
  window.close();
}
{
  // the home screen is not drawn yet: the link waits for it
  const telegram = fakeTelegram({ start_param: "player_8478864" });
  const { window, document, opened } = makeApp({ telegram, home: false });
  await tick(300);
  assert.equal(opened.length, 0, "not before the home screen");
  document.getElementById("view").innerHTML = '<section class="v27Home"></section>';
  await tick(400);
  assert.deepEqual(opened, [["player", 8478864]]);
  window.close();
}
{
  // a button of the bot carries the link in the address
  const { window, opened } = makeApp({ url: "https://x.test/telegram-app-v24?build=24.8.0&go=team_njd" });
  await tick(200);
  assert.deepEqual(opened, [["team", "NJD"]]);
  window.close();
}
{
  // the predictions live on the matches tab; a late redraw of the home screen is corrected once
  const telegram = fakeTelegram({ start_param: "predict" });
  const { window, document, opened, H } = makeApp({ telegram });
  await tick(200);
  assert.deepEqual(opened, [["tab", "broadcasts"]]);
  // a late redraw (not a tap) puts the first tab back
  document.querySelectorAll(".tab").forEach((x) => x.classList.toggle("active", x.dataset.tab === "games"));
  await tick(1300);
  assert.equal(H.currentTab(), "broadcasts", "opened again after the redraw");
  window.close();
}
{
  // garbage in the link changes nothing
  const telegram = fakeTelegram({ start_param: "login_abcdef" });
  const { window, opened } = makeApp({ telegram });
  await tick(200);
  assert.equal(opened.length, 0);
  window.close();
}

console.log("native v38 validation passed");
