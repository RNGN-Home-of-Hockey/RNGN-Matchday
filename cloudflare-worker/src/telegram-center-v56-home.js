// Live Center v56: «Главное» in the order the owner approved on 2026-12-28 (the drawing «Вечер / Утро»). Everything is in the browser:
// telegram-center-v56-home-ui.js. Without this script the page is the one of v27 and the layers around it.
import { homeOrderApp } from "./telegram-center-v56-home-ui.js";

export const SCRIPT_PATH = "/telegram-app/v56-home.js";
export const BUILD = "56.1";

export function handleTelegramCenterV56(request, path) {
  if (path !== SCRIPT_PATH) return null;
  if (request.method !== "GET") return new Response("method_not_allowed", { status: 405 });
  const body = `(function(){const __name=(target,value)=>target;(${homeOrderApp.toString()})();})();`;
  return new Response(body, { headers: { "Content-Type": "application/javascript; charset=utf-8", "Cache-Control": "no-store, no-cache, must-revalidate", "X-Content-Type-Options": "nosniff" } });
}
