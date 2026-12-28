// «Трибуна» (2026-12-14, the owner: «Матчи» and «Игра» were the same list of today's games twice). The tab is the fan's place now:
// «Мой сезон» (the place of the week, the streak, the accuracy, the level), one button «Играть», today's predictions as cards
// (one game a screen, the vote drawn by the predictions layer in its slot), a «＋ Прогноз» in «Матчи» opens the card of that game.
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { handleTelegramCenterV42, SCRIPT_PATH, PREVIEW_PATH } from "../cloudflare-worker/src/telegram-center-v42-shell.js";

const tick = (ms = 0) => new Promise((r) => setTimeout(r, ms));
const script = await (await handleTelegramCenterV42(new Request(`https://x.test${SCRIPT_PATH}`), {}, SCRIPT_PATH)).text();

const OLD_TABS = [["games", "Главное"], ["broadcasts", "Матчи"], ["teams", "Команды"], ["players", "Игроки"], ["follows", "Мои"]];
const PROF = '<div class="v29Card v29Prof"><div class="k">Твой профиль</div><div class="top">Знаток</div><div class="xp">340 XP</div><div class="v29Bar"><i></i></div><div class="v29Stats">12 прогнозов</div><div class="v29Better">точнее, чем у 63%</div><div class="v29Streak">🔥 4 подряд</div><div class="v29Opt">Утренний итог</div><button class="v29More" data-v29-rules>Как начисляются очки</button></div>';
const FOLLOWS = `<section id="v40Join"></section><section id="v29Me">${PROF}<div class="v29Card v29Board">Рейтинг болельщиков</div></section><section id="v33Ach"></section><section id="v35Hosts"></section><section id="v37Week"></section><section id="v35Ask"></section><section id="hohAccount"></section><div id="v15Theme"></div>`;
const team = (tri, name) => ({ tri, name_ru: name, logo: `https://assets.nhle.com/logos/nhl/svg/${tri}_light.svg` });
const game = (pk, over = {}) => ({ game_pk: pk, start: new Date(Date.now() + 90 * 60000).toISOString(), state: "FUT", open: true, my: null,
  away: team("EDM", "Эдмонтон Ойлерз"), home: team("MTL", "Монреаль Канадиенс"), ...over });
const ME = {
  "/api/telegram-center-v22/me": { ok: true, user: { id: 7, first_name: "Игорь" }, profile: { display_username: "Знамя" } },
  "/api/telegram-center-v29/me": {
    ok: true, level: { n: 3, name: "Знаток", xp: 340, progress: 0.62, to_next: 45, next: { n: 4, name: "Эксперт" } },
    stats: { total: 12, settled: 11, correct: 7, pending: 1, accuracy: 64 }, ranks: { week: { rank: 12, players: 80 }, month: null, season: null },
    streak: { current: 4, best: 6, stars: 1 },
    recent: [{ result: "win", away_tri: "BOS", home_tri: "CAR" }, { result: "loss", away_tri: "CBJ", home_tri: "NYR" }, { result: "win", away_tri: "ANA", home_tri: "TOR" }],
  },
};

function makeApp({ view = FOLLOWS, slate = null, answers = {}, signed = true } = {}) {
  const dom = new JSDOM(`<!doctype html><html><head></head><body><div class="app"><div class="v22NavRow"><nav class="tabs" id="tabs" style="display:grid">
${OLD_TABS.map(([id, label], i) => `<button class="tab${i ? "" : " active"}" data-tab="${id}">${label}</button>`).join("")}</nav>
<button id="v21SpoilerToggle"></button></div><main id="view">${view}</main></div></body></html>`,
    { url: `https://x.test${PREVIEW_PATH}`, runScripts: "outside-only", pretendToBeVisual: true });
  const { window } = dom, { document } = window;
  window.scrollTo = () => {};
  const asked = [];
  document.querySelectorAll(".tab").forEach((b) => b.addEventListener("click", () => {
    document.querySelectorAll(".tab").forEach((x) => x.classList.toggle("active", x === b));
  }));
  window.HOHV15 = {
    state: {},
    currentTab: () => document.querySelector(".tab.active")?.dataset.tab || "",
    tabsVisible: () => window.getComputedStyle(document.getElementById("tabs")).display !== "none",
    api: async (url) => { asked.push(url); if (url in answers) return answers[url]; if (!slate) throw new Error("no data"); return slate; },
  };
  window.HOHAuth = { signedIn: () => signed, user: () => (signed ? { id: 7, first_name: "Игорь" } : null), button: (l) => `<button data-hoh-login>${l}</button>` };
  window.eval(script);
  const root = document.documentElement;
  const nav = (id) => document.querySelector(`#v42Nav [data-v42-tab="${id}"]`);
  const shown = (el) => Boolean(el) && window.getComputedStyle(el).display !== "none";
  const bar = () => document.getElementById("v42Bar");
  return { window, document, root, nav, shown, bar, asked };
}

