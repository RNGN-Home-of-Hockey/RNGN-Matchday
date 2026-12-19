// `wrangler dev` keeps its own trace log of every request in a second SQLite base next to the app's one
// (state/v3/observability, on by default). On the Moscow server it grew to 2.4 GB in nine days and made even plain
// reads write to a disk that stalls for seconds while matches are recorded (hangs of 2026-12-16 and 2026-12-19).
// The unit must switch it off, and the installed wrangler must still obey that switch: it is run here for real,
// with the Environment= lines of the unit, and once without them to prove that the check can see the log.
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const SWITCH = "X_LOCAL_OBSERVABILITY";
const unit = readFileSync(new URL("../ops/server-copy/systemd/hoh-app-copy.service", import.meta.url), "utf8");
const unitEnv = Object.fromEntries([...unit.matchAll(/^Environment=([A-Z_]+)=(.*?)\r?$/gm)].map((m) => [m[1], m[2]]));
assert.equal(unitEnv[SWITCH], "false", `hoh-app-copy.service sets ${SWITCH}=false`);

const cli = fileURLToPath(new URL("../node_modules/wrangler/bin/wrangler.js", import.meta.url));
assert.ok(existsSync(cli), "wrangler is installed (npm install)");

const freePort = () => new Promise((resolve) => {
  const server = createServer().listen(0, "127.0.0.1", () => {
    const { port } = server.address();
    server.close(() => resolve(port));
  });
});
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function keepsTraceLog(extraEnv) {
  const dir = mkdtempSync(join(tmpdir(), "hoh-trace-"));
  writeFileSync(join(dir, "worker.js"), 'export default { fetch() { console.log("hit"); return new Response("ok"); } };');
  writeFileSync(join(dir, "wrangler.jsonc"), '{"name":"trace-check","main":"worker.js","compatibility_date":"2026-01-01"}');
  const port = await freePort();
  const env = { ...process.env, CI: "1", WRANGLER_SEND_METRICS: "false" };
  delete env[SWITCH];
  const child = spawn(process.execPath, [cli, "dev", "--local", "--ip", "127.0.0.1", "--port", String(port), "--persist-to", join(dir, "state"), "--show-interactive-dev-session=false"],
    { cwd: dir, env: { ...env, ...extraEnv }, stdio: "ignore", detached: process.platform !== "win32" });
  try {
    let answered = 0;
    for (let i = 0; i < 120 && answered < 5; i += 1) {
      try {
        const response = await fetch(`http://127.0.0.1:${port}/`, { signal: AbortSignal.timeout(5000) });
        if ((await response.text()) === "ok") answered += 1;
      } catch { await sleep(500); }
    }
    assert.equal(answered, 5, "wrangler dev answers");
    await sleep(2000);
    return existsSync(join(dir, "state/v3/observability"));
  } finally {
    const closed = new Promise((resolve) => child.once("exit", resolve));
    if (process.platform === "win32") spawnSync("taskkill", ["/pid", String(child.pid), "/T", "/F"], { stdio: "ignore" });
    else process.kill(-child.pid, "SIGKILL");
    await closed;
    rmSync(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 });
  }
}

assert.equal(await keepsTraceLog({}), true, "without the switch wrangler keeps the log (else this check proves nothing)");
assert.equal(await keepsTraceLog({ [SWITCH]: unitEnv[SWITCH] }), false, "with the unit's switch there is no trace log");
console.log("server trace log off: ok");
