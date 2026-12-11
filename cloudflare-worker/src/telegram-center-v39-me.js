// Live Center v39: the script of the personal strip on the home screen (level, streak, predictions not made yet).
import { meStripApp } from "./telegram-center-v39-me-ui.js";

export const SCRIPT_PATH = "/telegram-app/v39-me.js";
export const BUILD = "39.0";

export async function handleTelegramCenterV39(request, env, path) {
  if (path !== SCRIPT_PATH) return null;
  if (request.method !== "GET") return new Response("method_not_allowed", { status: 405 });
  // wrapped in a function: the bundler adds a __name helper that must not collide with other layers
  const body = `(function(){const __name=(target,value)=>target;(${meStripApp.toString()})();})();`;
  return new Response(body, {
    headers: { "Content-Type": "application/javascript; charset=utf-8", "Cache-Control": "no-store, no-cache, must-revalidate", "X-Content-Type-Options": "nosniff" },
  });
}
