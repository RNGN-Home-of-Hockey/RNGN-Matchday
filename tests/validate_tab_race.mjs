// A quick tap on two tabs (the owner, 2026-12-22: «Главное», then at once «Матчи»): the answer for the first tab came late and
// overwrote the second one, so «Матчи» showed the old «Главное» (a raw date «2026-12-22» and VS between the teams). The same with
// «Таблица» → «Матчи» (the standings in «Матчи») and «Матчи» → «Таблица» (the calendar in «Таблица»). A late answer of a tab that is
// not shown any more is dropped now: the old app (v8) and the calendar of «Матчи» (v19) check `.tab.active` before they draw.
// The real page of v8 runs here with v15 core and v19 on top; the answers of the server come when the test says so.
import assert from "node:assert/strict";
import { JSDOM, VirtualConsole } from "jsdom";
import { handleTelegramCenterV8Ui } from "../cloudflare-worker/src/telegram-center-v8-ui.js";
import { handleTelegramCenterV15CoreUi } from "../cloudflare-worker/src/telegram-center-v15-core-ui.js";
import { handleTelegramCenterV19Ui } from "../cloudflare-worker/src/telegram-center-v19-ui.js";

const src = async (handler, path) => (await handler(new Request(`https://x.test${path}`), path)).text();
const page = await src(handleTelegramCenterV8Ui, "/telegram-app");
const core = await src(handleTelegramCenterV15CoreUi, "/telegram-app/v15-core.js");
const v19 = await src(handleTelegramCenterV19Ui, "/telegram-app/v19.js");
const tick = (ms = 20) => new Promise((r) => setTimeout(r, ms));

const today = new Date();
const iso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
const ANSWERS = {
  games: { games: [{ game_pk: 1, start_utc: `${iso}T00:00:00Z`, game_type: 2, away: { tri: "STL", name_ru: "Сент-Луис Блюз" }, home: { tri: "TBL", name_ru: "Тампа-Бэй Лайтнинг" }, away_tri: "STL", home_tri: "TBL", game_state: "FUT" }] },
  broadcasts: { games: [{ game_pk: 1, calendar_date: iso, start_utc: `${iso}T00:00:00Z`, away: { tri: "STL", name: "Сент-Луис" }, home: { tri: "TBL", name: "Тампа-Бэй" }, state: "FUT", broadcasts: [] }] },
  standings: { conferences: [{ key: "E", title: "Восток", divisions: [{ title: "Атлантика", rows: [{ tri: "TBL", name_ru: "Тампа-Бэй", gp: 1, w: 1, l: 0, otl: 0, pts: 2, division_rank: 1 }] }] }] },
};
const kind = (u) => (/\/games\?/.test(u) ? "games" : /\/broadcasts\?/.test(u) ? "broadcasts" : /\/standings/.test(u) ? "standings" : /\/players\?/.test(u) ? "players" : "other");

// one app; every request waits until the test lets its answer go
function boot() {
  const held = [];
  const errors = [];
  const vc = new VirtualConsole();
  vc.on("jsdomError", (e) => errors.push(e.message));
  const dom = new JSDOM(page, {
    url: "https://x.test/telegram-app",
    runScripts: "dangerously",
    virtualConsole: vc,
    beforeParse(w) {
      w.fetch = (u) => new Promise((resolve) => {
        const k = kind(String(u));
        held.push({ k, u: String(u), go: () => resolve({ ok: true, status: 200, json: async () => JSON.parse(JSON.stringify(ANSWERS[k] || {})) }) });
      });
    },
  });
  const { window } = dom;
  window.eval(core);
  window.eval(v19);
  const d = window.document;
  const release = async (k) => {
    const i = held.findIndex((h) => h.k === k);
    assert.ok(i >= 0, `a request for ${k} is waiting`);
    held.splice(i, 1)[0].go();
    await tick();
  };
  const tap = async (tab) => { d.querySelector(`#tabs .tab[data-tab="${tab}"]`).click(); await tick(); };
  const active = () => d.querySelector("#tabs .tab.active")?.dataset.tab;
  const view = () => d.getElementById("view");
  const classic = () => Boolean(view().querySelector(":scope>.toolbar .dateBox")) || /\bVS\b/.test(view().querySelector("#gameList")?.textContent || "");
  return { window, d, held, errors, release, tap, active, view, classic, close: () => window.close() };
}

