// A stream deleted on the VK channel and made anew. 28 Dec 2026: DAL–MTL and BOS–NJD had two videos each, and the link of the game
// jumped between the dead "upcoming" one and the real broadcast on every run of the sync; OTT–NYI stayed linked to a deleted video.
// On SQLite with the tables of the real migrations.
import assert from "node:assert/strict";
import fs from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { runVkBroadcastMaintenance } from "../cloudflare-worker/src/telegram-center-vk-maintenance.js";
import { findBroadcastByPairTime } from "../cloudflare-worker/src/telegram-center-v19-product-data.js";

const MIG = new URL("../migrations/", import.meta.url);
const createOf = (file, table) => fs.readFileSync(new URL(file, MIG), "utf8").match(new RegExp(`CREATE TABLE IF NOT EXISTS ${table} \\(([\\s\\S]*?)\\n\\);`))[0];
const OWNER = -227682170;
const NAMES = { DAL: "Даллас Старз", MTL: "Монреаль Канадиенс", OTT: "Оттава Сенаторз", NYI: "Нью-Йорк Айлендерз" };
const start = new Date(Date.now() + 3600000).toISOString().replace(/\.\d{3}Z$/, "Z");
const day = start.slice(0, 10).split("-").reverse().join(".");
const PK = 2026020615;

let page = [];
const realFetch = globalThis.fetch;
globalThis.fetch = async (url) => {
  assert.equal(new URL(String(url)).origin, "https://api.vk.com");
  return new Response(JSON.stringify({ response: { count: page.length, items: page } }));
};

function setup() {
  const raw = new DatabaseSync(":memory:");
  raw.exec("PRAGMA foreign_keys = ON;");
  for (const t of ["teams", "games"]) raw.exec(createOf("0001_hoh_data_core.sql", t));
  raw.exec(createOf("0010_data_core_meta.sql", "data_core_meta"));
  for (const t of ["vk_broadcasts", "game_vk_broadcasts"]) raw.exec(createOf("0016_vk_game_broadcasts.sql", t));
  for (const t of Object.keys(NAMES)) raw.prepare("INSERT INTO teams(tri_code,name_en) VALUES(?,?)").run(t, t);
  const game = (pk, away, home, at = start) => raw.prepare("INSERT INTO games(game_pk,season_id,game_type,scheduled_start_utc,game_state,home_tri,away_tri) VALUES(?,?,?,?,?,?,?)").run(pk, "20262027", 2, at, "FUT", home, away);
  game(PK, "DAL", "MTL");
  game(PK + 2, "OTT", "NYI");
  const stmt = (sql, args = []) => ({
    bind: (...a) => stmt(sql, a),
    all: async () => ({ results: raw.prepare(sql).all(...args).map((x) => ({ ...x })) }),
    first: async () => { const x = raw.prepare(sql).get(...args); return x ? { ...x } : null; },
    run: async () => ({ meta: { changes: Number(raw.prepare(sql).run(...args).changes) } }),
  });
  const db = { prepare: (sql) => stmt(sql) };
  return {
    raw, db, game,
    sync: async (...items) => { page = items; const r = await runVkBroadcastMaintenance({ DB: db, VK_ACCESS_TOKEN: "T" }); assert.equal(r.ok, true, JSON.stringify(r)); return r.current; },
    link: (pk = PK) => { const k = raw.prepare("SELECT source_key FROM game_vk_broadcasts WHERE game_pk=?").get(pk)?.source_key; return k ? Number(k.split("_")[1]) : null; },
    age: (id, minutes) => raw.prepare("UPDATE vk_broadcasts SET updated_at=datetime('now',?) WHERE video_id=?").run(`-${minutes} minutes`, String(id)),
    method: (m) => raw.prepare("UPDATE game_vk_broadcasts SET match_method=?").run(m),
  };
}
const vid = (id, live_status, duration = 0, [a, b] = ["MTL", "DAL"]) => ({ id, owner_id: OWNER, title: `${NAMES[a]} — ${NAMES[b]} | Сезон НХЛ 2026/27 | ${day}`, date: Math.floor(Date.now() / 1000), type: "live", live_status, duration });
const other = vid(100, "upcoming", 0, ["NYI", "OTT"]); // the oldest video of the page

