// v40: a guest of the web version sees one sign-in card on «Мои» (with an example of the profile) instead of three identical
// buttons, a one-line invitation on «Матчи»; the nickname for comments is asked in a sheet of the app, not in window.prompt.
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { handleTelegramCenterV40, SCRIPT_PATH, BUILD } from "../cloudflare-worker/src/telegram-center-v40-guest.js";
import { handleTeamCurrentRequest } from "../cloudflare-worker/src/team-current-routes.js";

const tick = (ms = 0) => new Promise((r) => setTimeout(r, ms));
const script = await (await handleTelegramCenterV40(new Request(`https://x.test${SCRIPT_PATH}`), {}, SCRIPT_PATH)).text();
assert.equal(await handleTelegramCenterV40(new Request("https://x.test/other"), {}, "/other"), null);
assert.equal((await handleTelegramCenterV40(new Request(`https://x.test${SCRIPT_PATH}`, { method: "POST" }), {}, SCRIPT_PATH)).status, 405);
assert.match(script, /^\(function\(\)\{const __name=/, "wrapped like the other layers");
assert.doesNotThrow(() => new Function(script), "valid browser script");
assert.doesNotMatch(script, /window\.prompt|[^.\w]alert\(/, "no system boxes of the browser");
{
  const shell = await (await handleTeamCurrentRequest(new Request("https://x.test/telegram-app-v24"), {}, "/telegram-app-v24")).text();
  const at = (s) => shell.indexOf(s);
  assert.ok(shell.includes(`/telegram-app/v40-guest.js?build=${BUILD}`), "the script is in the app");
  assert.ok(at("/telegram-app/v40-guest.js") > at("/telegram-app/v22.js"), "after the layer whose nickname prompt it replaces");
  assert.ok(at("/telegram-app/v40-guest.js") > at("/telegram-app/v39-me.js") && at("/telegram-app/v40-guest.js") < at("/telegram-app/game-follow.js"));
  assert.equal((await handleTeamCurrentRequest(new Request(`https://x.test${SCRIPT_PATH}`), {}, SCRIPT_PATH)).status, 200, "reachable through the main router");
}

const LOGIN = '<div class="hohNeedLogin"><p>Войдите через Telegram…</p><button class="hohLoginBtn" type="button" data-hoh-login><span class="ic"></span><span>Войти через Telegram</span></button></div>';
// «Мои» of a guest as the older layers draw it: three sign-in buttons
const MINE = `<section id="v29Me" class="v29Me"><div class="v29Card v29Prof"><div class="k">Твой профиль</div>${LOGIN}</div><div class="v29Card v29Board">Рейтинг болельщиков</div></section>
<section id="v35Hosts">Комментаторы HOH</section><section id="v35Ask" class="v35Card v35Ask"><b>Задай вопрос комментаторам</b>${LOGIN}</section>
<section id="hohAccount" class="hohAccount"><b>Войдите через Telegram</b>${LOGIN.replace(/<div class="hohNeedLogin">|<\/div>$/g, "")}</section><div id="v15Theme">Тема Центра</div>`;
const MATCHES = `<div id="v29MatchesHead" class="v29MatchesHead"><div class="v29Fx">Кто победит?</div>${LOGIN}</div><div class="v19BroadcastList"></div>`;

function makeApp({ telegram = false, auth = { signedIn: false }, tab = "follows", view = MINE, profile = { display_username: null }, put = null } = {}) {
  const html = `<!doctype html><html><head></head><body><div class="app">
<nav id="tabs">${["games", "broadcasts", "teams", "players", "follows"].map((t) => `<button class="tab${t === tab ? " active" : ""}" data-tab="${t}">${t}</button>`).join("")}</nav>
<main id="view">${view}</main></div></body></html>`;
  const dom = new JSDOM(html, { url: "https://x.test/telegram-app-v24", runScripts: "outside-only", pretendToBeVisual: true });
  const { window } = dom, { document } = window;
  const calls = [], logins = [];
  let prompts = 0;
  window.prompt = () => { prompts += 1; return "from_prompt"; };
  window.alert = () => { prompts += 1; };
  window.HOHV15 = {
    state: { profile: false },
    currentTab: () => document.querySelector(".tab.active")?.dataset.tab || "",
    api: async (url, opt) => {
      calls.push([opt?.method || "GET", url, opt?.body ? JSON.parse(opt.body) : null]);
      if (opt?.method === "PUT") { if (put) return put(JSON.parse(opt.body)); return { ok: true, profile: JSON.parse(opt.body) }; }
      if (profile === null) throw new Error("missing_telegram_init_data");
      return { ok: true, profile };
    },
  };
  // the older layer: its own way with window.prompt
  window.HOHEnsureCommentIdentity = async () => Boolean(window.prompt("Выберите ник"));
  if (telegram) window.Telegram = { WebApp: { initData: "user=1&hash=x" } };
  if (auth) window.HOHAuth = { signedIn: () => auth.signedIn, login: () => logins.push(1) };
  window.eval(script);
  const shown = (sel) => [...document.querySelectorAll(sel)].filter((el) => { for (let x = el; x && x.nodeType === 1; x = x.parentElement) if (window.getComputedStyle(x).display === "none") return false; return true; });
  return { window, document, calls, logins, shown, prompts: () => prompts, isGuest: () => document.documentElement.classList.contains("v40Guest") };
}

// ---- 1) «Мои» of a guest: one sign-in button, an example, the real leaderboard stays -----------------------------------------------
{
  const { window, document, shown, isGuest } = makeApp();
  assert.equal(isGuest(), true);
  const join = document.getElementById("v40Join");
  assert.ok(join, "the card of a guest");
  assert.equal(document.getElementById("view").firstElementChild, join, "on top of the screen");
  assert.equal(document.querySelectorAll("[data-hoh-login]").length, 4, "the older blocks are still in the page (they redraw themselves)…");
  assert.deepEqual(shown("[data-hoh-login]"), [join.querySelector("[data-hoh-login]")], "… but exactly one sign-in button is visible");
  assert.match(join.textContent, /пример/, "the sample numbers are marked as an example");
  assert.match(join.textContent, /Ур\. 3 · Знаток/);
  assert.match(join.textContent, /настоящий рейтинг болельщиков/);
  assert.equal(shown(".v29Board").length, 1, "the leaderboard with real leaders is visible");
  assert.equal(shown("#v35Hosts").length, 1, "the commentators too");
  assert.equal(shown("#v35Ask").length, 0);
  assert.equal(shown("#hohAccount").length, 0);
  // the older layers redraw their blocks: still one button, and the card is not built again and again
  document.getElementById("v29Me").innerHTML = `<div class="v29Card v29Prof">${LOGIN}</div><div class="v29Card v29Board">Рейтинг</div>`;
  await tick(250);
  assert.equal(document.getElementById("v40Join"), join, "not redrawn without a reason");
  assert.equal(shown("[data-hoh-login]").length, 1);
  // the profile block is created again above the card: the card returns to the top
  document.getElementById("v29Me").remove();
  document.getElementById("view").insertAdjacentHTML("afterbegin", `<section id="v29Me"><div class="v29Card v29Prof">${LOGIN}</div></section>`);
  await tick(250);
  assert.equal(document.getElementById("view").firstElementChild.id, "v40Join");
  assert.equal(document.querySelectorAll("#v40Join").length, 1);
  // the question of the week (v37) keeps itself the very first: the card stands after it and both come to rest
  document.getElementById("view").insertAdjacentHTML("afterbegin", '<section id="v37Week"></section>');
  window.HOHV40.paint();
  const rest = document.getElementById("v40Join");
  assert.deepEqual([...document.getElementById("view").children].slice(0, 2).map((x) => x.id), ["v37Week", "v40Join"]);
  window.HOHV40.paint();
  assert.equal(document.getElementById("v40Join"), rest, "not moved again");
  document.getElementById("v37Week").remove();
  // another tab: the card leaves
  document.querySelectorAll(".tab").forEach((t) => t.classList.toggle("active", t.dataset.tab === "games"));
  document.getElementById("view").innerHTML = '<section class="v27Home"></section>';
  await tick(250);
  assert.equal(document.getElementById("v40Join"), null);
  window.close();
}
{
  // the settings screen keeps its own account card (the only button there)
  const { window, document, shown } = makeApp({ view: `<div class="v22Settings"><section id="hohAccount" class="hohAccount">${LOGIN}</section></div>` });
  await tick(200);
  assert.equal(document.getElementById("v40Join"), null, "no card without the profile screen under it");
  assert.equal(shown("#hohAccount [data-hoh-login]").length, 1);
  window.close();
}

// ---- 2) «Матчи» of a guest: one line instead of the big card ----------------------------------------------------------------------
{
  const { window, document, shown } = makeApp({ tab: "broadcasts", view: MATCHES });
  const css = document.getElementById("v40css").textContent;
  assert.equal(document.getElementById("v40Join"), null);
  assert.equal(shown("#v29MatchesHead [data-hoh-login]").length, 1, "the button stays");
  assert.equal(shown("#v29MatchesHead .hohNeedLogin p").length, 0, "the long paragraph is gone");
  assert.equal(window.getComputedStyle(document.querySelector("#v29MatchesHead .hohNeedLogin")).display, "flex", "one line");
  assert.match(css, /#v29MatchesHead \.hohNeedLogin:before\{content:"Войдите, чтобы голосовать и копить очки"/);
  assert.match(css, /#v29MatchesHead \.hohNeedLogin \.hohLoginBtn\{width:auto/);
  window.close();
}

// ---- 3) signed in (Telegram or the web): nothing is hidden, no card ---------------------------------------------------------------
for (const opts of [{ telegram: true, auth: null }, { telegram: true }, { auth: { signedIn: true } }, { auth: null }]) {
  const { window, document, shown, isGuest } = makeApp(opts);
  await tick(200);
  assert.equal(isGuest(), false);
  assert.equal(document.getElementById("v40Join"), null);
  assert.equal(shown("[data-hoh-login]").length, 3, "the older blocks are shown as they are");
  window.close();
}

// ---- 4) the nickname: a sheet of the app ------------------------------------------------------------------------------------------
const sheet = (document) => document.getElementById("v40Nick");
const submit = (window, document, value) => {
  document.querySelector("#v40Nick input").value = value;
  document.querySelector("#v40Nick form").dispatchEvent(new window.Event("submit", { bubbles: true, cancelable: true }));
};
{
  // a nickname is already set: nothing is asked
  const { window, document, calls, prompts } = makeApp({ telegram: true, profile: { display_username: "ivan" } });
  assert.equal(await window.HOHEnsureCommentIdentity(), true);
  assert.equal(sheet(document), null);
  assert.deepEqual(calls, [["GET", "/api/telegram-center-v22/me", null]]);
  assert.equal(prompts(), 0);
  window.close();
}
{
  const taken = (body) => { if (body.display_username === "busy_one") throw new Error("username_taken"); return { ok: true }; };
  const { window, document, calls, prompts } = makeApp({ telegram: true, put: taken });
  const asked = window.HOHEnsureCommentIdentity();
  await tick(20);
  assert.ok(sheet(document), "the sheet of the app");
  assert.equal(sheet(document).querySelector("[role=dialog]").getAttribute("aria-modal"), "true");
  assert.equal(document.querySelector("#v40Nick input").maxLength, 24);
  const err = () => document.querySelector("#v40Nick .v40Err").textContent;
  // a wrong nickname is explained in the sheet, nothing is sent
  submit(window, document, "ab");
  await tick(10);
  assert.match(err(), /3–24 символа/);
  submit(window, document, "есть пробел");
  await tick(10);
  assert.match(err(), /3–24 символа/);
  assert.equal(calls.filter((c) => c[0] === "PUT").length, 0);
  // typing clears the message
  document.querySelector("#v40Nick input").dispatchEvent(new window.Event("input", { bubbles: true }));
  assert.equal(err(), "");
  // a taken nickname: the answer of the server in plain words, the sheet stays
  submit(window, document, "busy_one");
  await tick(20);
  assert.match(err(), /уже занят/);
  assert.ok(sheet(document));
  assert.equal(document.querySelector("#v40Nick button.go").disabled, false, "can be tried again");
  // a good one, with the @ people like to type
  submit(window, document, " @Иван_77 ");
  assert.equal(await asked, true);
  assert.deepEqual(calls.at(-1), ["PUT", "/api/telegram-center-v22/me", { display_username: "Иван_77" }]);
  assert.equal(sheet(document), null, "closed after saving");
  assert.equal(prompts(), 0, "no system box at any step");
  window.close();
}
{
  // «Отмена», a tap outside and Escape close the sheet: the comment is not sent
  for (const cancel of [
    (window, document) => document.querySelector("#v40Nick [data-v40-cancel]").click(),
    (window, document) => sheet(document).click(),
    (window, document) => document.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Escape", bubbles: true })),
  ]) {
    const { window, document, calls } = makeApp({ telegram: true });
    const asked = window.HOHEnsureCommentIdentity();
    await tick(20);
    cancel(window, document);
    assert.equal(await asked, false);
    assert.equal(sheet(document), null);
    assert.equal(calls.filter((c) => c[0] === "PUT").length, 0);
    window.close();
  }
}
{
  // a tap inside the sheet does not close it
  const { window, document } = makeApp({ telegram: true });
  const asked = window.HOHEnsureCommentIdentity();
  await tick(20);
  document.querySelector("#v40Nick h3").click();
  assert.ok(sheet(document));
  document.querySelector("#v40Nick [data-v40-cancel]").click();
  assert.equal(await asked, false);
  window.close();
}
{
  // a guest of the web version is offered to sign in; a failure of the server asks nothing
  const guest = makeApp();
  assert.equal(await guest.window.HOHEnsureCommentIdentity(), false);
  assert.equal(guest.logins.length, 1);
  assert.equal(sheet(guest.document), null);
  assert.equal(guest.calls.length, 0);
  guest.window.close();

  const broken = makeApp({ telegram: true, profile: null });
  assert.equal(await broken.window.HOHEnsureCommentIdentity(), false);
  assert.equal(sheet(broken.document), null);
  assert.equal(broken.prompts(), 0);
  broken.window.close();
}
{
  // a second copy of the script does not install twice
  const { window } = makeApp({ telegram: true });
  const first = window.HOHV40, fn = window.HOHEnsureCommentIdentity;
  window.eval(script);
  assert.equal(window.HOHV40, first);
  assert.equal(window.HOHEnsureCommentIdentity, fn);
  window.close();
}

console.log("guest v40 validation passed");
