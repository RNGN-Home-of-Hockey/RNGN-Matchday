// The Telegram photo of a fan for the circles of the voters (the owner, 2026-12-22: «да» to keeping the photo from Telegram).
// Runs on SQLite with the tables of the real migrations; Telegram is a fake fetch (no network, no real photos).
import assert from "node:assert/strict";
import fs from "node:fs";
import { createHmac } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { refreshTelegramPhoto, photoUrlsFor, photoUrlsOf, handleTelegramPhotos, forgetMemo, CHECK_AGAIN_MS, NEW_LAUNCH_MS, PHOTO_API } from "../cloudflare-worker/src/telegram-center-tg-photos.js";

const MIG = new URL("../migrations/", import.meta.url);
const migration = (file) => fs.readFileSync(new URL(file, MIG), "utf8");
const createOf = (file, table) => migration(file).match(new RegExp(`CREATE TABLE IF NOT EXISTS ${table} \\(([\\s\\S]*?)\\n\\);`))[0];
const raw = new DatabaseSync(":memory:");
raw.exec("PRAGMA foreign_keys=OFF;"); // app_user_profiles points at teams, which this test does not need
raw.exec(createOf("0001_hoh_data_core.sql", "telegram_users"));
raw.exec(createOf("0028_user_profiles_and_exact_player_news.sql", "app_user_profiles"));
raw.exec(migration("0067_telegram_photos.sql"));
raw.exec(migration("0071_user_public_ids.sql"));
const stmt = (sql, args = []) => ({
  bind: (...a) => stmt(sql, a),
  all: async () => ({ results: raw.prepare(sql).all(...args).map((x) => ({ ...x })) }),
  first: async () => { const x = raw.prepare(sql).get(...args); return x ? { ...x } : null; },
  run: async () => { const r = raw.prepare(sql).run(...args); return { meta: { changes: Number(r.changes) } }; },
});
const TOKEN = "123456:TEST";
const env = { DB: { prepare: (sql) => stmt(sql) }, TELEGRAM_CENTER_BOT_TOKEN: TOKEN };
const initDataFor = (user, authDate) => {
  const params = new URLSearchParams({ auth_date: String(authDate), query_id: "AAE", user: JSON.stringify(user) });
  const check = [...params.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => `${k}=${v}`).join("\n");
  const secret = createHmac("sha256", "WebAppData").update(TOKEN).digest();
  params.set("hash", createHmac("sha256", secret).update(check).digest("hex"));
  return params.toString();
};
const reqFor = (initData) => new Request("https://hoh.test/api/telegram-center-v29/me", { headers: initData ? { "X-Telegram-Init-Data": initData } : {} });

// a fake Telegram: what photo each user has now (null = none / hidden), and whether the Bot API answers
const photos = new Map();
let botDown = false;
const asked = [];
const fakeJpeg = (seed, n = 3000) => { const b = new Uint8Array(n); b[0] = 0xff; b[1] = 0xd8; for (let i = 2; i < n; i++) b[i] = (seed * 31 + i) & 255; return b; };
const fetchImpl = async (url) => {
  url = String(url);
  asked.push(url.replace(TOKEN, "<token>"));
  const u = new URL(url);
  if (u.hostname === "t.me") return new Response(fakeJpeg(99, 5000), { headers: { "content-type": "image/jpeg" } });
  if (botDown) return new Response("down", { status: 502 });
  const method = u.pathname.split("/").pop();
  if (method === "getUserProfilePhotos") {
    const p = photos.get(Number(u.searchParams.get("user_id")));
    const sizes = p ? [160, 320, 640].map((w) => ({ file_id: `${p}_${w}`, file_unique_id: `${p}u${w}`, width: w, height: w, file_size: w * 20 })) : [];
    return Response.json({ ok: true, result: { total_count: p ? 1 : 0, photos: p ? [sizes.reverse()] : [] } });
  }
  if (method === "getFile") return Response.json({ ok: true, result: { file_path: `photos/${u.searchParams.get("file_id")}.jpg` } });
  if (u.pathname.startsWith(`/file/bot${TOKEN}/photos/`)) {
    const seed = u.pathname.includes("_160") ? Number(u.pathname.match(/p(\d+)_/)[1]) : 0;
    return new Response(fakeJpeg(seed), { headers: { "content-type": "image/jpeg" } });
  }
  return new Response("?", { status: 404 });
};
const row = (id) => { const x = raw.prepare("SELECT * FROM app_user_tg_photos WHERE telegram_user_id=?").get(id); return x ? { ...x } : null; };
const T0 = Date.UTC(2026, 11, 22, 10, 0);
// telegramAuth compares auth_date with the real clock, so the clock of this test stands at T0: otherwise the signatures below
// expire a day after T0 and the test fails on every later date. The check itself stays on: section 8 sends an expired signature.
Date.now = () => T0;
const sec = (ms) => Math.floor(ms / 1000);
const ANNA = { id: 501, first_name: "Анна" };
const BORIS = { id: 502, first_name: "Борис" };

