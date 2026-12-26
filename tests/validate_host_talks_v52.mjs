// v52: the profiles of the commentators and the personal questions: the API and the bot on SQLite with the tables of the real migrations,
// Telegram is a stub, the screen in jsdom. Every person here is invented for the test.
import assert from "node:assert/strict";
import fs from "node:fs";
import { createHash, createHmac } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { JSDOM } from "jsdom";
import { SCRIPT_PATH, handleTelegramCenterV52 } from "../cloudflare-worker/src/telegram-center-v52-hosts.js";
import { ANSWER_MAX, cleanQuestion, publicName, setConsent } from "../cloudflare-worker/src/telegram-center-v52-talks.js";
import { handleTelegramProductBotRequest, pollTelegramCenterUpdates } from "../cloudflare-worker/src/telegram-product-bot.js";
import { handleTelegramCenterV35 } from "../cloudflare-worker/src/telegram-center-v35-hosts.js";
import { appLink } from "../cloudflare-worker/src/telegram-center-app-links.js";
import { handleTeamCurrentRequest } from "../cloudflare-worker/src/team-current-routes.js";

console.log = () => {}; // the webhook writes a line for every message
const tick = (ms = 0) => new Promise((r) => setTimeout(r, ms));

// ---- 1) the rules ----------------------------------------------------------------------------------------------------------------
assert.equal(cleanQuestion("  Кто   лучший?  "), "Кто лучший?");
for (const bad of ["", "Ок", "x".repeat(301), null]) assert.equal(cleanQuestion(bad), null);
assert.deepEqual(["Алексей Петров", "Анна-Мария", "@nick", "t.me/x", "", null, "😀", "x".repeat(30)].map(publicName), ["Алексей", "Анна-Мария", ...Array(6).fill("Болельщик")]);
assert.deepEqual([appLink("talk_0123456789abcdef"), appLink("talk_9001"), appLink("talk_")], ["talk_0123456789abcdef", "", ""]);

