// Live Center v42: the script of the new look (the tabs at the bottom, «Трибуна» and «Профиль», the poster of the match of the day,
// compact matches). Since 2026-12-14 it is a part of the app on every address of it (team-current-routes.js).
import { shellApp } from "./telegram-center-v42-shell-ui.js";

export const SCRIPT_PATH = "/telegram-app/v42-shell.js";
export const APP_PATH = "/app"; // the permanent address of the app: always the current look, no version number
export const PREVIEW_PATH = "/telegram-app-next"; // where the look was shown before it became the main one
export const CLASSIC_PATH = "/telegram-app-classic"; // the look before v42
export const BUILD = "42.8"; // 42.8: the odds under the cover in «Матчи», one «Назад» on the cards of «Трибуна»; 42.7: a tab waits for the line of v48 (2026-12-28); 42.6: the odds in «Матчи» under the teams, not over them (2026-12-26); 42.5: no even scale of v49 in the narrow rows; 42.4: the old screen stays while a tab is made, a line on top (v48, 2026-12-22); 42.3: no title on «Главное» (2026-12-21); 42.2: «Игра» became «Трибуна» (2026-12-14)

export async function handleTelegramCenterV42(request, env, path) {
  if (path !== SCRIPT_PATH) return null;
  if (request.method !== "GET") return new Response("method_not_allowed", { status: 405 });
  // wrapped in a function: the bundler adds a __name helper that must not collide with other layers
  const body = `(function(){const __name=(target,value)=>target;(${shellApp.toString()})();})();`;
  return new Response(body, {
    headers: { "Content-Type": "application/javascript; charset=utf-8", "Cache-Control": "no-store, no-cache, must-revalidate", "X-Content-Type-Options": "nosniff" },
  });
}