// ---- 1) the photo is saved on the first opening: the 160 px size, downloaded on the server -----------------------------------
photos.set(501, "p1");
let r = await refreshTelegramPhoto(reqFor(initDataFor(ANNA, sec(T0))), env, { nowMs: T0, fetchImpl });
assert.equal(r.state, "saved");
let a = row(501);
assert.equal(a.version, "tg:p1u160", "the smallest size that is at least 96 px");
assert.equal(a.photo_mime, "image/jpeg");
assert.equal(a.photo_bytes, 3000);
assert.ok(asked.some((x) => x.includes("getFile?file_id=p1_160")));
assert.ok(!JSON.stringify(a).includes(TOKEN), "nothing kept holds the bot token");

// ---- 2) not asked again in the same launch; asked on a new launch after 5 min; same photo → no new download ---------------
asked.length = 0;
r = await refreshTelegramPhoto(reqFor(initDataFor(ANNA, sec(T0))), env, { nowMs: T0 + 60000, fetchImpl });
assert.ok(r.skipped, "the same launch a minute later asks nobody");
assert.equal(asked.length, 0);
forgetMemo();
r = await refreshTelegramPhoto(reqFor(initDataFor(ANNA, sec(T0))), env, { nowMs: T0 + NEW_LAUNCH_MS + 1000, fetchImpl });
assert.equal(r.skipped, "fresh", "an old launch inside 6 hours is not asked again, even from a new isolate");
r = await refreshTelegramPhoto(reqFor(initDataFor(ANNA, sec(T0 + 600000))), env, { nowMs: T0 + 600000, fetchImpl });
assert.equal(r.state, "same", "a new launch asks Telegram, the photo is the same");
assert.equal(asked.filter((x) => x.includes("getFile")).length, 0, "and it is not downloaded again");

// ---- 3) the fan changes the photo in Telegram → updated at the next opening, and the link changes -------------------------
const url1 = (await photoUrlsFor(env, [501])).get(501);
const pidOf = (id) => raw.prepare("SELECT public_id p FROM user_public_ids WHERE telegram_user_id=?").get(id)?.p;
assert.match(pidOf(501), /^[0-9a-f]{16}$/);
assert.match(url1, new RegExp(`^${PHOTO_API}/${pidOf(501)}/[0-9a-f]{24}\\.jpg$`), "a random number in the address, not the one of the account");
photos.set(501, "p2");
forgetMemo();
r = await refreshTelegramPhoto(reqFor(initDataFor(ANNA, sec(T0 + 1200000))), env, { nowMs: T0 + 1200000, fetchImpl });
assert.equal(r.state, "saved");
assert.equal(row(501).version, "tg:p2u160");
const url2 = (await photoUrlsFor(env, [501])).get(501);
assert.notEqual(url2, url1, "a new photo gets a new link");
assert.equal(url2.split("/")[3], url1.split("/")[3], "the public number of the person stays");
// and without a new launch it is checked again after 6 hours anyway
photos.set(501, "p3");
forgetMemo();
r = await refreshTelegramPhoto(reqFor(initDataFor(ANNA, sec(T0 + 1200000))), env, { nowMs: T0 + 1200000 + CHECK_AGAIN_MS + 1, fetchImpl });
assert.equal(row(501).version, "tg:p3u160");

// ---- 4) the served picture: the signed link opens it, the id alone or an old link do not ---------------------------------
const url3 = (await photoUrlsFor(env, [501])).get(501);
let res = await handleTelegramPhotos(new Request("https://hoh.test" + url3), env, url3);
assert.equal(res.status, 200);
assert.equal(res.headers.get("content-type"), "image/jpeg");
assert.match(res.headers.get("cache-control"), /^private/);
assert.deepEqual(new Uint8Array(await res.arrayBuffer()), fakeJpeg(3));
for (const bad of [url2, `${PHOTO_API}/501`, url3.replace(pidOf(501), "501"), `${PHOTO_API}/${pidOf(501)}`, `${PHOTO_API}/${pidOf(501)}/${"0".repeat(24)}.jpg`, url3.replace(pidOf(501), "0123456789abcdef")]) {
  res = await handleTelegramPhotos(new Request("https://hoh.test" + bad), env, bad);
  assert.equal(res.status, 404, `not opened: ${bad}`);
}
assert.equal(await handleTelegramPhotos(new Request("https://hoh.test/api/other"), env, "/api/other"), null);

