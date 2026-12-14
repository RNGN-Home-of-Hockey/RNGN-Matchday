// Live Center v42: the script of the new look (the tabs at the bottom, «Игра» and «Я», the poster of the match of the day,
// compact matches). It is connected only on the preview page /telegram-app-next (team-current-routes.js).
import { shellApp } from "./telegram-center-v42-shell-ui.js";

export const SCRIPT_PATH = "/telegram-app/v42-shell.js";
export const PREVIEW_PATH = "/telegram-app-next";
export const BUILD = "42.0";

export async function handleTelegramCenterV42(request, env, path) {
  if (path !== SCRIPT_PATH) return null;
  if (request.method !== "GET") return new Response("method_not_allowed", { status: 405 });
  // wrapped in a function: the bundler adds a __name helper that must not collide with other layers
  const body = `(function(){const __name=(target,value)=>target;(${shellApp.toString()})();})();`;
  return new Response(body, {
    headers: { "Content-Type": "application/javascript; charset=utf-8", "Cache-Control": "no-store, no-cache, must-revalidate", "X-Content-Type-Options": "nosniff" },
  });
}
