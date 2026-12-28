// Live Center v48: the motions the owner chose on 2026-12-22 (the prototype «как оживить голосование»): the buttons as bars after a
// vote, the thick ring of the commentators, the line on top of a tab switch. The screen part is telegram-center-v48-motion-ui.js;
// it is loaded before the layers that draw the votes (v29, v37) and the shell (v42), which ask window.HOHV48 for it.
import { motionApp } from "./telegram-center-v48-motion-ui.js";

export const SCRIPT_PATH = "/telegram-app/v48-motion.js";
export const BUILD = "48.1"; // 48.1: the line on top fills as the tab loads, the tab is shown when it is full (2026-12-28)

export function handleTelegramCenterV48(request, path) {
  if (path !== SCRIPT_PATH) return null;
  if (request.method !== "GET") return new Response("method_not_allowed", { status: 405 });
  const body = `(function(){const __name=(target,value)=>target;(${motionApp.toString()})();})();`;
  return new Response(body, { headers: { "Content-Type": "application/javascript; charset=utf-8", "Cache-Control": "no-store, no-cache, must-revalidate", "X-Content-Type-Options": "nosniff" } });
}
