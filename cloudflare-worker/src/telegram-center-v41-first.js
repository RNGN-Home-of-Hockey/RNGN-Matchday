// Live Center v41: the script with the small fixes of the first screen (pictures without a delay, no arrow over the text, no «КХЛ · скоро»).
import { firstScreenApp } from "./telegram-center-v41-first-ui.js";

export const SCRIPT_PATH = "/telegram-app/v41-first.js";
export const BUILD = "41.0";

export async function handleTelegramCenterV41(request, env, path) {
  if (path !== SCRIPT_PATH) return null;
  if (request.method !== "GET") return new Response("method_not_allowed", { status: 405 });
  // wrapped in a function: the bundler adds a __name helper that must not collide with other layers
  const body = `(function(){const __name=(target,value)=>target;(${firstScreenApp.toString()})();})();`;
  return new Response(body, {
    headers: { "Content-Type": "application/javascript; charset=utf-8", "Cache-Control": "no-store, no-cache, must-revalidate", "X-Content-Type-Options": "nosniff" },
  });
}