// ---- 0) the control: «Главное» alone still draws its day ------------------------------------------------------------------------
{
  const app = boot();
  await tick();
  assert.equal(app.active(), "games");
  await app.release("games");
  assert.ok(app.view().querySelector(":scope>.toolbar .dateBox"), "the answer for the tab shown now is drawn");
  assert.ok(app.view().querySelector('.gameCard[data-game="1"]'));
  app.close();
}

// ---- 1) the bug of the owner: «Главное», at once «Матчи»; the day of «Главное» comes after the calendar -------------------------
{
  const app = boot();
  await tick();
  await app.release("games"); // the first screen
  await app.tap("teams");
  await app.release("standings");
  await app.tap("games"); // «Главное» asks for its day again …
  await app.tap("broadcasts"); // … and «Матчи» is tapped before the answer
  assert.equal(app.active(), "broadcasts");
  await app.release("broadcasts");
  assert.ok(app.view().querySelector(".v19Archive .v19Cal"), "«Матчи» draws its calendar");
  await app.release("games"); // the late answer for «Главное»
  assert.equal(app.active(), "broadcasts");
  assert.ok(app.view().querySelector(".v19Archive .v19Cal"), "the calendar stays");
  assert.ok(!app.classic(), "no old «Главное» (the raw date and VS) in «Матчи»");
  app.close();
}

// ---- 2) «Таблица», at once «Матчи»: the standings come late ---------------------------------------------------------------------
{
  const app = boot();
  await tick();
  await app.release("games");
  await app.tap("teams");
  await app.tap("broadcasts");
  await app.release("broadcasts");
  await app.release("standings");
  assert.equal(app.active(), "broadcasts");
  assert.ok(app.view().querySelector(".v19Archive"), "the calendar stays");
  assert.ok(!app.view().querySelector(".standSeg"), "no standings in «Матчи»");
  app.close();
}

// ---- 3) «Матчи», at once «Таблица»: the month of the calendar comes late --------------------------------------------------------
{
  const app = boot();
  await tick();
  await app.release("games");
  await app.tap("broadcasts");
  await app.tap("teams");
  await app.release("standings");
  assert.ok(app.view().querySelector(".standSeg"), "«Таблица» draws the standings");
  await app.release("broadcasts");
  assert.equal(app.active(), "teams");
  assert.ok(app.view().querySelector(".standSeg"), "the standings stay");
  assert.ok(!app.view().querySelector(".v19Archive"), "no calendar in «Таблица»");
  app.close();
}

// ---- 4) «Матчи» alone still draws the calendar (the guard of v19 lets its own answer through) ---------------------------------------
{
  const app = boot();
  await tick();
  await app.release("games");
  await app.tap("broadcasts");
  await app.release("broadcasts");
  assert.ok(app.view().querySelector(".v19Archive .v19Cal"));
  app.close();
}

// ---- 4) the search of players (28.12.2026): «Макдэвид» was looked for only among the Russians of the list and nothing was found ------
{
  const app = boot();
  await tick();
  const step = async () => { while (app.held.some((h) => h.k === "other")) await app.release("other"); };
  const asked = () => new URL(app.held.filter((h) => h.k === "players").at(-1).u, "https://x.test").searchParams;
  const type = async (v) => { const q = app.d.getElementById("q"); q.focus(); q.value = v; q.dispatchEvent(new app.window.Event("input", { bubbles: true })); await tick(300); await step(); };
  await app.tap("players"); await step();
  assert.equal(asked().get("country"), "RUS", "the list opens with the Russians, as before");
  ANSWERS.players = { players: [] };
  await app.release("players");
  await type("Макдэвид");
  assert.deepEqual([asked().get("q"), asked().get("country")], ["Макдэвид", ""], "a name is looked for among all the players");
  await app.release("players");
  assert.equal(app.d.querySelector(".playerCountry.on").textContent, "Все");
  assert.match(app.d.getElementById("players").textContent, /Игроки не найдены/, "an empty answer is said in words");
  assert.equal(app.d.activeElement.id, "q", "the field keeps the keyboard");
  // a late answer of an older search does not overwrite the newer one
  await type("Макд"); await type("Макда");
  await app.release("players");
  const before = app.d.getElementById("q");
  before.dataset.seen = "1";
  await app.release("players");
  assert.ok(!app.d.getElementById("q").dataset.seen, "the newest answer is drawn");
  assert.equal(app.d.getElementById("q").value, "Макда");
  await type("");
  assert.equal(asked().get("country"), "RUS", "an empty field: the list as it was");
  app.close();
}

console.log("tab race: ok");
