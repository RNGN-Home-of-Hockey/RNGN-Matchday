// v41: small fixes of the first screen — the first pictures of every block of the home screen load at once and the connection to
// the picture servers opens early; the round arrow over the text and the «КХЛ · скоро» button are hidden (their code is untouched).
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { handleTelegramCenterV41, SCRIPT_PATH, BUILD } from "../cloudflare-worker/src/telegram-center-v41-first.js";
import { handleTeamCurrentRequest } from "../cloudflare-worker/src/team-current-routes.js";

const tick = (ms = 0) => new Promise((r) => setTimeout(r, ms));
const script = await (await handleTelegramCenterV41(new Request(`https://x.test${SCRIPT_PATH}`), {}, SCRIPT_PATH)).text();
assert.equal(await handleTelegramCenterV41(new Request("https://x.test/other"), {}, "/other"), null);
assert.equal((await handleTelegramCenterV41(new Request(`https://x.test${SCRIPT_PATH}`, { method: "POST" }), {}, SCRIPT_PATH)).status, 405);
assert.match(script, /^\(function\(\)\{const __name=/, "wrapped like the other layers");
assert.doesNotThrow(() => new Function(script), "valid browser script");
{
  const shell = await (await handleTeamCurrentRequest(new Request("https://x.test/telegram-app-v24"), {}, "/telegram-app-v24")).text();
  const at = (s) => shell.indexOf(s);
  assert.ok(shell.includes(`/telegram-app/v41-first.js?build=${BUILD}`), "the script is in the app");
  assert.ok(at("/telegram-app/v41-first.js") > at("/telegram-app/v40-guest.js") && at("/telegram-app/v41-first.js") < at("/telegram-app/game-follow.js"));
  assert.equal((await handleTeamCurrentRequest(new Request(`https://x.test${SCRIPT_PATH}`), {}, SCRIPT_PATH)).status, 200, "reachable through the main router");
}

const photo = (n) => `<span class="ph"><i>К</i><img loading="lazy" decoding="async" src="https://assets.nhle.com/mugs/nhl/20262027/MIN/${8478000 + n}.png" alt=""></span>`;
const poster = (n) => `<div class="v27Poster"><img class="cover" loading="lazy" decoding="async" src="https://img.clips.test/p/${n}.jpg" alt=""></div>`;
const HOME = `<section class="v27Home"><div class="v27Sec" data-sec="strip" style="order:1"><img src="https://assets.nhle.com/logos/nhl/svg/EDM_light.svg" alt=""></div>
<div class="v27Sec" data-sec="russians" style="order:2">${Array.from({ length: 12 }, (_, i) => photo(i)).join("")}</div>
<div class="v27Sec" data-sec="goals" style="order:3">${Array.from({ length: 3 }, (_, i) => poster(i)).join("")}</div></section>`;

function makeApp({ home = HOME, storage = {} } = {}) {
  const dom = new JSDOM(`<!doctype html><html><head></head><body><main id="view">${home}</main>
<div class="v19League"><button class="on">НХЛ</button><button disabled>КХЛ · скоро</button></div><button id="v27More" class="v27More on"></button></body></html>`, { url: "https://x.test/telegram-app-v24", runScripts: "outside-only", pretendToBeVisual: true });
  const { window } = dom, { document } = window;
  for (const [k, v] of Object.entries(storage)) window.localStorage.setItem(k, v);
  window.HOHV15 = { state: {} };
  window.eval(script);
  const lazy = (sec) => [...document.querySelectorAll(`[data-sec="${sec}"] img`)].map((x) => x.getAttribute("loading"));
  const links = () => [...document.querySelectorAll('link[rel="preconnect"]')].map((x) => x.getAttribute("href"));
  return { window, document, lazy, links };
}

// ---- 1) the arrow and «КХЛ · скоро» are hidden, their elements stay -----------------------------------------------------------------
{
  const { window, document } = makeApp();
  const css = document.getElementById("v41css").textContent;
  assert.match(css, /#v27More\{display:none!important\}/);
  assert.match(css, /\.v19League\{display:none!important\}/);
  assert.equal(window.getComputedStyle(document.getElementById("v27More")).display, "none", "the arrow no longer covers the text and the odds");
  assert.equal(window.getComputedStyle(document.querySelector(".v19League")).display, "none", "no promise of a league that is not in the app");
  assert.equal(document.querySelectorAll(".v19League button").length, 2, "the older layer is not touched");
  window.close();
}

// ---- 2) the first pictures of every block load at once ---------------------------------------------------------------------------
{
  const { window, document, lazy, links } = makeApp();
  assert.deepEqual(lazy("russians"), [...Array(8).fill("eager"), ...Array(4).fill("lazy")], "the first eight at once, the end of a long shelf still waits");
  assert.deepEqual(lazy("goals"), ["eager", "eager", "eager"]);
  assert.deepEqual(lazy("strip"), [null], "a picture that was not lazy is left alone");
  assert.equal(document.querySelector('[data-sec="russians"] img').getAttribute("decoding"), "async");
  assert.deepEqual(links(), ["https://assets.nhle.com"], "the connection to the photo server opens with the app");
  assert.deepEqual(JSON.parse(window.localStorage.getItem("hoh-img-hosts-v41")), ["https://assets.nhle.com", "https://img.clips.test"], "the picture servers are remembered for the next start");
  // a block drawn later (the data came) is handled too
  document.querySelector(".v27Home").insertAdjacentHTML("beforeend", `<div class="v27Sec" data-sec="videos" style="order:6">${poster(7)}${poster(8)}</div>`);
  await tick(150);
  assert.deepEqual(lazy("videos"), ["eager", "eager"]);
  assert.equal(window.HOHV41.speed(), 0, "nothing left to change: no endless work");
  window.close();
}
{
  // the next start: the connections to the remembered servers open before any data
  const { window, links } = makeApp({ home: "", storage: { "hoh-img-hosts-v41": JSON.stringify(["https://assets.nhle.com", "https://img.clips.test"]) } });
  assert.deepEqual(links(), ["https://assets.nhle.com", "https://img.clips.test"]);
  window.close();
}
{
  // garbage in the storage opens nothing strange
  for (const bad of ["not json", JSON.stringify({ a: 1 }), JSON.stringify(["javascript:alert(1)", "http://plain.test", "https://ok.test/path", 5, "https://a.test", "https://b.test", "https://c.test", "https://d.test"])]) {
    const { window, links } = makeApp({ home: "", storage: { "hoh-img-hosts-v41": bad } });
    for (const href of links()) assert.match(href, /^https:\/\/[a-z0-9.-]+$/);
    assert.ok(links().length <= 4);
    window.close();
  }
}
{
  // other screens are not touched; a second copy of the script does not install twice
  const { window, document } = makeApp({ home: `<div class="v19BroadcastList"><img loading="lazy" src="https://assets.nhle.com/a.png"></div>` });
  assert.equal(document.querySelector(".v19BroadcastList img").getAttribute("loading"), "lazy");
  const first = window.HOHV41;
  window.eval(script);
  assert.equal(window.HOHV41, first);
  assert.equal(document.querySelectorAll("#v41css").length, 1);
  window.close();
}

console.log("first screen v41 validation passed");
