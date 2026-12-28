// Live Center v55: the commentators of the games on the cards and on the page of a game. The rules are in telegram-center-v55-hosts-data.js.
//   GET /api/telegram-center-v55/commentators   {"games": {"nhl:<game_pk>" | "wjc:<number>": [{name, host}]}}, host = the public id of the profile or null
import { gamesNow, resultsOf } from "./telegram-center-v44-bracket.js";
import { commentatorsPayload, syncCommentators } from "./telegram-center-v55-hosts-data.js";
import { commentatorsApp } from "./telegram-center-v55-hosts-ui.js";

export const SCRIPT_PATH = "/telegram-app/v55-commentators.js";
export const BUILD = "55.1";
const API = "/api/telegram-center-v55/commentators";

function json(payload, status = 200) {
  return new Response(JSON.stringify(payload), { status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });
}

export async function handleTelegramCenterV55(request, env, path) {
  if (path !== SCRIPT_PATH && path !== API) return null;
  if (request.method !== "GET") return json({ ok: false, error: "method_not_allowed" }, 405);
  if (path === SCRIPT_PATH) {
    return new Response(`(function(){const __name=(target,value)=>target;(${commentatorsApp.toString()})();})();`, { headers: { "Content-Type": "application/javascript; charset=utf-8", "Cache-Control": "no-store, no-cache, must-revalidate", "X-Content-Type-Options": "nosniff" } });
  }
  if (!env?.DB) return json({ ok: false, error: "missing_d1_binding" }, 503);
  try { return json(await commentatorsPayload(env.DB)); } catch (error) {
    console.error("v55 commentators failed", String(error?.message || error));
    return json({ ok: false, error: "commentators_failed" }, 503);
  }
}

// every 5 minutes (worker-entry.js)
export async function runCommentators(env, options = {}) {
  if (!env?.COMMENTATORS_SHEET || !env?.DB) return { ok: true, skipped: true };
  return syncCommentators(env, { ...options, wjcGames: await gamesNow(env.DB, await resultsOf(env.DB)) });
}
