// Live Center v38: the script that makes the app feel native in Telegram (theme, system Back, vibration, links into the app).
import { nativeApp } from "./telegram-center-v38-native-ui.js";

export const SCRIPT_PATH = "/telegram-app/v38-native.js";
export const BUILD = "38.0";

export async function handleTelegramCenterV38(request, env, path) {
  if (path !== SCRIPT_PATH) return null;
  if (request.method !== "GET") return new Response("method_not_allowed", { status: 405 });
  // wrapped in a function: the bundler adds a __name helper that must not collide with other layers
  const body = `(function(){const __name=(target,value)=>target;(${nativeApp.toString()})();})();`;
  return new Response(body, {
    headers: { "Content-Type": "application/javascript; charset=utf-8", "Cache-Control": "no-store, no-cache, must-revalidate", "X-Content-Type-Options": "nosniff" },
  });
}