// ---- 5) the photo of the profile wins over the Telegram one ----------------------------------------------------------------
raw.prepare("INSERT INTO telegram_users(telegram_user_id) VALUES(501)").run();
raw.prepare("INSERT INTO app_user_profiles(telegram_user_id,avatar_mime,avatar_base64,avatar_bytes,updated_at) VALUES(501,'image/webp','UklGRg==',6,'2026-12-22 09:00:00')").run();
assert.equal((await photoUrlsFor(env, [502], { profileOnly: true })).get(502), null);
const own = (await photoUrlsFor(env, [501])).get(501);
assert.notEqual(own, url3);
assert.equal((await photoUrlsFor(env, [501], { profileOnly: true })).get(501), own, "the uploaded photo only: the same address");
res = await handleTelegramPhotos(new Request("https://hoh.test" + own), env, own);
assert.equal(res.headers.get("content-type"), "image/webp");
assert.equal(Buffer.from(await res.arrayBuffer()).toString("base64"), "UklGRg==", "the picture of the profile by the same kind of link");
// the table is not there yet (the new code before its migration): the initials, never the number of the account
raw.exec("ALTER TABLE user_public_ids RENAME TO away");
const realError = console.error;
console.error = () => {};
assert.equal((await photoUrlsFor(env, [501])).get(501), null);
console.error = realError;
raw.exec("ALTER TABLE away RENAME TO user_public_ids");
raw.prepare("UPDATE app_user_profiles SET avatar_base64=NULL WHERE telegram_user_id=501").run();
assert.equal((await photoUrlsFor(env, [501], { profileOnly: true })).get(501), null, "a Telegram photo is not an uploaded one");
assert.equal((await photoUrlsFor(env, [501])).get(501), url3, "the profile photo removed → the Telegram one again");

// ---- 6) removed or hidden in Telegram → cleared, the initials (null) -------------------------------------------------------
photos.set(501, null);
forgetMemo();
r = await refreshTelegramPhoto(reqFor(initDataFor(ANNA, sec(T0 + 2 * CHECK_AGAIN_MS))), env, { nowMs: T0 + 2 * CHECK_AGAIN_MS, fetchImpl });
assert.equal(r.state, "cleared");
assert.equal(row(501).photo_base64, null);
assert.equal((await photoUrlsFor(env, [501, 777])).get(501), null);
assert.equal((await photoUrlsFor(env, [501, 777])).get(777), null, "a person never seen: initials");
res = await handleTelegramPhotos(new Request("https://hoh.test" + url3), env, url3);
assert.equal(res.status, 404, "the old link of a removed photo opens nothing");

// ---- 7) the Bot API down: the photo_url of the Mini App is the spare; with neither, the kept photo stays ------------------
botDown = true;
photos.set(502, "p7");
r = await refreshTelegramPhoto(reqFor(initDataFor({ ...BORIS, photo_url: "https://t.me/i/userpic/320/abc.jpg" }, sec(T0))), env, { nowMs: T0, fetchImpl });
assert.equal(r.state, "saved");
assert.match(row(502).version, /^url:/);
assert.equal(row(502).photo_bytes, 5000);
forgetMemo();
r = await refreshTelegramPhoto(reqFor(initDataFor({ ...BORIS, photo_url: "https://evil.example/x.jpg" }, sec(T0 + CHECK_AGAIN_MS + 1))), env, { nowMs: T0 + CHECK_AGAIN_MS + 2, fetchImpl });
assert.equal(r.skipped, "unreachable", "a photo_url outside Telegram is never fetched");
assert.ok(!asked.some((x) => x.includes("evil.example")));
assert.match(row(502).version, /^url:/, "the kept photo stays when Telegram cannot be asked");
botDown = false;

// ---- 8) no identity or a forged one: nothing asked, nothing kept -----------------------------------------------------------
asked.length = 0;
forgetMemo();
assert.equal((await refreshTelegramPhoto(reqFor(""), env, { nowMs: T0, fetchImpl })).skipped, "no_identity");
const forged = initDataFor({ id: 503 }, sec(T0)).replace(/hash=[0-9a-f]+/, "hash=" + "a".repeat(64));
assert.equal((await refreshTelegramPhoto(reqFor(forged), env, { nowMs: T0, fetchImpl })).skipped, "telegram_signature_invalid");
const expired = initDataFor({ id: 503 }, sec(T0) - 86400 - 1);
assert.equal((await refreshTelegramPhoto(reqFor(expired), env, { nowMs: T0, fetchImpl })).skipped, "telegram_init_data_expired", "a signature older than a day is refused");
assert.equal(asked.length, 0);
assert.equal(row(503), null);

// ---- 9) photoUrlsOf for the voter circles: only the people with a photo ------------------------------------------------------
{
  const m = await photoUrlsOf(env, [501, 502, 777]);
  assert.deepEqual([...m.keys()], [502], "501 hid the photo, 777 never came: no entries, the circles show initials");
  assert.match(m.get(502), new RegExp(`^${PHOTO_API}/${pidOf(502)}/[0-9a-f]{24}\\.jpg$`));
}

console.log("tg photos: ok");
