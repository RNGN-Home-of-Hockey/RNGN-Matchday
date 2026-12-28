// v45: the teams and the players of МЧМ-2027 (the owner, 2026-12-21: «ошибки в фамилиях и фактах особенно заметны»).
// The real migrations, the ones with the data too, on SQLite; the API as the app calls it.
import assert from "node:assert/strict";
import fs from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { handleTelegramCenterV45, TOURNAMENT_ID } from "../cloudflare-worker/src/telegram-center-v45-players.js";
import { handleTeamCurrentRequest } from "../cloudflare-worker/src/team-current-routes.js";

globalThis.fetch = async () => ({ status: 302 }); // the NHL is not asked for 260 portraits here
const MIG = new URL("../migrations/", import.meta.url);
const files = fs.readdirSync(MIG).filter((f) => f === "0063_tournament_players.sql" || /^\d{4}_wjc2027_players_data.*\.sql$/.test(f)).sort();
assert.ok(files.length >= 2, "the tables and the data");
const raw = new DatabaseSync(":memory:");
for (const f of files) raw.exec(fs.readFileSync(new URL(f, MIG), "utf8"));
const count = () => raw.prepare("SELECT COUNT(*) n FROM tournament_players").get().n;
const total = count();
raw.exec(fs.readFileSync(new URL(files.at(-1), MIG), "utf8"));
assert.equal(count(), total, "the data loaded again gives the same table, no doubles");

const stmt = (sql, args = []) => ({
  bind: (...a) => stmt(sql, a),
  all: async () => ({ results: raw.prepare(sql).all(...args).map((x) => ({ ...x })) }),
  first: async () => { const x = raw.prepare(sql).get(...args); return x ? { ...x } : null; },
});
const env = { DB: { prepare: (sql) => stmt(sql) } };
const API = "/api/telegram-center-v45";
const call = async (path, { method = "GET", e = env, handle = handleTelegramCenterV45 } = {}) => {
  const r = await handle(new Request(`https://x.test${path}`, { method }), e, path);
  return r && { status: r.status, body: await r.json(), cache: r.headers.get("Cache-Control") };
};

// ---- 1) the teams ----
const teams = await call(`${API}/teams`);
assert.equal(teams.status, 200);
assert.equal(teams.body.tournament, TOURNAMENT_ID);
assert.deepEqual(teams.body.teams.filter((t) => t.group === "A").map((t) => t.code).sort(), ["FIN", "GER", "SVK", "SWE", "USA"]);
assert.deepEqual(teams.body.teams.filter((t) => t.group === "B").map((t) => t.code).sort(), ["CAN", "CZE", "LAT", "NOR", "SUI"]);
for (const t of teams.body.teams) {
  assert.ok(["preliminary", "final"].includes(t.status) && t.status_ru, t.code);
  assert.match(t.source_url, /^https:\/\//, t.code);
  assert.ok(t.announced_on === null || /^2026-1[12]-\d\d$/.test(t.announced_on), t.code);
  assert.ok(t.players >= 20 && t.players <= 32, `${t.code}: ${t.players} players`);
}
assert.equal(teams.body.teams.reduce((s, t) => s + t.players, 0), total);

// ---- 2) every player, through the API ----
const ids = new Set();
for (const t of teams.body.teams) {
  const r = await call(`${API}/teams/${t.code}`);
  assert.equal(r.body.players.length, t.players);
  assert.equal(r.body.players[0].position, "G", "the goalies come first");
  assert.equal(r.body.players.map((p) => p.position).join("").replace(/(.)\1+/g, "$1"), "GDF", `${t.code}: goalies, defence, forwards`);
  r.body.players.slice(1).forEach((b, i) => {
    const a = r.body.players[i], last = (p) => p.name_en.split(" ").slice(1).join(" ");
    if (a.position !== b.position) return;
    if (b.number !== null) assert.ok(a.number !== null && a.number < b.number, `${b.id}: by number`);
    else if (a.number === null) assert.ok(last(a).localeCompare(last(b), "en") <= 0, `${b.id}: by surname`);
  });
  for (const short of r.body.players) {
    assert.ok(!ids.has(short.id)); ids.add(short.id);
    const { status, body } = await call(`${API}/players/${short.id}`);
    assert.equal(status, 200, short.id);
    const p = body.player;
    assert.equal(body.team.code, t.code);
    for (const k of Object.keys(short)) assert.deepEqual(p[k], short[k], `${p.id}: ${k}`);
    for (const [k, v] of Object.entries(p)) assert.ok(v !== "" && v !== undefined, `${p.id}: ${k} is null when it is not known`);
    assert.match(p.name_ru, /^[А-ЯЁ][а-яёА-ЯЁ' -]+$/, `${p.id}: ${p.name_ru}`);
    assert.ok(p.birth_date === null || (p.birth_date >= "2007-01-01" && p.birth_date < "2012"), `${p.id}: under 20, ${p.birth_date}`);
    assert.ok(p.sources.length && p.sources.every((s) => s.url.startsWith("https://")), p.id);
    assert.equal(Boolean(p.draft), Boolean(p.draft?.year && p.draft?.overall && p.draft?.team), p.id);
    assert.ok(!p.summary_ru || (p.summary_source_name && p.summary_source_url.startsWith("https://") && p.summary_ru.length <= 260), p.id);
    assert.ok(!p.pronunciation || p.pronunciation.source_url, p.id);
    assert.ok(!p.season.length || (p.stats_source_url && p.stats_as_of && p.season_id === "20262027"), p.id);
    for (const s of p.season) {
      assert.ok(s.gp > 0 && s.league, p.id);
      if (s.g !== null && s.a !== null) assert.equal(s.p, s.g + s.a, p.id);
    }
  }
}
assert.equal(ids.size, total);

// ---- 3) what the API says when there is nothing ----
assert.equal((await call(`${API}/teams/RUS`)).status, 404);
assert.equal((await call(`${API}/players/swe-nobody-here`)).status, 404);
assert.equal((await call(`${API}/players/x'%20OR%201=1`)).status, 404);
assert.equal((await call(API)).status, 404);
assert.equal((await call(`${API}/teams`, { method: "POST" })).status, 405);
assert.equal((await call(`${API}/teams`, { e: {} })).status, 503);
assert.equal(await call("/api/telegram-center-v43/votes"), null, "other addresses are not ours");
{
  const log = console.error; console.error = () => {};
  const broken = await call(`${API}/teams`, { e: { DB: { prepare() { throw new Error("no such table"); } } } });
  console.error = log;
  assert.equal(broken.status, 503); assert.equal(broken.cache, "no-store");
}
// through the real router
assert.equal((await call(`${API}/teams/SWE`, { handle: handleTeamCurrentRequest })).body.team.name_ru, "Швеция");

// ---- 4) the note of a roster ----
assert.match(teams.body.teams.find((t) => t.code === "CAN").status_note_ru ?? "", /\S/);
console.log(`v45 players: ok, ${teams.body.teams.length} teams, ${total} players`);