// ---- 1) both videos are on the channel: the link follows the real broadcast and stays there -----------------------------------------
{
  const t = setup();
  await t.sync(vid(303, "upcoming"), other);
  assert.equal(t.link(), 303);
  await t.sync(vid(335, "upcoming"), vid(303, "upcoming"), other);
  assert.equal(t.link(), 335, "both not started: the one made later");
  for (const [status, duration] of [["upcoming", 0], ["started", 0], ["waiting", 0], ["finished", 10256]]) {
    for (let run = 0; run < 3; run++) {
      const r = await t.sync(vid(335, status, duration), vid(303, "upcoming"), other);
      assert.equal(t.link(), 335, `${status}, run ${run}: the link does not jump`);
      assert.equal(r.matched_now, 0, "and nothing is written");
    }
  }
}
// the older video is the one that went on air
{
  const t = setup();
  await t.sync(vid(335, "upcoming"), vid(303, "upcoming"), other);
  assert.equal(t.link(), 335);
  await t.sync(vid(335, "upcoming"), vid(303, "started"), other);
  assert.equal(t.link(), 303, "on air beats not started");
  await t.sync(vid(335, "started"), vid(303, "finished", 4000), other);
  assert.equal(t.link(), 335, "on air beats a recording that broke off");
  await t.sync(vid(335, "finished", 9000), vid(303, "finished", 4000), other);
  assert.equal(t.link(), 335, "the longer recording");
}

// ---- 2) the video is deleted ----------------------------------------------------------------------------------------------------------
{
  const t = setup();
  const game = { game_pk: PK, scheduled_start_utc: start, home_tri: "MTL", away_tri: "DAL" };
  await t.sync(vid(303, "upcoming"), other);
  await t.sync(other);
  assert.equal(t.link(), 303, "missing once: not deleted yet");
  t.age(303, 11);
  assert.equal((await t.sync(other)).dead_unlinked, 1);
  assert.equal(t.link(), null, "gone for ten minutes: no link at all instead of a dead one");
  assert.equal(t.link(PK + 2), 100, "the other game keeps its stream");
  assert.equal(await findBroadcastByPairTime(t.db, game), null, "and the search by the teams does not bring it back");
  await t.sync(vid(335, "upcoming"), other);
  assert.equal(t.link(), 335, "a new video is linked");
}
// a stream that broke while on air, was deleted and made anew
{
  const t = setup();
  await t.sync(vid(303, "started"), other);
  await t.sync(vid(335, "started"), other);
  assert.equal(t.link(), 335, "at once, without waiting for ten minutes");
}
// older than everything on the page: it may just have left the page
{
  const t = setup();
  t.game(PK - 300, "OTT", "DAL", new Date(Date.now() - 13 * 3600000).toISOString());
  await t.sync(vid(303, "upcoming"), other);
  t.raw.prepare("INSERT INTO vk_broadcasts(source_key,video_id,title,status,web_url,updated_at) VALUES('x_50','50','t','upcoming','u','2026-01-01 00:00:00')").run();
  t.raw.prepare("INSERT INTO game_vk_broadcasts(game_pk,source_key,match_method) VALUES(?,'x_50','title_teams_time')").run(PK - 300);
  t.age(100, 60);
  await t.sync(vid(303, "upcoming"));
  assert.equal(t.link(PK + 2), 100, "the game is ahead: the link stays");
  assert.equal(t.link(PK - 300), null, "the game is long over and the stream never began: dead");
}
// VK was out of reach for a day: the first good answer unlinks nothing that is still on the channel
{
  const t = setup();
  await t.sync(vid(303, "upcoming"), other);
  t.age(303, 1440); t.age(100, 1440);
  await t.sync(vid(303, "upcoming"), other);
  assert.deepEqual([t.link(), t.link(PK + 2)], [303, 100]);
}

// ---- 3) a link made by hand is not touched -----------------------------------------------------------------------------------------------
{
  const t = setup();
  await t.sync(vid(303, "upcoming"), other);
  t.method("manual");
  await t.sync(vid(335, "started"), vid(303, "upcoming"), other);
  assert.equal(t.link(), 303, "not replaced by a better video");
  t.age(303, 60);
  await t.sync(vid(335, "started"), other);
  assert.equal(t.link(), 303, "not dropped");
}

globalThis.fetch = realFetch;
console.log("VK recreated stream validation passed");
