// The Home of Hockey icon (the owner, 2026-12-14: «нужен логотип HoH на иконку сайта и страницы»): the files are served, every
// HTML page of the worker links them once, other answers are left alone.
import assert from "node:assert/strict";
import fs from "node:fs";
import worker from "../cloudflare-worker/src/worker-entry.js";
import { ICON_PATHS, ICON_LINKS, addIconLinks, withIcons } from "../cloudflare-worker/src/site-icons.js";

const PUBLIC = new URL("../cloudflare-worker/public/", import.meta.url);
for (const p of ICON_PATHS) {
  const file = new URL(p.slice(1), PUBLIC);
  assert.ok(fs.existsSync(file), `${p} is in the public folder`);
  const head = fs.readFileSync(file).subarray(0, 8);
  if (p.endsWith(".png")) assert.equal(head.subarray(1, 4).toString(), "PNG", `${p} is a PNG`);
  else assert.deepEqual([...head.subarray(0, 4)], [0, 0, 1, 0], `${p} is an ICO`);
}

const env = { ASSETS: { fetch: async (req) => { const p = new URL(req.url).pathname; return new Response(fs.readFileSync(new URL(p.slice(1), PUBLIC)), { headers: { "Content-Type": p.endsWith(".ico") ? "image/x-icon" : "image/png" } }); } } };
const get = (path, method = "GET") => worker.fetch(new Request(`https://x.test${path}`, { method }), env, {});

// the files
for (const p of ICON_PATHS) {
  const r = await get(p);
  assert.equal(r.status, 200, p);
  assert.match(r.headers.get("Cache-Control"), /max-age=86400/);
}
assert.equal((await get("/favicon.ico", "HEAD")).status, 200);

// the pages: the app and its old look get the links in <head>, once
for (const path of ["/app", "/telegram-app-classic"]) {
  const html = await (await get(path)).text();
  assert.equal(html.split(ICON_LINKS).length - 1, 1, `${path} links the icon once`);
  assert.ok(html.indexOf(ICON_LINKS) < html.toLowerCase().indexOf("</head>"), "inside <head>");
}

// the rules
assert.equal(addIconLinks("<html><head><title>x</title></head><body></body></html>"), `<html><head><title>x</title>${ICON_LINKS}</head><body></body></html>`);
assert.equal(addIconLinks("<html><HEAD lang=ru><body>"), `<html><HEAD lang=ru>${ICON_LINKS}<body>`);
const own = '<head><link rel="icon" href="/other.png"></head>';
assert.equal(addIconLinks(own), own, "a page with its own icon keeps it");
assert.equal(addIconLinks("<p>a piece</p>"), "<p>a piece</p>", "a piece of HTML is not a page");
const json = new Response('{"ok":true}', { headers: { "Content-Type": "application/json" } });
assert.equal(await withIcons(new Request("https://x.test/api"), json), json, "an API answer is not touched");
const page = await withIcons(new Request("https://x.test/p"), new Response("<head></head>", { status: 404, headers: { "Content-Type": "text/html; charset=utf-8", "Content-Length": "13", "X-A": "1" } }));
assert.equal(page.status, 404);
assert.equal(page.headers.get("X-A"), "1");
assert.equal(page.headers.get("Content-Length"), null);
assert.equal(await page.text(), `<head>${ICON_LINKS}</head>`);

console.log("site icons validation passed");
