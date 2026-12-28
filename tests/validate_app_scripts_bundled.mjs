// The scripts of the app the way they are really served: bundled with keepNames, as wrangler does. The bundler puts __name() calls into
// every function; a script served through toString() without its own __name dies at the first line (game-follow and preferences did).
import assert from "node:assert/strict";
import { build } from "esbuild";
import { JSDOM } from "jsdom";

const out = await build({ entryPoints: ["cloudflare-worker/src/team-current-routes.js"], bundle: true, format: "esm", platform: "neutral", keepNames: true, write: false, logLevel: "error", external: ["cloudflare:*", "node:*"] });
const { handleTeamCurrentRequest: handle } = await import(`data:text/javascript;base64,${Buffer.from(out.outputFiles[0].contents).toString("base64")}`);
const get = async (path) => (await handle(new Request(`https://x.test${path}`), {}, path.split("?")[0])).text();

const page = await get("/app");
const scripts = [...new Set([...page.matchAll(/\/telegram-app\/[a-z0-9-]+\.js[^"']*/g)].map((m) => m[0]))]
  .filter((s) => !s.startsWith("/telegram-app/telegram-web-app.js")); // Telegram's own file, served as it is, not bundled
assert.ok(scripts.length > 20, `the page has its scripts: ${scripts.length}`);
let checked = 0;
for (const path of scripts) {
  const body = await get(path);
  if (!body.includes("__name(")) continue;
  checked += 1;
  assert.match(body, /const __name\s*=/, `${path} uses __name and does not define it`);
}
assert.ok(checked > 10, "the bundle has the __name calls, as on the server");

// preferences.js: tells the server the time zone and nothing else — the settings of the person stay as they are
const run = async (path, signed) => {
  const w = new JSDOM("<!doctype html><body></body>", { runScripts: "outside-only", url: "https://x.test/app" }).window;
  const sent = [];
  w.HOHAuth = { signedIn: () => signed };
  w.fetch = async (url, o = {}) => { sent.push([url, o.method || "GET", o.body ? JSON.parse(o.body) : null]); return { ok: true, json: async () => ({}) }; };
  w.eval(await get(path));
  await new Promise((r) => setTimeout(r, 30));
  w.close();
  return sent;
};
const timezone_name = Intl.DateTimeFormat().resolvedOptions().timeZone;
assert.deepEqual(await run("/telegram-app/preferences.js", true), [["/api/telegram-center-notifications-v2/me", "POST", { timezone_name }]]);
assert.deepEqual(await run("/telegram-app/preferences.js", false), [], "a guest sends nothing");
await run("/telegram-app/game-follow.js", true);
console.log(`app scripts bundled: ok, ${checked} of ${scripts.length} use __name`);