// ---- 1) the tab is «Трибуна»; «Мой сезон» says the place, the streak, the accuracy and the level big -----------------------------
{
  const slate = { ok: true, signed_in: true, games: [game(11, { my: { pick: "home" } }), game(12), game(13), game(14, { open: false, state: "LIVE" })] };
  const { window, document, root, nav, shown, bar, asked } = makeApp({ slate, answers: ME });
  assert.equal(nav("game").textContent.trim(), "Трибуна");
  nav("game").click();
  await tick(150);
  assert.equal(document.getElementById("v42Title").textContent, "Трибуна");
  assert.ok(asked.includes("/api/telegram-center-v29/me") && asked.includes("/api/telegram-center-v29/slate"));
  const season = bar().querySelector(".v42Season");
  assert.ok(season, "«Мой сезон» on top");
  assert.match(season.querySelector(".v42CardHead").textContent, /Мой сезон.*Ур\. 3 · Знаток/s);
  assert.deepEqual([...season.querySelectorAll(".v42Nums b")].map((b) => b.textContent), ["#12", "4", "64%"], "the place of the week, the streak, the accuracy");
  assert.equal(season.querySelector(".v42Lvl i").style.width, "62%");
  assert.match(season.textContent, /До уровня 4 · Эксперт: 45 XP/);
  assert.match(season.querySelector(".v42Form").textContent, /Последние 3: угадано 2/);
  assert.equal(season.querySelectorAll(".v42Form i.w").length, 2);
  // the older profile card under it keeps the settings and the rules, not the same numbers again
  assert.ok(root.classList.contains("v42Season"));
  const prof = document.querySelector("#v29Me .v29Prof");
  for (const sel of [".k", ".top", ".xp", ".v29Bar", ".v29Stats", ".v29Streak"]) assert.equal(shown(prof.querySelector(`:scope > ${sel}`)), false, `${sel} is said by «Мой сезон»`);
  for (const sel of [".v29Better", ".v29Opt", "[data-v29-rules]"]) assert.equal(shown(prof.querySelector(sel)), true, `${sel} stays`);
  assert.equal(shown(document.querySelector("#v29Me .v29Board")), true, "the rating of the fans stays");

  // the button instead of the second list of today's games
  const play = bar().querySelector("[data-v42-play]");
  assert.match(play.textContent, /Прогнозы на сегодня/);
  assert.match(play.querySelector("small").textContent, /^Осталось 2 из 3 · первый через 1 ч 30 мин$/);
  assert.equal(play.querySelector("em").textContent, "Играть ›");
  assert.equal(nav("game").querySelector("i").textContent, "2");

  // ---- 2) the cards: one game a screen, the page under them is hidden ----------------------------------------------------------------
  play.click();
  await tick(20);
  const deck = () => document.getElementById("v42Deck");
  assert.ok(root.classList.contains("v42DeckOpen"));
  assert.equal(shown(document.getElementById("view")), false, "the page under the cards is hidden");
  assert.equal(deck().dataset.v42At, "1", "the first game still to predict");
  assert.equal(deck().querySelector(".v42DeckTop span").textContent, "Матч 2 из 4");
  assert.deepEqual([...deck().querySelectorAll(".v42Steps i")].map((i) => i.className), ["my", "on", "", ""], "the strip: done, here, ahead");
  assert.match(deck().querySelector(".v42Duel").textContent, /Эдмонтон Ойлерз.*vs.*Монреаль Канадиенс/s);
  assert.ok(deck().querySelector('.v42Duel img[src$="EDM_light.svg"]'));
  assert.match(deck().querySelector(".v42When").textContent, /^Сегодня \d\d:\d\d · через 1 ч 30 мин$/);
  assert.deepEqual([...deck().querySelectorAll(".v29Slot.v29CardSlot")].map((x) => x.dataset.v29Game), ["12"], "the predictions layer draws the vote of this game");
  assert.equal(deck().querySelector('[data-v42-deck="prev"]').disabled, false);
  assert.equal(deck().querySelector('[data-v42-deck="prev"]').textContent, "‹ Матч 1", "not a second «Назад» beside the one of the exact score");
  // the buttons drawn inside by the other layer survive the next looks at the page
  deck().querySelector(".v29Slot").innerHTML = '<button data-v29-pick="home">MTL</button>';
  window.HOHV42.sync();
  await tick(120);
  assert.equal(document.querySelectorAll("#v42Deck [data-v29-pick]").length, 1);

  deck().querySelector('[data-v42-deck="next"]').click();
  assert.equal(deck().dataset.v42At, "2");
  deck().querySelector('[data-v42-deck="prev"]').click();
  deck().querySelector('[data-v42-deck="prev"]').click();
  assert.equal(deck().dataset.v42At, "0");
  assert.equal(deck().querySelector('[data-v42-deck="prev"]').disabled, true);
  assert.equal(deck().querySelector('[data-v42-deck="prev"]').textContent, "", "the first card has nothing before it");
  assert.ok(deck().querySelector('[data-v42-deck="next"]').classList.contains("go"), "a game with my pick: «Дальше» is the main button");

  // a swipe: to the left the next game, to the right the previous one, a vertical move is a scroll
  const swipe = (dx, dy = 0) => {
    const el = deck().querySelector(".v42Duel");
    const t = (x, y) => ({ clientX: x, clientY: y });
    const start = new window.Event("touchstart", { bubbles: true }); start.touches = [t(200, 300)];
    const end = new window.Event("touchend", { bubbles: true }); end.changedTouches = [t(200 + dx, 300 + dy)];
    el.dispatchEvent(start); el.dispatchEvent(end);
  };
  swipe(-120);
  assert.equal(deck().dataset.v42At, "1");
  swipe(90);
  assert.equal(deck().dataset.v42At, "0");
  swipe(-70, 200);
  assert.equal(deck().dataset.v42At, "0", "a scroll is not a swipe");
  swipe(90);
  assert.equal(deck().dataset.v42At, "0", "no game before the first");

  // the last card: «Готово» closes the cards
  for (let k = 0; k < 3; k += 1) deck().querySelector('[data-v42-deck="next"]').click();
  const last = deck();
  assert.equal(last.dataset.v42At, "3");
  assert.match(last.querySelector(".v42When").textContent, /Матч идёт/);
  const done = last.querySelector('.v42DeckNav [data-v42-deck="close"]');
  assert.equal(done.textContent, "Готово");
  done.click();
  assert.equal(deck(), null);
  assert.ok(!root.classList.contains("v42DeckOpen"));
  assert.equal(shown(document.getElementById("view")), true);

  // «‹ Трибуна» and a tap on any tab close them too
  bar().querySelector("[data-v42-play]").click();
  deck().querySelector('.v42DeckTop [data-v42-deck="close"]').click();
  assert.equal(deck(), null);
  bar().querySelector("[data-v42-play]").click();
  nav("game").click();
  assert.equal(deck(), null, "a tap on «Трибуна» leads back to its first screen");
  bar().querySelector("[data-v42-play]").click();
  nav("home").click();
  assert.ok(!root.classList.contains("v42DeckOpen"));
  nav("game").click();
  await tick(120);
  assert.equal(deck(), null, "the cards do not wait for the return");
  window.close();
}

