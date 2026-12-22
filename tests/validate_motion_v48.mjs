// v48: the motions the owner chose on 2026-12-22 — the buttons as bars after a vote, the thick ring of the commentators, the line on
// top of a tab switch with the old screen kept in place; nothing moves with prefers-reduced-motion.
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { handleTelegramCenterV48, SCRIPT_PATH, BUILD } from "../cloudflare-worker/src/telegram-center-v48-motion.js";
import { handleTelegramCenterV47, SCRIPT_PATH as V47_PATH } from "../cloudflare-worker/src/telegram-center-v47-voters.js";
import { predictionsApp } from "../cloudflare-worker/src/telegram-center-v29-predictions-ui.js";
import { handleTeamCurrentRequest } from "../cloudflare-worker/src/team-current-routes.js";

const tick = (ms = 0) => new Promise((r) => setTimeout(r, ms));
const text = (el) => (el ? el.textContent.replace(/\s+/g, " ").trim() : "");
const windows = [];

// ---- the script and its place in the app ---------------------------------------------------------------------------------------
const res = handleTelegramCenterV48(new Request(`https://x.test${SCRIPT_PATH}`), SCRIPT_PATH);
assert.equal(res.headers.get("Content-Type"), "application/javascript; charset=utf-8");
const V48 = await res.text();
new Function(V48); // it parses
assert.match(V48, /^\(function\(\)\{const __name=/, "wrapped like the other layers");
assert.equal(handleTelegramCenterV48(new Request(`https://x.test${SCRIPT_PATH}`, { method: "POST" }), SCRIPT_PATH).status, 405);
assert.equal(handleTelegramCenterV48(new Request("https://x.test/other"), "/other"), null);
const shell = await (await handleTeamCurrentRequest(new Request("https://x.test/app"), {}, "/app")).text();
const at = (s) => shell.indexOf(s);
assert.ok(at(`/telegram-app/v48-motion.js?build=${BUILD}`) > 0, "the script is in the app");
assert.ok(at("/telegram-app/v48-motion.js") < at("/telegram-app/v29-predict.js") && at("/telegram-app/v48-motion.js") < at("/telegram-app/v37-week.js") && at("/telegram-app/v48-motion.js") < at("/telegram-app/v42-shell.js"), "before the layers that ask for it");
assert.equal((await handleTeamCurrentRequest(new Request(`https://x.test${SCRIPT_PATH}`), {}, SCRIPT_PATH)).status, 200, "reachable through the main router");
const V47 = await (await handleTelegramCenterV47(new Request(`https://x.test${V47_PATH}`), {}, V47_PATH)).text();

function makeWindow({ reduce = false, html = '<main id="view"></main>' } = {}) {
  const dom = new JSDOM(`<!doctype html><html><head></head><body>${html}</body></html>`, { url: "https://x.test/app", runScripts: "outside-only", pretendToBeVisual: true });
  const { window } = dom;
  windows.push(window);
  window.matchMedia = (q) => ({ matches: reduce && /reduce/.test(q), addEventListener() {}, removeEventListener() {} });
  return window;
}

// ---- 1. the buttons as bars after one's own pick (v29, the step «done») ---------------------------------------------------------
const CIRCLES = { n: 5, rest: 3, circles: [{ photo_url: "https://x.test/a.jpg", initials: null, host: true, me: false }, { photo_url: null, initials: "ИП", host: false, me: true }] };
for (const reduce of [false, true]) {
  const window = makeWindow({ reduce });
  window.HOHV15 = { esc: (v) => String(v), state: { profile: false }, currentTab: () => "games", tabsVisible: () => true, view: () => window.document.getElementById("view"), api: async () => ({ ok: true, games: [] }) };
  window.eval(V47);
  window.eval(V48);
  window.eval(`(function(){const __name=(t)=>t;(${predictionsApp.toString()})();})();`);
  const S = window.HOHV29;
  const team = (tri) => ({ tri, name_ru: tri, logo: "" });
  const game = { game_pk: 7, start: new Date(Date.now() + 3600000).toISOString(), open: true, away: team("UTA"), home: team("EDM"), votes: { total: 8, home: 6, away: 2 }, my: { pick: "home" }, settled: null, voters: { away: CIRCLES, home: CIRCLES } };
  S.state.stage.set(7, "done");
  const draw = (g = game, mode = "full") => { const d = window.document.getElementById("view"); d.innerHTML = S.voteHtml(g, mode); return d; };
  window.HOHV48.begin("p7"); // what setStage(pk, null) does when the score is saved or skipped
  let box = draw();
  const bars = [...box.querySelectorAll(".v29Split.v29Scales > .v29Scale")];
  assert.equal(bars.length, 2, "the two buttons stay");
  assert.ok(!box.querySelector(".v47Pie"), "no donut any more");
  assert.ok(bars.every((b) => b.tagName === "DIV" && !b.hasAttribute("data-v29-pick")), "a tap on a bar votes nothing");
  assert.deepEqual(bars.map((b) => b.querySelector(".v48Fill").style.width), ["25%", "75%"], "each filled to its share");
  assert.deepEqual(bars.map((b) => b.querySelector(".v48Fill").classList.contains("me")), [false, true], "mine orange, the other blue");
  assert.ok(bars[1].classList.contains("mine") && text(bars[1].querySelector(".v29Tick")) === "✓" && !bars[0].querySelector(".v29Tick"), "the tick on mine");
  assert.equal(bars[0].getAttribute("aria-label"), "UTA 25%");
  assert.equal(bars[1].getAttribute("aria-label"), "EDM 75%, ваш прогноз");
  const under = [...box.querySelectorAll(".v29ScaleWho > .v29ScaleSide")];
  assert.equal(box.querySelector(".v29Split").nextElementSibling.className, "v29ScaleWho", "the circles in a row right under the buttons");
  assert.equal(under.length, 2);
  assert.equal(under[0].querySelectorAll(".v48Rise .v47Av").length, 2, "the circles under each button");
  assert.ok(under[0].hasAttribute("data-v47-hold"), "a long press on them shows who voted");
  assert.ok(under[0].querySelector(".v47Av.host") && text(under[0].querySelector(".v47More")) === "+3", "at most 3, then +N");
  assert.ok(box.querySelector(".v29ScaleWho").nextElementSibling.classList.contains("v29Done"), "my pick and «Изменить» under them");
  if (!reduce) {
    assert.ok(bars.every((b) => b.querySelector(".v48Fill").classList.contains("go")), "right after the vote the fill moves");
    assert.match(box.querySelector(".v29ScaleWho .v48Rise").getAttribute("style"), /^--v48d:-\d+ms$/, "the circles come in after it");
    assert.deepEqual(bars.map((b) => b.querySelector("[data-v48-n]").dataset.v48N), ["25", "75"]);
    await tick(40);
    const n = Number(text(box.querySelector(".v29Scale.mine [data-v48-n]")).replace("%", ""));
    assert.ok(n < 75, `the number counts up from 0 (now ${n})`);
    // a repaint in the middle goes on from where it was, it does not start again
    await tick(200);
    box = draw();
    const delay = Number(box.querySelector(".v29Scale.mine .v48Fill").style.animationDelay.replace(/ms$/, ""));
    assert.ok(delay <= -200, `the fill goes on (${delay} ms)`);
    await tick(1500);
    assert.equal(text(window.document.querySelector(".v29Scale.mine .v29Pc")), "75%", "the number ends at the share");
    box = draw();
    assert.ok(!box.querySelector(".v48Fill.go") && !box.querySelector("[data-v48-n]") && !box.querySelector(".v48Rise[style]"), "later it is simply there");
  } else {
    assert.ok(!box.querySelector(".v48Fill.go") && !box.querySelector("[data-v48-n]") && !box.querySelector(".v48Rise[style]"), "reduced motion: everything in place at once");
    assert.deepEqual([...box.querySelectorAll(".v29Pc")].map(text), ["25%", "75%"]);
  }
  // v49 (the owner, 2026-12-22): three votes are a scale too, the two shares make 100
  box = draw({ ...game, votes: { total: 3, home: 2, away: 1 } });
  assert.equal(box.querySelectorAll(".v29Scale").length, 2);
  assert.deepEqual([...box.querySelectorAll(".v29Scale")].map((b) => b.getAttribute("aria-label").match(/\d+%/)[0]), ["33%", "67%"], "three votes: 33% and 67%");
  assert.ok(box.querySelector(".v29Scale.mine .v29Tick") && box.querySelector(".v29ScaleWho .v47Av"));
  // the narrow list of «Матчи»: the bars without circles
  box = draw(game, "list");
  assert.ok(box.querySelector(".v29Scales.slim") && !box.querySelector(".v47Av"));
  assert.equal(box.querySelector(".v29Tally"), null, "after one's own pick: no even scale");
  // v49: before one's own pick the server keeps the shares back; an even scale says how many voted
  const before = { ...game, my: null, voters: null, votes: { total: 3, home: null, away: null } };
  for (const [total, want] of [[3, "3 голоса · доли откроются после вашего прогноза"], [1, "1 голос · доли откроются после вашего прогноза"], [11, "11 голосов · доли откроются после вашего прогноза"], [0, "Пока никто не голосовал — будьте первым"]]) {
    box = draw({ ...before, votes: { total, home: null, away: null } });
    assert.equal(text(box.querySelector(".v29Tally small")), want);
    assert.equal(box.querySelectorAll(".v29Tally i b").length, 2, "two even halves");
    assert.ok(!box.querySelector(".v29Pc,.v29Share,.v48Fill"), "no shares before the pick");
  }
  box = draw(before, "list");
  assert.equal(box.querySelector(".v29Tally"), null, "not in the narrow rows of «Матчи»");
  box = draw({ ...before, open: false });
  assert.equal(box.querySelector(".v29Tally"), null, "not on a closed game");
}

// ---- 2. the thick orange ring of a commentator, the circle the size of the fans' -------------------------------------------------
{
  const window = makeWindow();
  window.eval(V47);
  const css = window.document.getElementById("v47css").textContent;
  assert.match(css, /\.v47Av\.host\{box-shadow:0 0 0 1\.5px var\(--v47-ring,#14161f\),0 0 0 4\.5px #ff6a1a\}/, "3px of orange around a thin gap");
  assert.match(css, /html\.v15Light \.v47Av\.host\{box-shadow:0 0 0 1\.5px var\(--v47-ring,#fff\),0 0 0 4\.5px #ff6a1a\}/, "the light theme too");
  assert.ok(!/\.v47Av\.host\{[^}]*(width|height)/.test(css), "the same size as the fans");
  const wrap = window.document.createElement("div");
  wrap.innerHTML = window.HOHV47.who(CIRCLES);
  assert.deepEqual([...wrap.querySelectorAll(".v47Av")].map((a) => a.classList.contains("host")), [true, false], "only the commentator is ringed");
}

// ---- 3. the tab switch: the old screen stays, the line runs, the new tab comes in from the side ---------------------------------
{
  const window = makeWindow({ html: '<header id="v42Top"><b id="v42Title">Главное</b></header><main id="view"><section id="v37Week" class="card">старый экран</section><div class="v29Slot" data-v29-game="5"></div></main>' });
  const { document } = window;
  const sheet = document.createElement("style");
  sheet.textContent = "#view>#v37Week{color:red}#v42Top #v42Title{font-weight:900}@media (min-width:1px){#view .card{padding:3px}}.plain{color:blue}";
  document.head.appendChild(sheet);
  window.eval(V48);
  const M = window.HOHV48;
  assert.equal(M.tabStart(), true);
  const ghost = document.getElementById("v48Ghost");
  assert.ok(ghost && document.documentElement.classList.contains("v48Going"), "the picture of the old screen is up, the page under it hidden");
  assert.equal(text(ghost), "Главноестарый экран", "it shows what was there");
  assert.equal(document.getElementById("v37Week").closest("#v48Ghost"), null, "the layers still find the real elements by id");
  assert.equal(ghost.querySelectorAll("[data-v29-game]").length, 0, "the slots of the picture are not painted again");
  const gcss = document.getElementById("v48GhostCss").textContent;
  assert.match(gcss, /#v48g-view ?> ?#v48g-v37Week\s*\{\s*color: red;?\s*\}/, "the rules of the page dress the picture too");
  assert.match(gcss, /@media \(min-width: ?1px\)\s*\{\s*#v48g-view \.card/, "inside @media as well");
  assert.ok(!/plain/.test(gcss), "rules without those ids are not copied");
  assert.equal(document.getElementById("v48Bar").style.opacity, "1", "the line runs on top");
  // meanwhile the old app draws the new tab into the real page
  document.getElementById("view").innerHTML = "<section>новая вкладка</section>";
  M.tabEnd(1);
  assert.equal(document.getElementById("v48Ghost"), null, "the picture goes");
  assert.ok(!document.documentElement.classList.contains("v48Going"));
  assert.ok(document.documentElement.classList.contains("v48InR"), "the new tab comes in from the right (a tab to the right was tapped)");
  M.slide(-1);
  assert.ok(document.documentElement.classList.contains("v48InL") && !document.documentElement.classList.contains("v48InR"), "and from the left for a tab to the left");
  await tick(450);
  assert.ok(!document.documentElement.classList.contains("v48InL"), "the class goes once it is in");
  const mcss = document.getElementById("v48css").textContent;
  assert.ok(/\.v48Rise\[style\] \.v47Av,[^{]*\{animation:v48Pop/.test(mcss) && !/\.v48Rise \.v47Av/.test(mcss), "the circles move only right after a vote, never on a later repaint");
  assert.match(mcss, /@keyframes v48InR\{from\{opacity:0;transform:translateX\(30px\)\}/, "about 30px and a fade");
  assert.match(mcss, /html\.v48InR #view[^{]*\{animation:v48InR \.3s/, "0.3 s");
  assert.match(mcss, /@media \(prefers-reduced-motion:reduce\)\{[^}]*\.v48Fill\.go[^}]*html\.v48InR #view[^}]*\{animation:none!important\}#v48Bar\{display:none!important\}\}/, "reduced motion: no motion at all");
}
{
  // reduced motion: the old screen still waits for the new one whole, but nothing slides and no line runs
  const window = makeWindow({ reduce: true, html: '<main id="view"><p>старый</p></main>' });
  window.eval(V48);
  window.HOHV48.tabStart();
  assert.ok(window.document.getElementById("v48Ghost"), "the old screen stays until the new one is whole");
  assert.equal(window.document.getElementById("v48Bar"), null, "no line");
  window.HOHV48.tabEnd(1);
  assert.ok(!window.document.documentElement.classList.contains("v48InR"), "no slide");
}

for (const w of windows) w.close();
console.log("motion v48 validation passed");
