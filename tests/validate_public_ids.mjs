// The number of a Telegram account never leaves the server (2026-12-26): every answer a guest or another fan can get is read through the
// real entry of the worker, on SQLite with all the migrations, and must not hold the number of anybody but the one who asks.
import assert from "node:assert/strict";
import fs from "node:fs";
import { createHmac } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import worker from "../cloudflare-worker/src/worker-entry.js";

const MIG = new URL("../migrations/", import.meta.url);
const raw = new DatabaseSync(":memory:");
for (const f of fs.readdirSync(MIG).filter((x) => x.endsWith(".sql")).sort()) raw.exec(fs.readFileSync(new URL(f, MIG), "utf8"));
raw.exec("PRAGMA foreign_keys=OFF;");
const stmt = (sql, args = []) => ({
  bind: (...a) => stmt(sql, a),
  all: async () => ({ results: raw.prepare(sql).all(...args).map((x) => ({ ...x })) }),
  first: async () => { const x = raw.prepare(sql).get(...args); return x ? { ...x } : null; },
  run: async () => { const r = raw.prepare(sql).run(...args); return { meta: { changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid) } }; },
});
const TOKEN = "123456:TEST";
const env = { DB: { prepare: (sql) => stmt(sql), batch: async (l) => { const out = []; for (const s of l) out.push(await s.run()); return out; } }, TELEGRAM_CENTER_BOT_TOKEN: TOKEN };
globalThis.fetch = async () => new Response("no network in this test", { status: 502 });
const realError = console.error;
console.error = (...a) => { if (!/telegram photo/.test(String(a[0]))) realError(...a); }; // Telegram is not there