// ---- 2) the base, Telegram and the callers ---------------------------------------------------------------------------------------
const MIG = new URL("../migrations/", import.meta.url);
const migration = (file) => fs.readFileSync(new URL(file, MIG), "utf8");
const createOf = (file, table) => migration(file).match(new RegExp(`CREATE TABLE IF NOT EXISTS ${table} \\(([\\s\\S]*?)\\n\\);`))[0];
const raw = new DatabaseSync(":memory:");
for (const t of ["teams", "games", "telegram_users"]) raw.exec(createOf("0001_hoh_data_core.sql", t));
raw.exec(createOf("0010_data_core_meta.sql", "data_core_meta"));
raw.exec(createOf("0028_user_profiles_and_exact_player_news.sql", "app_user_profiles"));
const files = fs.readdirSync(MIG);
for (const n of ["0029", "0030", "0048", "0050", "0052", "0049", "0053", "0055", "0059", "0062", "0065", "0067", "0070"]) raw.exec(migration(files.find((f) => f.startsWith(n))));
const stmt = (sql, args = []) => ({
  bind: (...a) => stmt(sql, a),
  all: async () => ({ results: raw.prepare(sql).all(...args).map((x) => ({ ...x })) }),
  first: async () => { const x = raw.prepare(sql).get(...args); return x ? { ...x } : null; },
  run: async () => { const r = raw.prepare(sql).run(...args); return { meta: { changes: Number(r.changes) } }; },
});
const TOKEN = "123456:TEST", SECRET = "hook-secret";
const env = { DB: { prepare: (sql) => stmt(sql), batch: async (l) => { for (const s of l) await s.run(); return []; } }, TELEGRAM_CENTER_BOT_TOKEN: TOKEN, TELEGRAM_WEBHOOK_VERIFY_SECRET: SECRET, TELEGRAM_MINI_APP_URL: "https://x.test/telegram-app" };
let clock = Date.now();
const initDataFor = (user) => {
  const params = new URLSearchParams({ auth_date: String(Math.floor(Date.now() / 1000)), query_id: "AAE", user: JSON.stringify(user) });
  const check = [...params.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => `${k}=${v}`).join("\n");
  params.set("hash", createHmac("sha256", createHmac("sha256", "WebAppData").update(TOKEN).digest()).update(check).digest("hex"));
  return params.toString();
};
const call = async (path, { method = "GET", user = null, body, over = {} } = {}) => {
  const headers = user ? { "X-Telegram-Init-Data": initDataFor(user) } : {};
  const url = `/api/telegram-center-v52${path}`;
  const res = await handleTelegramCenterV52(new Request(`https://x.test${url}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }), { ...env, ...over }, url, { now: () => clock });
  const text = await res.text();
  return { status: res.status, text, type: res.headers.get("content-type"), body: /json/.test(res.headers.get("content-type")) ? JSON.parse(text) : null };
};
let menu = null, pending = [], sent = [], mid = 100, dead = new Set(), broken = false;
globalThis.fetch = async (url, o) => {
  const method = /^https:\/\/api\.telegram\.org\/bot123456:TEST\/(\w+)$/.exec(String(url))?.[1];
  assert.ok(method, String(url));
  const p = JSON.parse(o.body);
  if (method === "getUpdates") { const result = pending; pending = []; return new Response(JSON.stringify({ ok: true, result })); }
  if (method === "setChatMenuButton") menu = p.menu_button;
  if (method === "getChatMenuButton") return new Response(JSON.stringify({ ok: true, result: menu }));
  if (/^(get|set|delete)(Webhook|Me|MyCommands|ChatMenu)/i.test(method)) return new Response(JSON.stringify({ ok: true, result: {} }));
  if (broken) throw new Error("network");
  if (method === "sendMessage" && dead.has(p.chat_id)) return new Response(JSON.stringify({ ok: false, error_code: 403, description: "Forbidden: bot was blocked by the user" }), { status: 403 });
  mid += 1;
  sent.push({ method, ...p, id: mid });
  return new Response(JSON.stringify({ ok: true, result: { message_id: mid } }));
};
const take = () => { const s = sent; sent = []; return s; };
const texts = () => take().filter((m) => m.method === "sendMessage");
const update = async (u) => (await (await handleTelegramProductBotRequest(new Request("https://x.test/telegram/center", { method: "POST", headers: { "X-Telegram-Bot-Api-Secret-Token": createHash("sha256").update(SECRET).digest("hex") }, body: JSON.stringify(u) }), env, "/telegram/center")).json());
const write = (id, text, reply, extra = {}) => update({ update_id: 1, message: { message_id: 1, from: { id }, chat: { id, type: "private" }, ...(text == null ? {} : { text }), ...(reply ? { reply_to_message: { message_id: reply } } : {}), ...extra } });
const press = (id, data) => update({ update_id: 1, callback_query: { id: "q", from: { id }, data, message: { message_id: 55, chat: { id, type: "private" } } } });
const note = (list) => list.find((m) => m.method === "answerCallbackQuery")?.text;
const data = (m) => (m.reply_markup?.inline_keyboard || []).flat().map((b) => b.callback_data || b.web_app?.url);

const HOST = { id: 9000001, first_name: "Кирилл" }, SECOND = { id: 9000002, first_name: "Олег" }, FAN = { id: 9100001, first_name: "Алексей", last_name: "Фамильный", username: "secret_nick" }, OTHER = { id: 9100002, first_name: "Мария", username: "maria_nick" }, ADMIN = { id: 9500001, first_name: "Босс" }, BOSS = { id: 9500002, first_name: "Босс2" };
raw.exec(`INSERT INTO teams(tri_code,name_en,name_ru) VALUES('WSH','Washington Capitals','Вашингтон');
  INSERT INTO telegram_users(telegram_user_id,first_name) VALUES(9500001,'Босс'),(9500002,'Босс2'),(9000001,'К'),(9000002,'О'),(9000003,'Б');
  INSERT INTO app_admins(telegram_user_id) VALUES(9500001),(9500002);
  INSERT INTO app_hosts(telegram_user_id,display_name) VALUES(9000001,'Кирилл Тестов'),(9000002,'Олег Пробный'),(9000003,'Без Анкеты');
  INSERT INTO host_profiles(telegram_user_id,full_name,phone,about,status,consent_at) VALUES(9000001,'Кирилл Тестов','+79000000001','Комментирую с 2019 года','approved','x'),(9000002,'Олег Пробный','+79000000002',NULL,'approved','x');
  INSERT INTO app_user_profiles(telegram_user_id,city,favorite_team_tri,avatar_mime,avatar_base64) VALUES(9000001,'Москва','WSH','image/png','${Buffer.from("photo").toString("base64")}');`);
const secrets = /900000\d|910000\d|950000\d|secret_nick|maria_nick|Фамильный|\+79|telegram_user|host_id|author_id/;
const clean = (r, what) => { assert.doesNotMatch(r.text, secrets, what); return r; };

// ---- 3) the profiles ---------------------------------------------------------------------------------------------------------------
const list = clean(await call("/hosts"), "the list").body;
assert.deepEqual(list.hosts.map((h) => [h.name, h.city, h.team, Boolean(h.photo)]), [["Кирилл Тестов", "Москва", "Вашингтон", true], ["Олег Пробный", null, null, false]], "only with a form, a face first");
const [pid, pid2] = list.hosts.map((h) => h.id);
assert.match(pid, /^[0-9a-f]{16}$/);
assert.deepEqual((await call("/hosts")).body.hosts.map((h) => h.id), [pid, pid2], "the number stays the same");
assert.match(list.hosts[0].photo, new RegExp(`^/api/telegram-center-v52/hosts/${pid}/photo\\?v=\\d*$`));
const pic = await call(`/hosts/${pid}/photo`);
assert.deepEqual([pic.status, pic.type, pic.text], [200, "image/png", "photo"]);
assert.equal((await call(`/hosts/${pid2}/photo`)).status, 404);
const card = clean(await call(`/hosts/${pid}`), "the profile").body;
assert.deepEqual([card.name, card.about, card.accepts, card.signed_in, card.mine, card.answers.length, card.bracket], ["Кирилл Тестов", "Комментирую с 2019 года", true, false, false, 0, null]);
assert.equal((await call(`/hosts/${"0".repeat(16)}`)).status, 404);
assert.equal((await call("/hosts/9000001")).status, 404, "not by the number of Telegram");
raw.prepare("INSERT INTO tournament_brackets(tournament,telegram_user_id,public_id,bracket_json,champion) VALUES('wjc2027',9000001,'aaaaaaaaaaaaaaaa',?,'CAN')").run(JSON.stringify({ A: ["SWE", "FIN", "USA", "SVK", "GER"], B: ["CZE", "CAN", "SUI", "LAT", "NOR"], q: ["SWE", "FIN", "CZE", "CAN"], s: ["SWE", "CAN"], c: "CAN", t: "FIN" }));
assert.deepEqual((await call(`/hosts/${pid}`)).body.bracket, { id: "aaaaaaaaaaaaaaaa", champion: "Канада", final: ["Швеция", "Канада"] });
{
  // the older API of the commentators gives no Telegram numbers either
  const p = "/api/telegram-center-v35/hosts";
  const t = await (await handleTelegramCenterV35(new Request(`https://x.test${p}`), env, p)).text();
  assert.doesNotMatch(t, secrets);
  assert.ok(t.includes(pid));
}

// ---- 4) a question and an answer: nobody else sees them ----------------------------------------------------------------------------
const ask = (user, text, p = pid) => call(`/hosts/${p}/ask`, { method: "POST", user, body: { text } });
const row = (id) => ({ ...raw.prepare("SELECT * FROM host_talks WHERE talk_id=?").get(id) });
const last = () => Number(raw.prepare("SELECT MAX(talk_id) n FROM host_talks").get().n);
// what a stranger can read at all
const hidden = async (what) => {
  for (const user of [null, OTHER, SECOND, ADMIN]) for (const path of ["/hosts", "/answers", `/hosts/${pid}`, `/hosts/${pid2}`, ...(user ? ["/questions"] : [])]) {
    assert.doesNotMatch((await call(path, { user })).text, /Кого из|Наставника/, `${what}: ${path} for ${user?.first_name || "a guest"}`);
  }
};
assert.equal((await ask(null, "Кого из вратарей?")).status, 401);
assert.deepEqual([(await ask(FAN, "Ок")).body.error, (await ask(HOST, "Сам себе вопрос")).body.error, (await ask(FAN, "Кого из?", "f".repeat(16))).status], ["invalid_question", "yourself", 404]);
assert.equal((await call(`/hosts/${pid}/ask`, { method: "POST", user: FAN, body: { text: "Кого из них?" }, over: { SPARE_MODE: "1" } })).body.error, "closed", "the spare copy sends nothing");
assert.equal(take().length, 0);

const Q = "Кого из молодых стоит ждать?";
assert.deepEqual((await ask(FAN, Q)).body, { ok: true, bot: true });
let out = texts();
assert.deepEqual(out.map((m) => m.chat_id), [HOST.id, FAN.id]);
assert.match(out[0].text, /^Вопрос от болельщика\n\nКого из молодых/);
assert.doesNotMatch(JSON.stringify(out[0]), /Алексей|secret_nick|9100001/, "the commentator does not learn who asks");
assert.doesNotMatch(JSON.stringify(out[1].text), /9000001|\+79/);
const t1 = last(), asked = out[0].id;
assert.deepEqual(data(out[0]), [`ht:skip:${t1}`, `ht:bad:${t1}`, `ht:stop:${t1}`]);
assert.equal((await ask(FAN, "Ещё один вопрос")).body.error, "waiting", "one open question to one commentator");
await hidden("asked");

// another person cannot answer for him, not by the same number of the message
await write(OTHER.id, "Наставника подделаю", asked); await write(SECOND.id, "Наставника подделаю", asked);
assert.equal(row(t1).status, "sent");
take();
await write(HOST.id, "Просто текст");
assert.match(texts()[0].text, /нажмите «Ответить»/);
await write(HOST.id, null, asked, { voice: {} });
assert.match(texts()[0].text, /только текстом/);
await write(HOST.id, "x".repeat(ANSWER_MAX + 1), asked);
assert.match(texts()[0].text, /длиннее/);
assert.equal(row(t1).status, "sent");
const A = "Наставника сборной и его молодёжь.";
assert.deepEqual(await write(HOST.id, A, asked), { ok: true, action: "host_talk" });
out = texts();
assert.deepEqual(out.map((m) => m.chat_id), [FAN.id, HOST.id, FAN.id]);
assert.ok(out[0].text.includes(Q) && out[0].text.includes(A));
await write(HOST.id, "Другой ответ", asked);
assert.match(texts()[0].text, /уже ответили/);
assert.equal(row(t1).answer, A);
await hidden("answered");

// ---- 5) the two consents ---------------------------------------------------------------------------------------------------------
const wrong = async (id, act) => { await press(id, `ht:${act}:${t1}`); const s = take(); assert.match(note(s), /не действует|Только для админов/, `${act} by ${id}`); };
for (const act of ["hy", "hn", "skip", "bad"]) for (const id of [OTHER.id, FAN.id, SECOND.id, ADMIN.id]) await wrong(id, act);
for (const act of ["an", "aa", "ax"]) for (const id of [OTHER.id, HOST.id, ADMIN.id]) await wrong(id, act);
for (const act of ["pub", "nop", "hide", "ball", "keep", "unb"]) for (const id of [OTHER.id, HOST.id, FAN.id]) await wrong(id, act);
assert.deepEqual([row(t1).host_consent, row(t1).author_consent, row(t1).decision], ["none", "none", "none"]);
await press(ADMIN.id, `ht:pub:${t1}`);
assert.match(note(take()), /публиковать нельзя/, "an admin cannot publish without the consents");
assert.throws(() => raw.exec(`UPDATE host_talks SET decision='published' WHERE talk_id=${t1}`), /CHECK/, "nor can the base");
await press(HOST.id, `ht:hy:${t1}`);
out = take();
assert.ok(!out.some((m) => m.chat_id === ADMIN.id), "one consent: the admins know nothing");
await press(ADMIN.id, `ht:pub:${t1}`); take();
assert.throws(() => raw.exec(`UPDATE host_talks SET decision='published' WHERE talk_id=${t1}`), /CHECK/);
await hidden("one consent");
await press(FAN.id, `ht:an:${t1}`);
out = texts();
assert.deepEqual(out.filter((m) => [ADMIN.id, BOSS.id].includes(m.chat_id)).map((m) => data(m)), Array(2).fill([`ht:pub:${t1}`, `ht:nop:${t1}`]), "both consents: the admins are asked");
assert.match(out.find((m) => m.chat_id === ADMIN.id).text, /Алексей: Кого из[\s\S]*Кирилл Тестов: Наставника/);
assert.doesNotMatch(out.find((m) => m.chat_id === ADMIN.id).text, secrets);
await hidden("two consents, not published yet");

await press(ADMIN.id, `ht:pub:${t1}`);
out = take();
assert.equal(note(out), "Опубликовано");
const told = out.find((m) => m.method === "sendMessage" && m.chat_id === FAN.id);
assert.match(told.text, /опубликован на Трибуне/);
assert.ok(data(told)[0].includes(`talk_${pid}`));
await press(BOSS.id, `ht:nop:${t1}`);
assert.equal(note(take()), "Уже решено", "two admins at once");
for (const path of ["/hosts", "/answers", `/hosts/${pid}`]) {
  const r = clean(await call(path), path);
  assert.deepEqual([r.body.answers[0].question, r.body.answers[0].answer, r.body.answers[0].author], [Q, A, "Алексей"]);
}
assert.equal((await call("/questions", { user: FAN })).body.questions[0].state, "published");

// without a name; then each of the two takes it back
const consent = (user, show, id = t1) => call(`/questions/${id}/consent`, { method: "POST", user, body: { show } });
assert.equal((await consent(OTHER, "no")).status, 404, "a stranger cannot change it");
assert.equal((await consent(HOST, "no")).status, 404);
assert.equal((await consent(FAN, "yes")).status, 400);
await consent(FAN, "anon");
assert.equal((await call("/answers")).body.answers[0].author, null);
assert.doesNotMatch((await call("/answers")).text, /Алексей/);
await press(HOST.id, `ht:hn:${t1}`);
assert.deepEqual(take().filter((m) => m.method === "editMessageText").map((m) => [m.chat_id, m.text]), [ADMIN.id, BOSS.id].map((id) => [id, "Согласие на публикацию отозвано."]), "the texts leave the chats of the admins");
await hidden("the commentator took it back");
await press(HOST.id, `ht:hy:${t1}`);
assert.ok(texts().some((m) => m.chat_id === ADMIN.id), "again both: the admins are asked again");
await hidden("agreed again, not published again");
await press(BOSS.id, `ht:pub:${t1}`); take();
assert.equal((await call("/answers")).body.answers.length, 1);
// the commentator has the same in the app
const ownShow = (user, show) => call(`/me/${t1}`, { method: "POST", user, body: { show } });
for (const u of [FAN, SECOND, ADMIN]) assert.equal((await ownShow(u, false)).status, 404);
assert.equal((await call(`/me/${t1}`, { method: "POST", body: { show: false } })).status, 401);
assert.equal((await call(`/hosts/${pid}`, { user: FAN })).body.own, undefined);
assert.deepEqual((await call(`/hosts/${pid}`, { user: HOST })).body.own.map((o) => [o.id, o.agreed, o.published]), [[t1, true, true]]);
await ownShow(HOST, false);
await hidden("taken back in the app");
await ownShow(HOST, true); await press(ADMIN.id, `ht:pub:${t1}`); take();
await consent(FAN, "no");
await hidden("the author took it back");
assert.equal(row(t1).author_name, null);
await consent(FAN, "name"); take();
await press(ADMIN.id, `ht:pub:${t1}`); take();
await press(ADMIN.id, `ht:hide:${t1}`);
assert.equal(note(take()), "Скрыто");
await hidden("hidden by an admin");
take();
for (let i = 0; i < 3; i++) { await consent(FAN, "no"); await consent(FAN, "name"); }
assert.ok(!texts().some((m) => m.chat_id === ADMIN.id), "a hidden pair does not come to the admins again");
await press(ADMIN.id, `ht:pub:${t1}`); take();
assert.equal((await call("/answers")).body.answers.length, 1, "an admin brings it back");
raw.exec("UPDATE app_hosts SET active=0 WHERE telegram_user_id=9000001");
await hidden("the commentator is out of the registry");
assert.equal((await call(`/hosts/${pid}`)).status, 404);
raw.exec("UPDATE app_hosts SET active=1 WHERE telegram_user_id=9000001; UPDATE host_profiles SET status='declined' WHERE telegram_user_id=9000001");
await hidden("the form is taken back");
raw.exec("UPDATE host_profiles SET status='approved' WHERE telegram_user_id=9000001");

// the main copy reads the bot with getUpdates: the same rules on that way
const poll = async (u) => { pending = [u]; const r = await pollTelegramCenterUpdates({ ...env, TELEGRAM_CENTER_POLL_WINDOW_SECONDS: "0" }); assert.equal(r.ok, true, JSON.stringify(r)); };
{
  await ask(OTHER, "Вопрос через второй путь"); const id = last(), m = texts()[0].id, chat = (x) => ({ id: x, type: "private" });
  await poll({ update_id: 11, message: { message_id: 1, from: { id: HOST.id }, chat: chat(HOST.id), text: "Ответ через второй путь", reply_to_message: { message_id: m } } });
  assert.deepEqual([row(id).status, texts().length], ["answered", 3]);
  await poll({ update_id: 12, callback_query: { id: "q", from: { id: ADMIN.id }, data: `ht:hy:${id}`, message: { message_id: 5, chat: chat(ADMIN.id) } } });
  await poll({ update_id: 13, callback_query: { id: "q", from: { id: HOST.id }, data: `ht:hy:${id}`, message: { message_id: 5, chat: chat(HOST.id) } } });
  assert.equal(row(id).host_consent, "yes");
  take();
}

// ---- 6) the limits and the protection --------------------------------------------------------------------------------------------
await ask(FAN, "Второй вопрос сегодня"); const t2 = last(), m2 = texts()[0].id;
assert.equal((await ask(FAN, "Третий вопрос сегодня", pid2)).status, 200); take();
assert.deepEqual([(await ask(FAN, "Четвёртый вопрос", pid2)).status, (await ask(FAN, "Четвёртый вопрос", pid2)).body.error], [429, "too_many"]);
clock += 86400000;
assert.equal((await ask(FAN, "Ещё к первому")).body.error, "waiting", "yesterday's question still waits");
clock += 14 * 86400000;
assert.equal((await ask(FAN, "Через две недели")).status, 200); const t4 = last(); take();

await press(HOST.id, `ht:skip:${t4}`); take();
assert.equal((await call("/questions", { user: FAN })).body.questions[0].state, "closed");
await press(HOST.id, `ht:bad:${t2}`);
out = take();
assert.deepEqual(out.filter((m) => m.method === "sendMessage" && m.chat_id === ADMIN.id).map(data), [[`ht:ball:${t2}`, `ht:keep:${t2}`]]);
await write(HOST.id, "Ответ на жалобу", m2);
assert.match(texts()[0].text, /ответ не отправлен/);
assert.equal((await call("/questions", { user: FAN })).body.questions.find((q) => q.id === t2).state, "closed", "the author is not told of the complaint");
clock += 86400000;
assert.equal((await ask(FAN, "После жалобы")).body.error, "closed");
assert.equal((await ask(FAN, "Другому можно", pid2)).status, 200); take();
raw.exec("DELETE FROM host_talks WHERE host_id=9000002");
await press(ADMIN.id, `ht:ball:${t1}`);
assert.match(note(take()), /не действует/, "only after a complaint");
await press(ADMIN.id, `ht:ball:${t2}`); take();
assert.equal((await ask(FAN, "Закрыто всем", pid2)).body.error, "closed");
await press(ADMIN.id, `ht:unb:${t2}`); take();
assert.equal((await ask(FAN, "Снова можно", pid2)).status, 200); take();
assert.equal((await ask(FAN, "Но не ему")).body.error, "closed", "the complaint itself stays");

// «Не принимать вопросы» in the bot and in the app
await press(HOST.id, `ht:stop:${t2}`); take();
assert.equal((await call(`/hosts/${pid}`)).body.accepts, false);
assert.equal((await ask(OTHER, "Можно спросить?")).body.error, "closed");
assert.equal((await call("/me", { method: "POST", user: OTHER, body: { accepts: true } })).status, 403);
assert.deepEqual((await call("/me", { method: "POST", user: HOST, body: { accepts: true } })).body, { ok: true, accepts: true });
assert.equal((await call(`/hosts/${pid}`, { user: HOST })).body.mine, true);

// the bot cannot write to him: the question does not count, the profile says so, his next message opens it again
dead.add(HOST.id);
const before = last();
assert.equal((await ask(OTHER, "Дойдёт ли вопрос?")).body.error, "closed");
assert.deepEqual([last() <= before, (await call(`/hosts/${pid}`)).body.accepts], [true, false]);
dead.clear();
await write(HOST.id, "/start"); take();
assert.equal((await call(`/hosts/${pid}`)).body.accepts, true);
broken = true;
assert.deepEqual([(await ask(OTHER, "Нет связи с ботом")).status, (await call("/questions", { user: OTHER })).text.includes("Нет связи")], [502, false]);
broken = false;
dead.add(OTHER.id);
assert.deepEqual((await ask(OTHER, "Бот закрыт у автора")).body, { ok: true, bot: false });
dead.clear(); take();
// two quick taps
raw.exec("DELETE FROM host_talks WHERE author_id=9100002");
const both = await Promise.all([ask(OTHER, "Двойное нажатие"), ask(OTHER, "Двойное нажатие")]);
assert.deepEqual(both.map((r) => r.status).sort(), [200, 409]);
// a question whose row is gone, and a base that fails: the commentator is always told
await write(HOST.id, "Ответ в пустоту", 0, { reply_to_message: { message_id: 1, text: "Вопрос от болельщика\n\nСтарый" } });
assert.match(texts().at(-1).text, /уже не действует/);
// a consent before the answer is nothing
assert.equal(await setConsent(env, "author", last(), OTHER.id, "name"), null);
take();
// other people's messages go their usual way
assert.notEqual((await write(777, "/start")).action, "host_talk");
assert.equal((await call("/nothing")).status, 404);
assert.equal((await call("/hosts", { method: "POST", body: {} })).status, 405);

// ---- 7) the routes ----------------------------------------------------------------------------------------------------------------
const shell = await (await handleTeamCurrentRequest(new Request("https://x.test/telegram-app-v24"), {}, "/telegram-app-v24")).text();
assert.ok(shell.indexOf("/telegram-app/v52-hosts.js?build=52.0") > 0 && shell.indexOf("/telegram-app/v52-hosts.js") < shell.indexOf("/telegram-app/v42-shell.js"));
const script = await (await handleTeamCurrentRequest(new Request(`https://x.test${SCRIPT_PATH}`), env, SCRIPT_PATH)).text();

// ---- 8) the screen ----------------------------------------------------------------------------------------------------------------
const XSS = '<img src=x onerror="window.hacked=1">';
const H1 = { id: pid, name: "Кирилл Тестов", city: "Москва", team: "Вашингтон", photo: null, accuracy: 61 }, H2 = { id: pid2, name: "Олег Пробный", city: null, team: null, photo: null, accuracy: null };
const P1 = { ok: true, ...H1, about: XSS, settled: 40, my_accuracy: 55, bracket: { id: "aaaaaaaaaaaaaaaa", champion: "Канада", final: ["Канада", "Швеция"] }, answers: [{ question: Q, answer: A, author: null }], signed_in: true, mine: false, accepts: true };
let MINE = [{ id: 7, question: Q, answer: A, host: "Кирилл Тестов", created_at: "2026-12-20 10:00:00", state: "answered", show: "none", author: null }, { id: 8, question: XSS, answer: null, host: "Олег Пробный", created_at: "2026-12-21 10:00:00", state: "sent", show: "none", author: null }];
async function makeApp({ signedIn = true, hosts = [H1, H2], profile = P1, askError = null } = {}) {
  const dom = new JSDOM('<!doctype html><html class="v42" data-v42-tab="game"><head></head><body><main id="view"><div id="v42Top"><div id="v42Bar"></div></div></main><nav id="v42Nav"><button>Матчи</button></nav></body></html>', { url: "https://x.test/telegram-app", runScripts: "outside-only", pretendToBeVisual: true });
  const { window } = dom, calls = [], opened = [];
  if (signedIn) window.Telegram = { WebApp: { initData: "x" } };
  window.HOHV44 = { openOne: async (id) => { opened.push(id); } };
  window.HOHV15 = { api: async (url, o = {}) => {
    calls.push({ url, body: o.body ? JSON.parse(o.body) : null });
    if (url === "/api/telegram-center-v35/hosts") return { ok: true, contest: { fans: { accuracy: 58 }, hosts: { accuracy: 61 } } };
    if (url.endsWith("-v52/hosts")) return { ok: true, hosts, answers: hosts.length ? [{ question: XSS, answer: A, author: "Алексей", host: H1 }] : [] };
    if (url.endsWith("/ask")) { if (askError) throw new Error(askError); return { ok: true, bot: true }; }
    if (url.endsWith("/questions")) return { ok: true, questions: MINE };
    if (url.endsWith("/consent")) return { ok: true, questions: [{ ...MINE[0], show: "anon" }, MINE[1]] };
    if (url.endsWith("/me/7")) return { ok: true, own: [{ id: 7, question: Q, answer: A, agreed: false, published: false }] };
    if (url.endsWith("/me")) return { ok: true, accepts: false };
    if (/\/hosts\/[0-9a-f]{16}$/.test(url)) return profile;
    throw new Error(`unexpected ${url}`);
  } };
  window.eval(script);
  await tick(5);
  const document = window.document;
  const click = async (sel) => { const el = document.querySelector(sel); assert.ok(el, sel); el.click(); await tick(5); };
  const page = () => (document.getElementById("v52Page")?.textContent || "").replace(/\s+/g, " ");
  return { window, document, calls, opened, click, page };
}
{
  const app = await makeApp();
  const { document, click, page } = app;
  assert.equal(document.querySelectorAll("#v52Row [data-v52-host]").length, 3, "two faces and the answer");
  assert.equal(document.querySelectorAll("#v52Row img").length, 0, "the text of a fan is never markup");
  await click('#v52Row [data-v52-go="list"]');
  assert.match(page(), /58%.*61%.*Кирилл Тестов.*Москва · «Вашингтон».*61%.*Олег Пробный/);
  await click(`#v52Page [data-v52-host="${pid}"]`);
  assert.match(page(), /болеет за «Вашингтон».*61%.*40.*55%.*Чемпион.*Канада – Швеция.*Кого из молодых.*Вопрос болельщика.*Задать вопрос/);
  assert.equal(document.querySelectorAll("#v52Page img").length, 0);
  await click("[data-v52-bracket]");
  assert.deepEqual(app.opened, ["aaaaaaaaaaaaaaaa"]);
  await click("[data-v52-ask]");
  const area = document.querySelector("[data-v52-text]"), go = () => document.querySelector("[data-v52-send]");
  assert.equal(go().disabled, true);
  area.value = "Как вы готовитесь?"; area.dispatchEvent(new app.window.Event("input", { bubbles: true }));
  assert.deepEqual([go().disabled, document.querySelector("[data-v52-left]").textContent], [false, "18 из 300"]);
  app.window.HOHV52.state.at = 0; app.document.body.append("x"); await tick(200);
  assert.equal(document.querySelector("[data-v52-text]"), area, "the field is not drawn anew while the fan types");
  await click("[data-v52-send]");
  assert.deepEqual(app.calls.find((c) => c.url.endsWith("/ask")).body, { text: "Как вы готовитесь?" });
  assert.match(page(), /Вопрос отправлен/);
  await click('#v52Page [data-v52-go="mine"]');
  assert.match(page(), /Есть ответ, публикации нет.*Ждёт ответа/);
  await click('[data-v52-pick="7"]');
  await click('[data-v52-show="7,anon"]');
  assert.deepEqual(app.calls.find((c) => c.url.endsWith("/consent")).body.show, "anon");
  assert.match(page(), /вы разрешили публикацию.*Отозвать согласие/);
  await click("[data-v52-close]");
  assert.match(page(), /Задать вопрос/, "back to the profile, not to the sent question");
  await click("[data-v52-close]"); await click("[data-v52-close]");
  assert.equal(document.getElementById("v52Page"), null);
  assert.ok(!document.documentElement.classList.contains("v52Open"));
  assert.equal(app.window.hacked, undefined);
  app.window.HOHV52.open(pid); await tick(5);
  await click("#v42Nav button");
  assert.equal(document.getElementById("v52Page"), null);
  document.documentElement.dataset.v42Tab = "matches"; await tick(150);
  assert.equal(document.getElementById("v52Row"), null, "only on «Трибуна»");
}
{
  const app = await makeApp({ askError: "too_many" });
  app.window.HOHV52.open(pid); await tick(5);
  await app.click("[data-v52-ask]");
  const area = app.document.querySelector("[data-v52-text]"); area.value = "Ещё вопрос"; area.dispatchEvent(new app.window.Event("input", { bubbles: true }));
  await app.click("[data-v52-send]");
  assert.match(app.page(), /Сегодня вы задали 3 вопроса/);
  assert.equal(app.document.querySelector("[data-v52-text]").value, "Ещё вопрос", "the text is kept");
  const own = await makeApp({ profile: { ...P1, mine: true, own: [{ id: 7, question: Q, answer: A, agreed: true, published: true }] } });
  own.window.HOHV52.open(pid); await tick(5);
  assert.equal(own.document.querySelector("[data-v52-ask]"), null);
  await own.click("[data-v52-accepts]");
  assert.equal(own.document.querySelector("[data-v52-accepts]").getAttribute("aria-checked"), "false");
  await own.click("[data-v52-own]");
  assert.deepEqual(own.calls.find((c) => c.url.endsWith("/me/7")).body, { show: false });
  assert.match(own.page(), /Виден только вам и автору.*Разрешить публикацию/);
  const closed = await makeApp({ profile: { ...P1, accepts: false }, signedIn: false });
  closed.window.HOHV52.open(pid); await tick(5);
  assert.match(closed.page(), /Сейчас не принимает вопросы/);
  assert.equal(closed.document.querySelector('#v52Row [data-v52-go="mine"]'), null, "a guest has no questions");
  assert.equal((await makeApp({ hosts: [] })).document.getElementById("v52Row"), null, "nobody: no empty card");
}
process.stdout.write("validate_host_talks_v52: ok\n");
process.exit(0);
