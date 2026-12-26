// v53 (the owner, 2026-12-26): how to put the app on the home screen of a phone, told by the bot itself: «📲 Поставить на экран телефона»
// under the greeting, or /install → iPhone or Android → a short silent video with the steps under it.
// The address is the no-VPN door of the app. The sign-in comes after the icon is opened: on an iPhone the app of the icon does not see
// what was signed in in Safari (its storage is its own).
export const INSTALL_ADDRESS = "hoh.winpro.media/app";
export const INSTALL_BUTTON = { text: "📲 Поставить на экран телефона", callback_data: "in:ask" };
export const MANIFEST_PATH = "/manifest.webmanifest";
const VIDEO_BASE = "https://hoh.winpro.media/install/";

// the home screen of Android takes the name, the icon and the look without the address bar from here; an iPhone too
export const MANIFEST = {
  id: "/app", name: "Home of Hockey", short_name: "HOH", lang: "ru", start_url: "/app", scope: "/", display: "standalone",
  background_color: "#07080d", theme_color: "#07080d",
  icons: [192, 512].map((n) => ({ src: `/icons/hoh-${n}.png`, sizes: `${n}x${n}`, type: "image/png", purpose: "any" })),
};
export const INSTALL_LINKS = `<link rel="manifest" href="${MANIFEST_PATH}"><meta name="theme-color" content="#07080d"><meta name="apple-mobile-web-app-title" content="HOH">`;

const PHONES = {
  ios: {
    title: "📲 Home of Hockey на экране iPhone",
    steps: [
      `Откройте Safari и введите адрес: <code>${INSTALL_ADDRESS}</code>`,
      "Нажмите «Поделиться» (квадрат со стрелкой; если его не видно, сначала «···»), затем «На экран „Домой“» и «Добавить»",
      "Откройте приложение с новой иконки",
      "Нажмите «Войти через Telegram», в боте «✅ Войти» и вернитесь в приложение через иконку",
    ],
    note: "Входите именно после открытия с иконки: вход из Safari туда не переносится.",
  },
  android: {
    title: "📲 Home of Hockey на экране Android",
    steps: [
      `Откройте Chrome и введите адрес: <code>${INSTALL_ADDRESS}</code>`,
      "Нажмите «⋮» справа вверху, затем «Добавить на главный экран» (или «Установить приложение») и «Установить»",
      "Откройте приложение с новой иконки",
      "Нажмите «Войти через Telegram», в боте «✅ Войти» и вернитесь в приложение через иконку",
    ],
    note: "",
  },
};

export function installText(phone) {
  const p = PHONES[phone];
  return [`<b>${p.title}</b>`, "", ...p.steps.map((s, i) => `${i + 1}. ${s}`), ...(p.note ? ["", p.note] : []), "", "Если страница не открывается, выключите VPN и попробуйте ещё раз."].join("\n");
}

const choice = { inline_keyboard: [[{ text: "iPhone", callback_data: "in:ios" }, { text: "Android", callback_data: "in:android" }]] };

// One update of the bot (webhook or polling). tg(method, payload) calls the Bot API; { handled } as the other parts of the bot do.
export async function handleInstallUpdate(update, tg) {
  const cq = update?.callback_query;
  const pressed = /^in:(ask|ios|android)$/.exec(String(cq?.data || ""));
  const asked = !cq && update?.message?.chat?.type === "private" && /^\/(?:install(?:@\w+)?|start(?:@\w+)?\s+install)\s*$/.test(String(update.message.text || ""));
  if (!pressed && !asked) return { handled: false };
  const chatId = pressed ? cq.message?.chat?.id : update.message.chat.id;
  if (pressed) await tg("answerCallbackQuery", { callback_query_id: cq.id });
  if (!chatId) return { handled: true };
  const phone = pressed && pressed[1] !== "ask" ? pressed[1] : "";
  if (!phone) {
    await tg("sendMessage", { chat_id: chatId, text: "📲 Home of Hockey откроется с иконки, как обычное приложение. Какой у вас телефон?", reply_markup: choice });
    return { handled: true };
  }
  const text = installText(phone);
  const reply_markup = { inline_keyboard: [[{ text: "Скопировать адрес", copy_text: { text: INSTALL_ADDRESS } }]] };
  const sent = await tg("sendVideo", { chat_id: chatId, video: `${VIDEO_BASE}${phone}.mp4?v=1`, caption: text, parse_mode: "HTML", width: 720, height: 1280, supports_streaming: true, reply_markup });
  // no video (Telegram could not take it): the steps alone say everything
  if (!sent?.ok) await tg("sendMessage", { chat_id: chatId, text, parse_mode: "HTML", disable_web_page_preview: true, reply_markup });
  return { handled: true };
}

export function handleInstallManifest(request, path) {
  if (path !== MANIFEST_PATH) return null;
  if (request.method !== "GET" && request.method !== "HEAD") return new Response("method_not_allowed", { status: 405 });
  return new Response(JSON.stringify(MANIFEST), { headers: { "Content-Type": "application/manifest+json; charset=utf-8", "Cache-Control": "public, max-age=3600", "X-Content-Type-Options": "nosniff" } });
}