const initDataFor = (user) => {
  const p = new URLSearchParams({ auth_date: String(Math.floor(Date.now() / 1000)), user: JSON.stringify(user) });
  const check = [...p.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => `${k}=${v}`).join("\n");
  p.set("hash", createHmac("sha256", createHmac("sha256", "WebAppData").update(TOKEN).digest()).update(check).digest("hex"));
  return p.toString();
};
const ask = async (path, { user = null, method = "GET", body } = {}) => {
  const jobs = [];
  const res = await worker.fetch(new Request(`https://x.test${path}`, {
    method, headers: { ...(user ? { "X-Telegram-Init-Data": initDataFor(user) } : {}), ...(body ? { "Content-Type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined,
  }), env, { waitUntil: (p) => jobs.push(p) });
  const bytes = Buffer.from(await res.arrayBuffer());
  await Promise.all(jobs);
  const text = bytes.toString("utf8");
  let json = null;
  try { json = JSON.parse(text); } catch { /* a picture or a page */ }
  return { status: res.status, text, json, bytes, headers: JSON.stringify([...res.headers]) };
};

// numbers that cannot be met by chance
const HOST = 7310000001, HOST2 = 7310000002, FAN = 7310000003, TGFAN = 7310000004, HIDDEN = 7310000005, ME = 7310000006;
const PEOPLE = [HOST, HOST2, FAN, TGFAN, HIDDEN, ME];
const PIC = Buffer.alloc(300, 7).toString("base64");
const run = (sql, ...a) => raw.prepare(sql).run(...a);
const start = new Date(Date.now() - 3 * 3600000).toISOString();
const soon = new Date(Date.now() + 3 * 3600000).toISOString();
for (const id of PEOPLE) run("INSERT INTO telegram_users(telegram_user_id,first_name) VALUES(?,?)", id, "Имя");
for (const id of [HOST, HOST2]) {
  run("INSERT INTO app_hosts(telegram_user_id,display_name) VALUES(?,?)", id, id === HOST ? "Иван Первый" : "Пётр Второй");
  run("INSERT INTO host_profiles(telegram_user_id,full_name,status,consent_at) VALUES(?,?,'approved','2026-12-01')", id, "Имя Фамилия");
}
for (const id of [HOST, FAN, HIDDEN]) run("INSERT INTO app_user_profiles(telegram_user_id,display_username,avatar_mime,avatar_base64,avatar_bytes) VALUES(?,?,?,?,300)", id, `fan_${PEOPLE.indexOf(id)}`, "image/webp", PIC);
for (const id of [HOST2, TGFAN, ME]) run("INSERT INTO app_user_tg_photos(telegram_user_id,version,photo_mime,photo_base64,checked_at) VALUES(?,?,?,?,?)", id, `tg:${PEOPLE.indexOf(id)}`, "image/jpeg", PIC, new Date().toISOString());
run("INSERT INTO fan_profiles(telegram_user_id,public_board) VALUES(?,0)", HIDDEN);
run("INSERT OR IGNORE INTO teams(tri_code,name_en,name_ru) VALUES('EDM','Edmonton Oilers','Эдмонтон'),('UTA','Utah Mammoth','Юта')");
const game = (pk, at, state) => run("INSERT INTO games(game_pk,season_id,game_type,scheduled_start_utc,game_state,home_tri,away_tri,home_score,away_score) VALUES(?,?,2,?,?,'EDM','UTA',3,2)", pk, "20262027", at, state);
game(501, start, "OFF");
game(502, soon, "FUT");
for (const pk of [501, 502]) for (const id of PEOPLE) {
  if (id === ME && pk === 502) continue; // picked below, through the API
  run("INSERT INTO fan_predictions(telegram_user_id,game_pk,pick,pick_tri,game_date,season_id) VALUES(?,?,?,?,?,?)", id, pk, id === HOST2 ? "away" : "home", id === HOST2 ? "UTA" : "EDM", start.slice(0, 10), "20262027");
}
run("UPDATE fan_predictions SET result='win',xp=10,settled_at=CURRENT_TIMESTAMP WHERE game_pk=501");
run("UPDATE week_questions SET status='hidden'");
const q = Number(run("INSERT INTO week_questions(text,kind,options_json,status) VALUES('Кто выиграет?','options','[\"Да\",\"Нет\"]','open')").lastInsertRowid);
for (const id of PEOPLE) if (id !== ME) run("INSERT INTO week_answers(question_id,telegram_user_id,answer) VALUES(?,?,?)", q, id, id === HOST2 ? "o2" : "o1");
for (const id of PEOPLE) run("INSERT INTO week_comments(question_id,telegram_user_id,body) VALUES(?,?,'Привет')", q, id);
const news = Number(run("INSERT INTO sports_news(source_key,source_url,title,body_text) VALUES('n1','https://x.test/n','Новость','Текст')").lastInsertRowid);
for (const id of PEOPLE) run("INSERT INTO sports_news_comments(news_id,telegram_user_id,body) VALUES(?,?,'Привет')", news, id);

const me = { id: ME, first_name: "Я" };
const links = new Set();
// whose: the one who asks may see his own number, nobody else's
const clean = (r, label, own = null) => {
  for (const id of PEOPLE) if (id !== own) assert.ok(!r.text.includes(String(id)) && !r.headers.includes(String(id)), `${label}: the number ${id} of a Telegram account is in the answer`);
  assert.doesNotMatch(r.text, /telegram-center-v22\/avatars\//, `${label}: an old address of a photo`);
  for (const m of r.text.matchAll(/\/api\/telegram-center-(?:photos|v52\/hosts)\/[^"\\]+\.(?:jpg)|\/api\/telegram-center-v52\/hosts\/[0-9a-f]+\/photo\?v=\d*/g)) links.add(m[0]);
  return r.json;
};

// ---- the actions of a fan first: afterwards the split, the circles and the commentators are open to him ----------------------
const act = async (path, body, method = "POST") => { const r = await ask(path, { user: me, method, body }); assert.equal(r.status, 200, `${path}: ${r.text.slice(0, 200)}`); return clean(r, `${method} ${path}`, ME); };
const picked = await act("/api/telegram-center-v29/predictions", { game_pk: 502, pick: "home" });
assert.equal(picked.game.hosts.list.length, 2);
assert.ok(picked.game.hosts.list.every((h) => /^[0-9a-f]{16}$/.test(h.id)), "the random numbers of the commentators");
assert.ok(picked.game.voters.home.circles.some((c) => c.photo_url));
const answered = await act("/api/telegram-center-v37/week", { question_id: q, answer: "o1" });
assert.equal(answered.question.commentators.length, 2);
assert.ok([...answered.question.commentators, ...answered.question.results.flatMap((r) => r.commentators)].every((h) => /^[0-9a-f]{16}$/.test(h.id)));
assert.ok(answered.question.results.some((r) => r.voters.circles.some((c) => c.photo_url)));

// ---- everything that can be read, by a guest and by a fan --------------------------------------------------------------------
const READ = [
  "/api/telegram-center-v29/slate", "/api/telegram-center-v29/games?ids=501,502", "/api/telegram-center-v29/me",
  ...["week", "month", "season"].map((p) => `/api/telegram-center-v29/leaderboard?period=${p}`),
  "/api/telegram-center-v37/week", `/api/telegram-center-v37/comments?q=${q}`,
  `/api/telegram-center-v20/news/${news}`, `/api/telegram-center-v20/news/${news}/comments`, "/api/telegram-center-v20/news/home",
  "/api/telegram-center-v22/me", "/api/telegram-center-v35/hosts", "/api/telegram-center-v46/me",
  "/api/telegram-center-v52/hosts", "/api/telegram-center-v52/answers", "/api/telegram-center-v52/questions", "/api/telegram-app/bootstrap",
  "/api/telegram-center-v33/me", "/api/telegram-center-v34/recap?period=month", "/api/telegram-center-v35/questions", "/api/telegram-center-v43/week",
  "/api/telegram-center-v44/bracket", "/api/telegram-center-v44/games", "/api/telegram-center-v44/board", "/api/telegram-center-v51/me",
];
const seen = new Map();
for (const user of [null, me]) for (const path of READ) {
  const r = await ask(path, { user });
  assert.ok(r.status === 200 || (!user && r.status === 401), `${user ? "fan" : "guest"} ${path}: ${r.status} ${r.text.slice(0, 200)}`);
  seen.set(`${user ? "fan" : "guest"} ${path}`, clean(r, `${user ? "fan" : "guest"} GET ${path}`, user ? ME : null));
}
for (const h of raw.prepare("SELECT public_id p FROM host_settings").all()) for (const path of [`/api/telegram-center-v52/hosts/${h.p}`, `/api/telegram-center-v35/hosts/${h.p}/compare`]) clean(await ask(path, { user: me }), path, ME);
// a closed question shows the split to everybody
run("UPDATE week_questions SET status='closed' WHERE question_id=?", q);
const closed = clean(await ask("/api/telegram-center-v37/week"), "a closed question");
assert.equal(closed.question.commentators.length, 2);

// the answers above are not empty: the photos and the people are really there
const guest = (path) => seen.get(`guest ${path}`);
const over = guest("/api/telegram-center-v29/games?ids=501,502").games.find((g) => g.game_pk === 501);
assert.equal(over.hosts.list.length, 2);
assert.ok(over.voters.home.circles.some((c) => c.photo_url));
const comments = guest(`/api/telegram-center-v20/news/${news}/comments`).comments;
assert.equal(comments.length, PEOPLE.length);
assert.ok(comments.every((c) => !("telegram_user_id" in c)));
assert.equal(comments.filter((c) => c.avatar_url).length, 3, "the uploaded photos only, as before");
assert.ok(guest("/api/telegram-center-v29/leaderboard?period=season").rows.some((r) => r.avatar_url));
assert.ok(guest(`/api/telegram-center-v37/comments?q=${q}`).comments.some((c) => c.photo_url));

// ---- the photos -------------------------------------------------------------------------------------------------------------------
assert.ok(links.size >= 5, `the photos of the people: ${links.size}`);
for (const link of links) {
  const r = await ask(link);
  assert.equal(r.status, 200, link);
  assert.equal(r.bytes.length, 300, link);
}
for (const id of PEOPLE) for (const old of [`/api/telegram-center-v22/avatars/${id}`, `/api/telegram-center-photos/${id}/${"a".repeat(24)}.jpg`]) assert.equal((await ask(old)).status, 404, `closed: ${old}`);
// a circle without a name does not lead to the profile of the commentator
const photoIds = raw.prepare("SELECT public_id p FROM user_public_ids").all().map((x) => x.p), hostIds = raw.prepare("SELECT public_id p FROM host_settings").all().map((x) => x.p);
assert.ok(photoIds.length && hostIds.length && !photoIds.some((p) => hostIds.includes(p)));

// ---- the code: nobody writes such an address again ----------------------------------------------------------------------------------
const SRC = new URL("../cloudflare-worker/src/", import.meta.url);
for (const f of fs.readdirSync(SRC).filter((x) => x.endsWith(".js"))) assert.ok(!/telegram-center-v22\/avatars/.test(fs.readFileSync(new URL(f, SRC), "utf8")), `${f}: photos go through photoUrlsFor`);

console.log("public ids: ok");
process.exit(0);
