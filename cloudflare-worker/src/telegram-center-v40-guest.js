// Live Center v40: the script for a guest of the web version (one sign-in button, an example instead of empty blocks) and the nickname sheet.
import { guestApp } from "./telegram-center-v40-guest-ui.js";

export const SCRIPT_PATH = "/telegram-app/v40-guest.js";
export const BUILD = "40.0";

export async function handleTelegramCenterV40(request, env, path) {
  if (path !== SCRIPT_PATH) return null;
  if (request.method !== "GET") return new Response("method_not_allowed", { status: 405 });
  // wrapped in a function: the bundler adds a __name helper that must not collide with other layers
  const body = `(function(){const __name=(target,value)=>target;(${guestApp.toString()})();})();`;
  return new Response(body, {
    headers: { "Content-Type": "application/javascript; charset=utf-8", "Cache-Control": "no-store, no-cache, must-revalidate", "X-Content-Type-Options": "nosniff" },
  });
}