// ---- 3) all done; a guest; nothing to show ------------------------------------------------------------------------------------------
{
  const slate = { ok: true, signed_in: true, games: [game(21, { my: { pick: "away" } }), game(22, { my: { pick: "home" } })] };
  const { window, bar, nav } = makeApp({ slate, answers: ME });
  nav("game").click();
  await tick(150);
  const play = bar().querySelector("[data-v42-play]");
  assert.ok(play.classList.contains("done"));
  assert.equal(play.querySelector("small").textContent, "Все прогнозы сделаны ✓");
  assert.equal(play.querySelector("em").textContent, "Смотреть ›");
  assert.equal(nav("game").querySelector("i"), null);
  play.click();
  assert.equal(window.document.getElementById("v42Deck").dataset.v42At, "0", "nothing left: from the first game");
  window.close();
}
{
  const guest = makeApp({ slate: { ok: true, signed_in: false, games: [game(31), game(32)] }, answers: ME, signed: false });
  guest.nav("game").click();
  await tick(150);
  assert.equal(guest.bar().querySelector(".v42Season"), null, "a guest has no season yet: «Станьте игроком» stays below");
  assert.ok(!guest.asked.some((u) => /\/me$/.test(u)), "no profile is asked for a guest");
  assert.ok(!guest.root.classList.contains("v42Season"));
  assert.equal(guest.shown(guest.document.querySelector("#v29Me .v29Prof .v29Stats")), true);
  assert.match(guest.bar().querySelector("[data-v42-play] small").textContent, /^2 матча/);
  guest.bar().querySelector("[data-v42-play]").click();
  assert.ok(guest.document.querySelector('#v42Deck .v29Slot[data-v29-game="31"]'), "a guest sees the cards too: the vote asks to sign in");
  guest.window.close();
  const none = makeApp({ slate: { ok: true, signed_in: true, games: [] }, answers: ME });
  none.nav("game").click();
  await tick(150);
  assert.equal(none.bar().querySelector("[data-v42-play]"), null);
  assert.match(none.bar().textContent, /Сегодня матчей нет/);
  assert.ok(none.bar().querySelector(".v42Season"), "the season stays on a day without games");
  none.window.close();
}

