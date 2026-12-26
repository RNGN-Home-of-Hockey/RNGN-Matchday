// Live Center v50: what the app can do, shown once to everybody at the first visit (the owner, 2026-12-26: «в самом приложении при
// первом входе всем покажут, какие есть функции и фишки»), and the greeting of the bot to a plain /start or /help.
// The screen part is telegram-center-v50-welcome-ui.js; «seen» of a signed-in fan is fan_profiles.welcome_at (v33 /me).
import { TOURNAMENT as T, lockOf } from "./telegram-center-v44-bracket-data.js";
import { welcomeApp } from "./telegram-center-v50-welcome-ui.js";

export const SCRIPT_PATH = "/telegram-app/v50-welcome.js";
export const BUILD = "50.0";
// after the final there is nothing to guess in the tournament any more
const OVER_AT = Date.parse(T.games[T.games.length - 1].start) + 3 * 3600000;

// "bracket": the bracket can still be filled in · "games": only the games can be guessed · "over": the tournament is finished
export function wjcPhase(now = Date.now()) {
  return now < Date.parse(lockOf(T)) ? "bracket" : now < OVER_AT ? "games" : "over";
}

// What the bot says to a plain /start, /menu, /help and /app.
export function botWelcome(now = Date.now()) {
  const phase = wjcPhase(now);
  const lines = [
    phase === "bracket" ? `🏆 МЧМ-2027: сетка турнира (до ${T.closes_ru}) и прогнозы на матчи` : phase === "games" ? "🏆 МЧМ-2027: прогнозы на матчи" : "",
    "🎯 Прогнозы на НХЛ: очки и место в рейтинге",
    "🚨 Голы на видео и голос за «Топовый гол»",
    "💬 Вопрос недели и ваши вопросы комментаторам на «Трибуне»",
    "📊 Расписание, счёт и таблица",
    "🔔 Отчёты о матчах ваших игроков и утренние итоги прогнозов", // what the bot really sends: no goal alerts (TELEGRAM_CENTER_EVENT_STREAM_ENABLED=0)
  ].filter(Boolean);
  const lead = phase === "over" ? "Угадывайте матчи и соревнуйтесь с другими болельщиками." : "Угадывайте матчи и соревнуйтесь с нашими комментаторами.";
  return { text: `🏒 Это Home of Hockey: НХЛ${phase === "over" ? "" : " и МЧМ"} в одном приложении. ${lead}\n\n${lines.join("\n")}`, button: "🏒 Открыть приложение" };
}

export function handleTelegramCenterV50(request, path, now = Date.now()) {
  if (path !== SCRIPT_PATH) return null;
  if (request.method !== "GET") return new Response("method_not_allowed", { status: 405 });
  // the clock of the server goes with the script: the slide about the bracket changes by it, not by the clock of the phone
  const settings = JSON.stringify({ now, lock: Date.parse(lockOf(T)), over: OVER_AT, closes_ru: T.closes_ru, look: T.look }).replace(/</g, "\\u003c");
  const body = `(function(){const __name=(target,value)=>target;(${welcomeApp.toString()})(${settings});})();`;
  return new Response(body, { headers: { "Content-Type": "application/javascript; charset=utf-8", "Cache-Control": "no-store, no-cache, must-revalidate", "X-Content-Type-Options": "nosniff" } });
}
