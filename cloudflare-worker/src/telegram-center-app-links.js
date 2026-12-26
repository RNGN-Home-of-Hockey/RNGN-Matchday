// Links from the bot's messages into the app (stage 1 of the 2026-12-10 interface review).
// A button of the bot opens the app with "?go=<link>" in the address; the v38 layer of the app reads it and opens the screen.
// The formats are the ones v38 understands: match_<id> · goals_<id> · player_<id> · team_<TRI> · news_<id> · predict · me · tab_<name> ·
// talk_<public id> (the profile of a commentator, v52) ·
// host (the form of a commentator) · hosts (the summary for the admins) · admin (the numbers for the SMM, v51).
const DEFAULT_APP_URL = "https://hoh.winpro.media/app"; // the owner's own name for the Moscow server, as every app button of the bot
const TABS = new Set(["home", "games", "matches", "broadcasts", "teams", "players", "me", "follows"]);

// A link the app will understand, in its canonical form, or "" — nothing else ever reaches a button.
export function appLink(raw) {
  const text = String(raw == null ? "" : raw).trim();
  if (!text || text.length > 64 || !/^[A-Za-z0-9_-]+$/.test(text)) return "";
  const cut = text.indexOf("_"), kind = (cut < 0 ? text : text.slice(0, cut)).toLowerCase(), rest = cut < 0 ? "" : text.slice(cut + 1);
  if ((kind === "match" || kind === "game") && /^\d{6,12}$/.test(rest)) return `match_${rest}`;
  if ((kind === "goals" || kind === "goal") && /^\d{6,12}$/.test(rest)) return `goals_${rest}`;
  if (kind === "player" && /^\d{4,10}$/.test(rest)) return `player_${rest}`;
  if (kind === "team" && /^[A-Za-z]{2,4}$/.test(rest)) return `team_${rest.toUpperCase()}`;
  if (kind === "news" && /^\d{1,12}$/.test(rest)) return `news_${rest}`;
  if ((kind === "predict" || kind === "predictions") && !rest) return "predict";
  if ((kind === "bracket" || kind === "wjc" || kind === "host" || kind === "hosts" || kind === "admin") && !rest) return kind;
  if (kind === "talk" && /^[0-9a-f]{16}$/.test(rest)) return `talk_${rest}`; // the profile of a commentator (v52)
  if (kind === "tab" && TABS.has(rest.toLowerCase())) return `tab_${rest.toLowerCase()}`;
  if (!rest && TABS.has(kind)) return kind;
  return "";
}

// The address of the app with the link added; every other part of the address stays as it was.
export function withAppLink(appUrl, link) {
  const go = appLink(link);
  if (!go) return String(appUrl || "");
  try {
    const url = new URL(String(appUrl || ""));
    url.searchParams.set("go", go);
    return url.toString();
  } catch {
    return String(appUrl || "");
  }
}

// "/start match_2026020511" → "match_2026020511"; a plain /start, a sign-in code (login_…) or garbage → "".
export function startLink(text) {
  const m = /^\/start(?:@\w+)?\s+(\S+)\s*$/.exec(String(text || ""));
  return m ? appLink(m[1]) : "";
}

export function appUrl(env) {
  return String(env?.TELEGRAM_MINI_APP_URL || "").trim() || DEFAULT_APP_URL;
}

// What the bot says to "/start <link>": the form of a commentator has its own words, everything else the usual ones (null).
export function startMessage(link) {
  return link === "host" ? { text: "🎙 Анкета комментатора Home of Hockey\n\nИмя, фото и пара слов о себе. Это займёт минуту.", button: "🎙 Заполнить анкету" } : null;
}

// One row with one button that opens the app on a screen (web_app buttons work in private chats only — that is where the bot writes).
export function appKeyboard(env, text, link) {
  const go = appLink(link);
  if (!go) return null;
  return { inline_keyboard: [[{ text: String(text), web_app: { url: withAppLink(appUrl(env), go) } }]] };
}

// The button under a notification about a match: a goal opens the goals of the match, everything else the match itself.
export function matchKeyboard(env, gamePk, eventType) {
  const id = Number(gamePk);
  if (!Number.isSafeInteger(id) || id <= 0) return null;
  return eventType === "goal" ? appKeyboard(env, "🚨 Смотреть гол", `goals_${id}`) : appKeyboard(env, "🏒 Открыть матч", `match_${id}`);
}
