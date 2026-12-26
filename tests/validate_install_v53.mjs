// v53: «Поставить на экран телефона» in the bot, the manifest of the app, the two videos (the owner, 2026-12-26).
import assert from "node:assert/strict";
import fs from "node:fs";
import worker from "../cloudflare-worker/src/worker-entry.js";
import { INSTALL_BUTTON, MANIFEST_PATH, handleInstallUpdate, installText } from "../cloudflare-worker/src/telegram-center-v53-install.js";

const PUBLIC = new URL("../cloudflare-worker/public/", import.meta.url);
const run = async (update, videoOk = true) => {
  const calls = [];
  const res = await handleInstallUpdate(update, async (method, payload) => { calls.push([method, payload]); return { ok: method !== "sendVideo" || videoOk }; });
  return { ...res, calls };
};
const msg = (text, type = "private") => ({ message: { text, chat: { id: 7, type } } });
const tap = (data) => ({ callback_query: { id: "q", data, message: { chat: { id: 7 } } } });

// what is ours and what is not
for (const t of ["/start", "/start host", "/start login_abcdefghijklmnopqrstuv", "/admin", "/smm_add @x", "/installer", "install"]) assert.equal((await run(msg(t))).handled, false, t);
assert.equal((await run(msg("/install", "group"))).handled, false, "private chats only");
assert.equal((await run(tap("wl:ok:1"))).handled, false);

// the question, then the video with the steps
for (const u of [msg("/install"), msg("/start install"), tap(INSTALL_BUTTON.callback_data)]) {
  const r = await run(u);
  const [method, p] = r.calls.at(-1);
  assert.equal(method, "sendMessage");
  assert.deepEqual(p.reply_markup.inline_keyboard[0].map((b) => b.text), ["iPhone", "Android"]);
}
for (const phone of ["ios", "android"]) {
  const r = await run(tap(`in:${phone}`));
  assert.deepEqual(r.calls.map((c) => c[0]), ["answerCallbackQuery", "sendVideo"]);
  const p = r.calls[1][1];
  assert.equal(p.video, `https://hoh.winpro.media/install/${phone}.mp4?v=1`);
  assert.ok(p.caption.length < 1024, "fits under a video");
  assert.equal((p.caption.match(/^\d\. /gm) || []).length, 4);
  assert.ok(p.caption.indexOf("с новой иконки") < p.caption.indexOf("Войти через Telegram"), "the sign-in comes after the icon");
  const bad = await run(tap(`in:${phone}`), false);
  assert.equal(bad.calls.at(-1)[0], "sendMessage", "no video: the steps as a text");
  assert.equal(bad.calls.at(-1)[1].text, installText(phone));
}
assert.match(installText("ios"), /Safari/);
assert.match(installText("android"), /Chrome/);

// the files and the page
const env = { ASSETS: { fetch: async (req) => new Response(fs.readFileSync(new URL(new URL(req.url).pathname.slice(1), PUBLIC)), { headers: { "Content-Type": "video/mp4" } }) } };
const get = (path) => worker.fetch(new Request(`https://x.test${path}`), env, {});
const m = await get(MANIFEST_PATH);
assert.match(m.headers.get("Content-Type"), /^application\/manifest\+json/);
const manifest = await m.json();
assert.equal(manifest.display, "standalone");
assert.equal(manifest.start_url, "/app");
for (const i of manifest.icons) assert.ok(fs.existsSync(new URL(i.src.slice(1), PUBLIC)), i.src);
const html = await (await get("/app")).text();
assert.equal(html.split('rel="manifest"').length, 2, "linked once");
for (const phone of ["ios", "android"]) {
  const r = await get(`/install/${phone}.mp4`);
  assert.equal(r.status, 200);
  const size = (await r.arrayBuffer()).byteLength;
  assert.ok(size > 150_000 && size < 8_000_000, `${phone}: ${size}`);
}
console.log("install v53 validation passed");
