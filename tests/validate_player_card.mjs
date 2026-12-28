// The head of the player page (the owner, 2026-12-28): the flag behind the player, the name, «Параметры» in the same frame.
// The players here are invented for the test.
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { handleTelegramCenterV23PlayerUi } from "../cloudflare-worker/src/telegram-center-v23-player-ui.js";

const path = "/telegram-app/v23-player.js", code = await handleTelegramCenterV23PlayerUi(new Request(`https://x.test${path}`), path).text();
const w = new JSDOM('<!doctype html><body><div id="view"></div></body>', { runScripts: "outside-only", url: "https://x.test/app" }).window;
const played = [], went = [];
w.Audio = function (url) { this.url = url; this.load = () => {}; this.play = () => { played.push(url); return Promise.resolve(); }; };
w.HOHV15 = { view: () => w.document.getElementById("view"), backRow: () => '<button id="v15Back"></button>', goBack() {}, keep: (f) => { went.push("keep"); f?.(); }, openTeam: (t) => went.push(t) };
w.eval(code);
const doc = w.document, $ = (q) => doc.querySelector(q);
const man = { player_id: 1, full_name_ru: "Тест Игроков", full_name_en: "Test Igrokov", current_team_tri: "EDM", position_code: "R", sweater_number: 92, primary_country_code: "RUS", birth_date: "2001-06-24", age: 25, height_cm: 185, weight_kg: 96, headshot: "https://x.test/1.png", salary_aav: 2950000 };
const show = (p = {}, more = {}) => { const ctx = { p: { ...man, ...p }, v2: {}, seasons: [], audio: { available: false }, pack: { d: {}, tr: {} }, ...more }; w.HOHV23.renderMain(ctx); return ctx; };
const text = (q) => $(q)?.textContent.replace(/\s+/g, " ").trim();

// ---- 1) what is seen at once, and what opens
{
  const ctx = show();
  assert.equal(text(".v23Name"), "Тест Игроков");
  assert.equal(text(".v23Last1"), "Игроков");
  assert.deepEqual([...doc.querySelectorAll(".v23Main .v23Line")].map((e) => e.textContent), ["Эдмонтон · № 92", "правый нападающий"]);
  assert.equal($(".v23Card").dataset.open, "0");
  $('[data-v23-params="1"]').click();
  assert.equal($(".v23Card").dataset.open, "1");
  assert.equal(text(".v23Full"), "Тест Игроков", "the first name AND the surname stay");
  assert.deepEqual([...doc.querySelectorAll(".v23Facts dd")].map((e) => e.textContent), ["25 лет", "24.06.2001", "185 см, 96 кг", "2,95 млн $"]);
  assert.equal(text(".v23En1"), "Test Igrokov");
  w.HOHV23.renderMain(ctx);
  assert.equal($(".v23Card").dataset.open, "1", "a redraw does not close it");
  $('[data-v23-params="0"]').click();
  assert.equal($(".v23Card").dataset.open, "0");
  assert.match(code, /\.v23Pane\{grid-area:1\/1;/, "both faces in one cell: the frame never changes its size");
  assert.match(code, /\.v23Card\[data-open="0"\] \.v23Params,\.v23Card\[data-open="1"\] \.v23Main\{visibility:hidden\}/);
}

// ---- 2) flags: every country of the players of the base; the flag of Ukraine never
{
  for (const k of ["USA", "CAN", "SWE", "FIN", "NOR", "RUS", "CZE", "DEU", "DNK", "BLR", "SVK", "CHE", "AUT", "LVA", "FRA", "AUS", "GBR"]) { show({ primary_country_code: k }); assert.ok($("svg.v23Flag"), k); }
  for (const k of ["UKR", "ukr", "XXX", "", null]) { show({ primary_country_code: k }); assert.ok(!$("svg.v23Flag") && $(".v23Flag.v23Plain"), `${k}: a plain ground`); }
  assert.ok(!/UKR\s*:/.test(code));
}

// ---- 3) names in two parts
{
  const cut = (ru, en) => { show({ full_name_ru: ru, full_name_en: en }); return [text(".v23Name span:not(.v23Last1)"), text(".v23Last1")]; };
  assert.deepEqual(cut("Ти Джей Тестов", "T.J. Testov"), ["Ти Джей", "Тестов"]);
  assert.deepEqual(cut("Тест К. Игроков", "Test Igrokov"), ["Тест К.", "Игроков"]);
  assert.deepEqual(cut("Тест ван дер Игроков", "Test van der Igrokov"), ["Тест", "ван дер Игроков"]);
  assert.deepEqual(cut("Игроков", "Igrokov"), [undefined, "Игроков"]);
  show({ full_name_ru: null }); assert.equal(text(".v23Name"), "Test Igrokov"); assert.equal(text(".v23Params").includes("Test Igrokov"), true);
  show({ full_name_ru: 'Тест <img src=x>' }); assert.equal(doc.querySelectorAll(".v23Name img,.v23Full img").length, 0, "a name is text, never markup");
}

// ---- 4) nothing is made up when something is missing
{
  show({ sweater_number: null, salary_aav: null, height_cm: null, weight_kg: null, age: null, birth_date: null, headshot: "", current_team_tri: "NYR" });
  assert.equal(text(".v23Main .v23Line"), "Рейнджерс", "no number, and which New York it is");
  assert.deepEqual([...doc.querySelectorAll(".v23Facts dd")].map((e) => e.textContent), ["—", "—", "—", "нет данных"]);
  assert.ok($(".v23Card.v23NoPhoto") && !$("img.v23Person"));
  show({ salary_aav: 775000 }); assert.equal(doc.querySelectorAll(".v23Facts dd")[3].textContent, "775 тыс. $");
  show(); $("img.v23Person").onerror(); assert.ok($(".v23Card.v23NoPhoto") && !$("img.v23Person"), "a photo that did not load gives way to a figure");
}

// ---- 5) the voice: a button on both faces when there is a record, no grey button when there is none
{
  show(); assert.equal(doc.querySelectorAll(".v23Say").length, 0);
  show({}, { audio: { available: true, audio_url: "/player-audio/1.mp3" } });
  const b = [...doc.querySelectorAll(".v23Say")];
  assert.equal(b.length, 2); b.forEach((x) => x.click());
  assert.deepEqual(played, ["/player-audio/1.mp3", "/player-audio/1.mp3"]);
}

// ---- 6) the plus and the way to the team are where they were
{
  show({}, { v2: { subscription: { subscription_id: 5 } } });
  assert.ok($("#v23Follow.on") && $("#v23Follow").getAttribute("aria-pressed") === "true");
  $(".v23TeamRow").click();
  assert.deepEqual(went, ["keep", "EDM"]);
}
w.close();
console.log("player card: ok");