// ---- 4) «＋ Прогноз» in «Матчи»: today's game opens its card, a game of another day opens the match --------------------------------
{
  const ROWS = `<div class="v19Archive"><section class="v19Cal"></section><div class="v19BroadcastList">
<article class="v19Broadcast" data-v19-game="41"><div class="v19BroadcastText"><div class="v29Slot v29CardSlot"><div class="v29Vote compact"><div class="v29Btns"><button data-v29-pick="away">EDM</button></div></div></div></div></article>
<article class="v19Broadcast" data-v19-game="99"><div class="v19BroadcastText"><div class="v29Slot v29CardSlot"><div class="v29Vote compact"><div class="v29Btns"><button data-v29-pick="away">BOS</button></div></div></div></div></article></div></div>`;
  const slate = { ok: true, signed_in: true, games: [game(40, { my: { pick: "home" } }), game(41)] };
  const { window, document, root, nav } = makeApp({ view: ROWS, slate, answers: ME });
  const opened = [];
  document.querySelectorAll(".v19Broadcast").forEach((r) => r.addEventListener("click", () => opened.push(r.dataset.v19Game)));
  nav("matches").click();
  await tick(150);
  const chip = (pk) => document.querySelector(`[data-v19-game="${pk}"] .v42PickChip`);
  assert.equal(chip("41").dataset.v42Pick, "41");
  assert.equal(chip("99").dataset.v42Pick, undefined, "not a game of today: no card for it");
  chip("99").click();
  assert.deepEqual(opened, ["99"], "it opens the match, where its vote is");
  assert.equal(root.dataset.v42Tab, "matches");
  chip("41").click();
  assert.deepEqual(opened, ["99"]);
  assert.equal(root.dataset.v42Tab, "game");
  await tick(150);
  assert.equal(document.getElementById("v42Deck").dataset.v42At, "1", "the card of the very game, not the first one");
  window.close();
}

// ---- 5) the look: the cards are dark in both themes, the partner's plaque is left as it is -------------------------------------------
{
  const { window, document } = makeApp();
  const css = document.getElementById("v42css").textContent;
  assert.match(css, /html\.v42 :is\(\.v42Season,#v42Deck\)\{[^}]*linear-gradient\(165deg,#1f1528,#0c0d14 72%\)/);
  assert.match(css, /html\.v42Root\.v42DeckOpen\[data-v42-tab="game"\] #view\{display:none!important\}/);
  assert.match(css, /#v42Deck \.v29Offer\{background:#fff6ef/, "the partner's plaque keeps its light card");
  assert.match(css, /#v42Deck\{[^}]*touch-action:pan-y/, "a vertical scroll stays with the page");
  assert.ok(!/#v42Game|\.v42Pick\{/.test(css), "the second list of today's games is gone");
  window.close();
}

console.log("tribune v42 validation passed");
