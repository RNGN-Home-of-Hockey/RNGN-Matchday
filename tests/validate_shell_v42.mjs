// v42: the new look, the main one since 2026-12-14 — the tabs at the bottom (Главное · Матчи · Игра · Таблица · Я) that press the
// old tabs, «Игра» and «Я» as two views of the old "Мои", the week strip with the month calendar behind a tap, today's predictions
// in «Игра», the countdown in the match of the day. /app is the permanent address; the older addresses give the same page.
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { handleTelegramCenterV42, SCRIPT_PATH, APP_PATH, PREVIEW_PATH, CLASSIC_PATH, BUILD } from "../cloudflare-worker/src/telegram-center-v42-shell.js";
import { handleTeamCurrentRequest } from "../cloudflare-worker/src/team-current-routes.js";

const tick = (ms = 0) => new Promise((r) => setTimeout(r, ms));
const script = await (await handleTelegramCenterV42(new Request(`https://x.test${SCRIPT_PATH}`), {}, SCRIPT_PATH)).text();
assert.equal(await handleTelegramCenterV42(new Request("https://x.test/other"), {}, "/other"), null);
assert.equal((await handleTelegramCenterV42(new Request(`https://x.test${SCRIPT_PATH}`, { method: "POST" }), {}, SCRIPT_PATH)).status, 405);
assert.match(script, /^\(function\(\)\{const __name=/, "wrapped like the other layers");
assert.doesNotThrow(() => new Function(script), "valid browser script");

// ---- 0) the new look is the main one: every address of the app gives the same page, the look before v42 keeps its own address -------
{
  assert.equal(APP_PATH, "/app");
  assert.equal(PREVIEW_PATH, "/telegram-app-next");
  assert.equal(CLASSIC_PATH, "/telegram-app-classic");
  const page = async (path) => handleTeamCurrentRequest(new Request(`https://x.test${path}`), {}, path);
  const tag = `<script src="/telegram-app/v42-shell.js?build=${BUILD}"></script>`;
  const mainRes = await page(APP_PATH);
  assert.equal(mainRes.status, 200, "the permanent address without a version number");
  assert.equal(mainRes.headers.get("X-HOH-Look"), `v42-${BUILD}`);
  assert.equal(mainRes.headers.get("X-Robots-Tag"), null);
  assert.match(mainRes.headers.get("Cache-Control"), /no-store/, "the permanent address is never served stale");
  const main = await mainRes.text();
  const at = (s) => main.indexOf(s);
  assert.ok(main.includes(tag), "the script is in the app");
  assert.ok(at("/telegram-app/v42-shell.js") > at("/telegram-app/v41-first.js") && at("/telegram-app/v42-shell.js") < at("/telegram-app/game-follow.js"));
  // the menu button of the bot, the links of its messages, the old short address and the preview: the same page, no redirect
  // (a redirect could lose what Telegram passes to the app in the address)
  for (const path of ["/telegram-app-v24", "/telegram-app", PREVIEW_PATH]) {
    const res = await page(path);
    assert.equal(res.status, 200, `${path} answers itself`);
    assert.equal(await res.text(), main, `${path} gives the same app as ${APP_PATH}`);
    assert.equal(res.headers.get("X-HOH-Look"), `v42-${BUILD}`);
  }
  assert.equal((await handleTeamCurrentRequest(new Request("https://x.test/telegram-app-v24?build=24.8.0"), {}, "/telegram-app-v24")).status, 200, "the exact address of the menu button");
  const classicRes = await page(CLASSIC_PATH);
  assert.equal(classicRes.status, 200);
  assert.equal(classicRes.headers.get("X-HOH-Look"), "classic");
  assert.equal(classicRes.headers.get("X-Robots-Tag"), "noindex");
  const classic = await classicRes.text();
  assert.ok(!classic.includes("v42-shell"), "the look before v42 is kept for a comparison and as the way back");
  assert.equal(main.replace(tag, ""), classic, "the new look is the same app plus one layer");
  assert.equal((await page(SCRIPT_PATH)).status, 200, "reachable through the main router");
  assert.equal((await handleTeamCurrentRequest(new Request(`https://x.test${APP_PATH}`, { method: "POST" }), {}, APP_PATH))?.status ?? 404, 404, "only GET is a page");
}

const OLD_TABS = [["games", "Главное"], ["broadcasts", "Матчи"], ["teams", "Команды"], ["players", "Игроки"], ["follows", "Мои"]];
const FOLLOWS = `<section id="v40Join"></section><section id="v29Me"></section><section id="v34Box"></section><section id="v33Ach"></section>
<section id="v35Hosts"></section><section id="v37Week"></section><section id="v35Ask"></section><section id="hohAccount"></section>
<div id="v15Theme"></div><section class="v27Settings"></section><section id="v22ProfileCard"></section><div class="myRow">Миннесота</div>`;
const day = (d, cls, n) => `<button class="v19Day has ${cls}" data-v19-date="2026-12-${String(d).padStart(2, "0")}"><b>${d}</b><span class="v19Count">${n}</span></button>`;
const MATCHES = `<div class="v19Archive"><section class="v19Cal">${Array.from({ length: 31 }, (_, i) => day(i + 1, i + 1 === 14 ? "sel today" : i + 1 < 14 ? "past" : "", (i % 9) + 1)).join("")}</section>
<div class="v19DateTitle"><b>14 декабря 2026 г.</b></div><div class="v19BroadcastList"><article class="v19Broadcast" data-v19-game="1"></article></div></div>`;
const game = (pk, over = {}) => ({ game_pk: pk, start: new Date(Date.now() + 90 * 60000).toISOString(), state: "FUT", open: true, my: null,
  away: { tri: "EDM", name_ru: "Эдмонтон Ойлерз", logo: "https://assets.nhle.com/logos/nhl/svg/EDM_light.svg" },
  home: { tri: "MTL", name_ru: "Монреаль Канадиенс", logo: "https://assets.nhle.com/logos/nhl/svg/MTL_light.svg" }, ...over });

function makeApp({ view = "", slate = null } = {}) {
  const dom = new JSDOM(`<!doctype html><html><head></head><body><div class="app"><div class="v22NavRow"><nav class="tabs" id="tabs" style="display:grid">
${OLD_TABS.map(([id, label], i) => `<button class="tab${i ? "" : " active"}" data-tab="${id}">${label}</button>`).join("")}</nav>
<button id="v21SpoilerToggle"></button><button id="v22SettingsToggle"></button></div><main id="view">${view}</main></div></body></html>`,
    { url: `https://x.test${PREVIEW_PATH}`, runScripts: "outside-only", pretendToBeVisual: true });
  const { window } = dom, { document } = window;
  window.scrollTo = () => {};
  const pressed = [], asked = [];
  // the old app: a tap on a tab makes it the current one
  document.querySelectorAll(".tab").forEach((b) => b.addEventListener("click", () => {
    pressed.push(b.dataset.tab);
    document.querySelectorAll(".tab").forEach((x) => x.classList.toggle("active", x === b));
  }));
  window.HOHV15 = {
    state: {},
    currentTab: () => document.querySelector(".tab.active")?.dataset.tab || "",
    tabsVisible: () => window.getComputedStyle(document.getElementById("tabs")).display !== "none",
    api: async (url) => { asked.push(url); if (!slate) throw new Error("no data"); return slate; },
  };
  window.eval(script);
  const root = document.documentElement;
  const nav = (id) => document.querySelector(`#v42Nav [data-v42-tab="${id}"]`);
  const shown = (el) => window.getComputedStyle(el).display !== "none";
  return { window, document, root, nav, shown, pressed, asked };
}

// ---- 1) the bar at the bottom: five tabs, the old row is hidden but alive ---------------------------------------------------------------
{
  const { window, document, root, nav, shown, pressed } = makeApp();
  const buttons = [...document.querySelectorAll("#v42Nav button")];
  assert.deepEqual(buttons.map((b) => b.textContent.trim()), ["Главное", "Матчи", "Игра", "Таблица", "Я"]);
  assert.ok(buttons.every((b) => b.querySelector("svg")), "every tab has an icon");
  assert.equal(document.getElementById("v42Nav").parentNode, document.body, "outside the page that the older layers redraw");
  assert.ok(root.classList.contains("v42") && root.classList.contains("v42Root"));
  assert.equal(root.dataset.v42Tab, "home");
  assert.ok(nav("home").classList.contains("on"));
  assert.equal(nav("home").getAttribute("aria-current"), "page");
  assert.equal(nav("matches").getAttribute("aria-current"), null);
  assert.equal(shown(document.querySelector(".v22NavRow")), false, "the old row with the tabs, the eye and the gear is hidden");
  assert.equal(document.querySelectorAll("#tabs .tab").length, 5, "the old tabs stay in the page");
  assert.equal(document.getElementById("v42Title").textContent, "Сегодня в НХЛ");

  nav("matches").click();
  assert.deepEqual(pressed, ["broadcasts"], "the new tab presses the old one");
  assert.equal(root.dataset.v42Tab, "matches");
  assert.ok(nav("matches").classList.contains("on") && !nav("home").classList.contains("on"));
  assert.equal(document.getElementById("v42Title").textContent, "Матчи");

  nav("table").click();
  assert.deepEqual(pressed, ["broadcasts", "teams"]);
  assert.deepEqual([...document.querySelectorAll(".v42Seg button")].map((b) => `${b.textContent}:${b.classList.contains("on")}`), ["Команды:true", "Игроки:false"]);
  document.querySelector('.v42Seg [data-v42-sub="players"]').click();
  assert.deepEqual(pressed, ["broadcasts", "teams", "players"], "the players live inside «Таблица»");
  assert.equal(root.dataset.v42Tab, "table");
  assert.ok(document.querySelector('.v42Seg [data-v42-sub="players"]').classList.contains("on"));
  nav("home").click();
  nav("table").click();
  assert.equal(pressed.at(-1), "players", "«Таблица» remembers what it showed");

  // an older layer (or a link from a message) presses an old tab itself: the bar follows
  document.querySelector('.tab[data-tab="broadcasts"]').click();
  await tick(120);
  assert.equal(root.dataset.v42Tab, "matches");
  document.querySelector('.tab[data-tab="follows"]').click();
  await tick(120);
  assert.equal(root.dataset.v42Tab, "game", "the level, the streak and the rating are in «Игра»");

  // an inner page (a match, a player): the bar and the title step aside, the way back returns them
  document.getElementById("tabs").style.display = "none";
  window.HOHV42.sync();
  assert.ok(!root.classList.contains("v42Root"));
  assert.equal(shown(document.getElementById("v42Nav")), false);
  assert.equal(shown(document.getElementById("v42Top")), false);
  document.getElementById("tabs").style.display = "grid";
  window.HOHV42.sync();
  assert.equal(shown(document.getElementById("v42Nav")), true);

  // a second copy of the script does not install twice
  const first = window.HOHV42;
  window.eval(script);
  assert.equal(window.HOHV42, first);
  assert.equal(document.querySelectorAll("#v42Nav").length, 1);
  assert.equal(document.querySelectorAll("#v42css").length, 1);
  window.close();
}

// ---- 2) «Игра» and «Я»: two views of the old "Мои" ---------------------------------------------------------------------------------
{
  const slate = { ok: true, date: "2026-12-14", signed_in: true, games: [game(11), game(12, { my: { pick: "home" } }), game(13, { open: false, state: "LIVE" })] };
  const { window, document, root, nav, shown, pressed, asked } = makeApp({ view: FOLLOWS, slate });
  const el = (sel) => document.querySelector(`#view > ${sel}`);
  const GAME = ["#v40Join", "#v29Me", "#v34Box", "#v33Ach", "#v35Hosts", "#v37Week", "#v35Ask"];
  const ME = ["#hohAccount", "#v15Theme", ".v27Settings", "#v22ProfileCard", ".myRow"];

  nav("game").click();
  assert.deepEqual(pressed, ["follows"]);
  assert.equal(root.dataset.v42Tab, "game");
  for (const s of GAME) assert.equal(shown(el(s)), true, `${s} is a part of the game`);
  for (const s of ME) assert.equal(shown(el(s)), false, `${s} belongs to «Я»`);
  await tick(150);
  assert.deepEqual(asked, ["/api/telegram-center-v29/slate"], "one request for today's games");
  const box = document.getElementById("v42Game");
  assert.ok(box && box.closest("#v42Top"), "today's predictions are above the old blocks, outside the redrawn page");
  assert.match(box.textContent, /Прогнозы на сегодня/);
  assert.match(box.querySelector(".v42CardHead span").textContent, /осталось 1 из 2/);
  assert.deepEqual([...box.querySelectorAll(".v29Slot.v29CardSlot")].map((x) => x.dataset.v29Game), ["11", "12", "13"], "the predictions layer draws its buttons in these slots");
  assert.match(box.querySelector(".v42PickTeams").textContent, /Эдмонтон Ойлерз.*Монреаль Канадиенс/s);
  assert.equal(nav("game").querySelector("i").textContent, "1", "the badge: predictions still to make");
  // the buttons drawn inside by the other layer survive the next looks at the page
  box.querySelector(".v29Slot").innerHTML = "<button data-v29-pick=\"home\">MTL</button>";
  window.HOHV42.sync();
  await tick(150);
  assert.equal(document.querySelectorAll("#v42Game [data-v29-pick]").length, 1);

  nav("me").click();
  assert.deepEqual(pressed, ["follows"], "the same old tab: no second load");
  assert.equal(root.dataset.v42Tab, "me");
  assert.equal(document.getElementById("v42Title").textContent, "Я");
  for (const s of ME.slice(1)) assert.equal(shown(el(s)), true, `${s} is in «Я»`);
  for (const s of GAME) assert.equal(shown(el(s)), false, `${s} left «Я»`);
  assert.equal(document.getElementById("v42Game"), null);
  // no-spoilers moved here from the eye in the old row
  const row = document.querySelector("[data-v42-spoilers]");
  assert.equal(row.getAttribute("aria-checked"), "false");
  let eye = 0;
  document.getElementById("v21SpoilerToggle").addEventListener("click", () => { eye += 1; root.classList.toggle("hohNoSpoilers"); });
  row.click();
  await tick(120);
  assert.equal(eye, 1, "the old switch does the work");
  assert.equal(document.querySelector("[data-v42-spoilers]").getAttribute("aria-checked"), "true");

  // on an inner page nothing of it is hidden by these rules
  document.getElementById("tabs").style.display = "none";
  window.HOHV42.sync();
  assert.equal(shown(el("#v29Me")), true);
  assert.equal(shown(el("#v15Theme")), true);
  window.close();
}
{
  // a guest: the count of games instead of "left", no badge; no games — a plain line
  const { window, document, nav } = makeApp({ view: FOLLOWS, slate: { ok: true, signed_in: false, games: [game(21), game(22)] } });
  nav("game").click();
  await tick(150);
  assert.match(document.querySelector("#v42Game .v42CardHead span").textContent, /^2 матча$/);
  assert.equal(nav("game").querySelector("i"), null);
  window.close();
  const empty = makeApp({ view: FOLLOWS, slate: { ok: true, signed_in: true, games: [] } });
  empty.nav("game").click();
  await tick(150);
  assert.match(empty.document.getElementById("v42Game").textContent, /Сегодня матчей нет/);
  empty.window.close();
  // the data did not come: the block is not shown, the old blocks stay
  const failed = makeApp({ view: FOLLOWS });
  failed.nav("game").click();
  await tick(150);
  assert.equal(failed.document.getElementById("v42Game"), null);
  assert.equal(failed.shown(failed.document.querySelector("#view > #v29Me")), true);
  failed.window.close();
}

// ---- 3) «Матчи»: the week strip first, the month by a tap -------------------------------------------------------------------------------
{
  const { window, document, root, nav, shown } = makeApp({ view: MATCHES });
  nav("matches").click();
  const cal = document.querySelector("#view .v19Cal");
  assert.equal(shown(cal), false, "the month calendar no longer takes the first screen");
  const chips = [...document.querySelectorAll("#v42Week [data-v42-date]")];
  assert.deepEqual(chips.map((b) => b.dataset.v42Date.slice(8)), ["13", "14", "15", "16", "17", "18", "19"], "yesterday, today and five days ahead");
  assert.deepEqual(chips.map((b) => b.querySelector("small").textContent), ["Вс", "Пн", "Вт", "Ср", "Чт", "Пт", "Сб"]);
  assert.equal(chips[1].className, "sel today");
  assert.equal(chips[1].getAttribute("aria-pressed"), "true");
  assert.equal(chips[2].querySelector("em").textContent, cal.querySelector('[data-v19-date="2026-12-15"] .v19Count').textContent, "the number of games of the day");
  let picked = "";
  cal.addEventListener("click", (e) => {
    const b = e.target.closest("[data-v19-date]");
    if (!b) return;
    picked = b.dataset.v19Date;
    cal.querySelectorAll(".v19Day").forEach((x) => x.classList.toggle("sel", x === b));
  });
  chips[2].click();
  assert.equal(picked, "2026-12-15", "a chip presses the day of the old calendar");
  assert.equal(document.querySelector('#v42Week [data-v42-date="2026-12-15"]').className, "sel");

  const month = () => document.querySelector("#v42Week [data-v42-month]");
  month().click();
  assert.ok(root.classList.contains("v42CalOpen"));
  assert.equal(shown(cal), true, "the month opens by a tap");
  assert.equal(month().getAttribute("aria-expanded"), "true");
  // a far day picked in the month: the calendar closes, the strip shows the week of that day from its Monday
  cal.querySelector('[data-v19-date="2026-12-30"]').click();
  await tick(120);
  assert.ok(!root.classList.contains("v42CalOpen"));
  assert.deepEqual([...document.querySelectorAll("#v42Week [data-v42-date]")].map((b) => `${b.dataset.v42Date.slice(5)}${b.disabled ? "x" : ""}`), ["12-28", "12-29", "12-30", "12-31", "01-01x", "01-02x", "01-03x"]);
  month().click();
  nav("home").click();
  assert.ok(!root.classList.contains("v42CalOpen"), "the open month does not leak to other tabs");
  window.close();
}

// ---- 4) the match of the day: how long until the start ----------------------------------------------------------------------------------
{
  const HERO = `<section class="v27Home"><div class="v27Sec" data-sec="hero" style="order:4"><article class="v27Hero" data-game="31"><div class="v27HeroBody"><div class="v27HeroTeams"><div class="v27HeroMid"><span class="lab">Матч дня</span><strong>03:30</strong><small>завтра</small></div></div></div></article></div></section>`;
  const { window, document, asked } = makeApp({ view: HERO, slate: { ok: true, signed_in: false, games: [game(31)] } });
  await tick(150);
  assert.deepEqual(asked, ["/api/telegram-center-v29/slate"]);
  assert.equal(document.querySelector(".v27HeroMid .v42Count").textContent, "через 1 ч 30 мин");
  window.HOHV42.sync();
  assert.equal(document.querySelectorAll(".v42Count").length, 1);
  const left = window.HOHV42.leftText, now = Date.UTC(2026, 11, 14, 12, 0, 0);
  assert.equal(left("2026-12-14T12:12:00Z", now), "через 12 мин");
  assert.equal(left("2026-12-14T15:00:00Z", now), "через 3 ч");
  assert.equal(left("2026-12-15T06:26:00Z", now), "через 18 ч 26 мин");
  assert.equal(left("2026-12-14T11:59:00Z", now), "", "a game that has started has no countdown");
  assert.equal(left("2026-12-16T12:00:00Z", now), "", "nor a game more than a day away");
  assert.equal(left("not a date", now), "");
  // the game went live: the countdown leaves
  window.HOHV42.state.slate.games[0].state = "LIVE";
  window.HOHV42.sync();
  assert.equal(document.querySelector(".v42Count"), null);
  window.close();
}

// ---- 5) one accent and the home order are in the styles ---------------------------------------------------------------------------------
{
  const { window, document } = makeApp();
  const css = document.getElementById("v42css").textContent;
  assert.match(css, /html\.v42\{--lav:#ff5a00/, "the old lavender accent becomes the orange of HOH");
  assert.match(css, /html\.v42 \.v27Home>#v39Me\{order:-3!important\}/, "the personal strip is first");
  assert.match(css, /html\.v42 \.v27Home>\.v27Sec\[data-sec="hero"\][^{]*\{order:-2!important\}/, "the match of the day is right under it");
  assert.match(css, /env\(safe-area-inset-bottom/, "the bar keeps above the home indicator");
  assert.ok(!/Winline|v29-bet/i.test(css), "the partner's line is not touched");
  window.close();
}

// a signed-in row with a pick keeps the team names: the pick goes under them, not instead of them
{
  const { shellApp } = await import("../cloudflare-worker/src/telegram-center-v42-shell-ui.js");
  assert.match(shellApp.toString(), /\.v19Broadcast:has\(\.v29Vote:is\(\[data-v29-stage="done"\],\[data-v29-stage="score"\]\)\)\{grid-template-columns:minmax\(0,1fr\)!important\}/);
  assert.match(shellApp.toString(), /\.v29Seg button\.on,\.v34Btns button,\.v35Send,\.v35Av,\.v37Tag\)\{background:#ff5a00!important/, "one accent on the signed-in blocks");
}

console.log("shell v42 validation passed");
