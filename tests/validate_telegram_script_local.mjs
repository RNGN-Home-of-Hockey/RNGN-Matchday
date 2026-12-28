// The app must open where telegram.org is blocked (2026-12-28: subscribers saw an empty page): Telegram's script comes from our own
// address, and no page of the worker makes the browser wait for a script or a style of another site.
import assert from "node:assert/strict";
import fs from "node:fs";
import { JSDOM } from "jsdom";
import worker from "../cloudflare-worker/src/worker-entry.js";

const FILE = new URL("../cloudflare-worker/public/telegram-app/telegram-web-app.js", import.meta.url);
const env = { ASSETS: { fetch: async () => new Response(fs.readFileSync(FILE), { headers: { "Content-Type": "text/javascript" } }) } };
const get = (path) => worker.fetch(new Request(`https://x.test${path}`), env, {});

for (const path of ["/app", "/telegram-app", "/telegram-app-v24", "/telegram-app-classic"]) {
  const html = await (await get(path)).text();
  const tags = html.match(/<script[^>]+src=[^>]+>|<link[^>]+rel="stylesheet"[^>]*>/g);
  assert.ok(tags.length > 5, path);
  for (const tag of tags) assert.doesNotMatch(tag, /(?:src|href)="(?:https?:)?\/\//, `${path} waits for another site: ${tag}`);
  assert.equal(html.split("/telegram-app/telegram-web-app.js?v=").length - 1, 1, path);
  assert.match(html, /telegram-web-app\.js\?v=\d+"><\/script><script src="\/telegram-app\/v36-login\.js/, "the sign-in layer comes right after it");
}
const SRC = new URL("../cloudflare-worker/src/", import.meta.url);
for (const f of fs.readdirSync(SRC)) if (f.endsWith(".js")) assert.ok(!fs.readFileSync(new URL(f, SRC), "utf8").includes('src="https://telegram.org'), `${f} loads a script from telegram.org`);

const res = await get("/telegram-app/telegram-web-app.js?v=1");
assert.equal(res.status, 200);
assert.match(res.headers.get("Content-Type"), /javascript/);
assert.match(res.headers.get("Cache-Control"), /max-age=86400/);

// the copy works from our address: inside Telegram the sign-in data arrives, in a browser it is empty
const script = await res.text();
for (const [hash, initData] of [["#tgWebAppData=user%3D1%26hash%3Dabc&tgWebAppVersion=8.0&tgWebAppPlatform=ios", "user=1&hash=abc"], ["", ""]]) {
  const { window } = new JSDOM("<!doctype html><body></body>", { url: `https://hoh.winpro.media/app${hash}`, runScripts: "outside-only" });
  window.eval(script);
  assert.equal(window.Telegram.WebApp.initData, initData);
  assert.equal(typeof window.Telegram.WebApp.ready, "function");
}
console.log("telegram script from our own address: passed");
