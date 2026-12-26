// Live Center v52: a personal question to one commentator (the owner, 2026-12-26). The rules, the texts of the bot and its buttons.
//   the fan asks in the app → the bot writes to the commentator → he answers with «Ответить» on that message → the bot gives the answer to
//   the fan. Neither sees the Telegram of the other. Then the bot asks both, each apart, whether the pair may be shown in the app; only
//   when both agree do the admins see it and publish it. Each of the two takes the consent back with one tap: the pair is gone at once.
// Nobody else reads the texts. The exception is a complaint: the admins get the question that is complained about.
// The buttons of the bot: ht:<act>:<number of the talk>. Every act checks that the talk belongs to the one who pressed.
import { isAdmin } from "./telegram-center-admin-bot.js";
import { appKeyboard } from "./telegram-center-app-links.js";

export const QUESTION_MIN = 5;
export const QUESTION_MAX = 300;
export const ANSWER_MAX = 1000;
export const PER_DAY = 3;
const WAIT_DAYS = 14;  // an unanswered question holds the place this long, then the fan may ask the same commentator again
const ASKED = "Вопрос от болельщика\n";
const MAX_OFFERS = 3;  // a pair whose consent goes back and forth does not come to the admins for ever
const AGREED = "status='answered' AND host_consent='yes' AND author_consent IN ('name','anon')";
// a commentator who is shown: in the registry and with an accepted form (the consent to be shown is in the form)
export const VISIBLE = "EXISTS(SELECT 1 FROM app_hosts h WHERE h.telegram_user_id=s.telegram_user_id AND h.active=1) AND EXISTS(SELECT 1 FROM host_profiles p WHERE p.telegram_user_id=s.telegram_user_id AND p.status='approved')";
// the only condition under which a pair is given to other people (t = host_talks)
export const PUBLIC_TALK = "t.decision='published' AND t.status='answered' AND t.host_consent='yes' AND t.author_consent IN ('name','anon')";

const changes = (r) => Number(r?.meta?.changes ?? 0);
const squeeze = (v) => String(v ?? "").replace(/\s+/g, " ").trim();
export function cleanQuestion(v) {
  const s = squeeze(v);
  return s.length >= QUESTION_MIN && s.length <= QUESTION_MAX ? s : null;
}
// only a first name of letters: no nick, no link, no surname
export function publicName(first) {
  const w = squeeze(first).split(" ")[0];
  return /^\p{L}[\p{L}'’-]{0,19}$/u.test(w) ? w : "Болельщик";
}
const sqlTime = (ms) => new Date(ms).toISOString().slice(0, 19).replace("T", " ");
const moscowMidnight = (ms) => sqlTime(Math.floor((ms + 3 * 3600000) / 86400000) * 86400000 - 3 * 3600000);

async function tg(env, method, payload) {
  const token = String(env?.TELEGRAM_CENTER_BOT_TOKEN || "").trim();
  if (!token) return { ok: false };
  try {
    const r = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
      method: "POST", headers: { "Content-Type": "application/json" }, signal: AbortSignal.timeout(8000), body: JSON.stringify(payload),
    });
    const d = await r.json().catch(() => ({}));
    return { ok: r.ok && d.ok === true, id: Number(d?.result?.message_id) || null, blocked: r.status === 403 || /chat not found|deactivated/i.test(String(d?.description || "")) };
  } catch { return { ok: false }; }
}
const button = (text, act, id) => ({ text, callback_data: `ht:${act}:${id}` });
const say = (env, chat_id, text, rows) => tg(env, "sendMessage", { chat_id, text, disable_web_page_preview: true, ...(rows ? { reply_markup: { inline_keyboard: rows } } : {}) });
const adminsOf = async (db) => ((await db.prepare("SELECT telegram_user_id id FROM app_admins;").all()).results || []).map((a) => Number(a.id));
const talkOf = (db, id) => db.prepare(`SELECT t.*,(SELECT h.display_name FROM app_hosts h WHERE h.telegram_user_id=t.host_id) host_name,
  (SELECT s.public_id FROM host_settings s WHERE s.telegram_user_id=t.host_id) host_pid FROM host_talks t WHERE t.talk_id=? LIMIT 1;`).bind(id).first();

// ---- the question ----------------------------------------------------------------------------------------------------------------
// host: a row of host_settings. → {ok, bot} | {ok:false, error}
export async function ask(env, host, author, text, now) {
  const db = env.DB, hostId = Number(host.telegram_user_id), me = author.id;
  if (hostId === me) return { ok: false, error: "yourself" };
  const block = await db.prepare("SELECT host_id FROM host_talk_blocks WHERE author_id=? AND host_id IN (0,?) LIMIT 1;").bind(me, hostId).first();
  // a blocked fan is told the same as everybody when the questions are closed
  if (!Number(host.accepts) || !Number(host.reachable) || block) return { ok: false, error: "closed" };
  // the limits are inside the insert: two quick taps cannot get past them
  const put = await db.prepare(`INSERT INTO host_talks(host_id,author_id,question,created_at)
    SELECT ?1,?2,?3,?4 WHERE (SELECT COUNT(*) FROM host_talks WHERE author_id=?2 AND created_at>=?5)<${PER_DAY}
      AND NOT EXISTS(SELECT 1 FROM host_talks WHERE author_id=?2 AND host_id=?1 AND status='sent' AND created_at>=?6)
      AND NOT EXISTS(SELECT 1 FROM host_talk_blocks WHERE author_id=?2 AND host_id IN (0,?1))
    RETURNING talk_id id;`).bind(hostId, me, text, sqlTime(now), moscowMidnight(now), sqlTime(now - WAIT_DAYS * 86400000)).first();
  if (!put) {
    const n = await db.prepare("SELECT COUNT(*) n FROM host_talks WHERE author_id=? AND created_at>=?;").bind(me, moscowMidnight(now)).first();
    return { ok: false, error: Number(n?.n) >= PER_DAY ? "too_many" : "waiting" };
  }
  const id = Number(put.id);
  const sent = await say(env, hostId, `${ASKED}\n${text}\n\nЧтобы ответить, нажмите «Ответить» на этом сообщении и напишите текст. Ваш Telegram болельщик не увидит.`, [
    [button("Пропустить", "skip", id), button("Пожаловаться", "bad", id)], [button("Не принимать вопросы", "stop", id)],
  ]);
  if (!sent.ok) {
    await db.prepare("DELETE FROM host_talks WHERE talk_id=?;").bind(id).run();
    if (sent.blocked) await db.prepare("UPDATE host_settings SET reachable=0 WHERE telegram_user_id=?;").bind(hostId).run();
    return { ok: false, error: sent.blocked ? "closed" : "not_sent" };
  }
  await db.prepare("UPDATE host_talks SET host_message_id=? WHERE talk_id=?;").bind(sent.id, id).run();
  const t = await talkOf(db, id);
  const told = await say(env, me, `Вопрос отправлен. ${t.host_name} получит его от бота, ответ придёт сюда.`);
  return { ok: true, bot: told.ok };
}

// ---- the consents ----------------------------------------------------------------------------------------------------------------
// who: 'host' (yes | no) or 'author' (name | anon | no). → the talk after the change, or null when it is not his or has no answer
export async function setConsent(env, who, id, userId, value) {
  const db = env.DB;
  let r;
  if (who === "host") {
    r = await db.prepare(`UPDATE host_talks SET host_consent=?1,offered=CASE WHEN ?1='no' THEN 0 ELSE offered END,
      published_at=CASE WHEN ?1='no' AND decision='published' THEN NULL ELSE published_at END,
      decision=CASE WHEN ?1='no' AND decision='published' THEN 'none' ELSE decision END WHERE talk_id=?2 AND host_id=?3 AND status='answered';`).bind(value, id, userId).run();
  } else {
    const u = value === "name" ? await db.prepare("SELECT first_name FROM telegram_users WHERE telegram_user_id=? LIMIT 1;").bind(userId).first() : null;
    r = await db.prepare(`UPDATE host_talks SET author_consent=?1,author_name=?4,offered=CASE WHEN ?1='no' THEN 0 ELSE offered END,
      published_at=CASE WHEN ?1='no' AND decision='published' THEN NULL ELSE published_at END,
      decision=CASE WHEN ?1='no' AND decision='published' THEN 'none' ELSE decision END WHERE talk_id=?2 AND author_id=?3 AND status='answered';`)
      .bind(value, id, userId, value === "name" ? publicName(u?.first_name) : null).run();
  }
  if (!changes(r)) return null;
  if (value === "no") await retract(env, id); else await offer(env, id);
  return talkOf(db, id);
}
// the texts go from the chats of the admins too
async function retract(env, id) {
  const t = await env.DB.prepare("SELECT admin_messages list FROM host_talks WHERE talk_id=? LIMIT 1;").bind(id).first();
  if (!t?.list) return;
  for (const [chat_id, message_id] of JSON.parse(t.list)) await tg(env, "editMessageText", { chat_id, message_id, text: "Согласие на публикацию отозвано." });
  await env.DB.prepare("UPDATE host_talks SET admin_messages=NULL WHERE talk_id=? AND admin_messages=?;").bind(id, t.list).run();
}

async function offer(env, id) {
  const db = env.DB;
  const r = await db.prepare(`UPDATE host_talks SET offered=1,offers=offers+1 WHERE talk_id=? AND offered=0 AND offers<${MAX_OFFERS} AND decision='none' AND ${AGREED};`).bind(id).run();
  if (!changes(r)) return;
  const t = await talkOf(db, id), agreed = (x) => x.host_consent === "yes" && ["name", "anon"].includes(x.author_consent);
  if (!agreed(t)) return;
  const text = `Оба согласны на публикацию\n\n${t.author_consent === "name" ? t.author_name : "Болельщик (без имени)"}: ${t.question}\n\n${t.host_name}: ${t.answer}`;
  const list = [];
  for (const admin of await adminsOf(db)) {
    const m = await say(env, admin, text, [[button("Опубликовать", "pub", id), button("Не публиковать", "nop", id)]]);
    if (m.ok) list.push([admin, m.id]);
  }
  // nobody got it: the next consent asks again
  if (!list.length) { await db.prepare("UPDATE host_talks SET offered=0,offers=offers-1 WHERE talk_id=? AND offered=1;").bind(id).run(); return; }
  await db.prepare("UPDATE host_talks SET admin_messages=? WHERE talk_id=?;").bind(JSON.stringify([...JSON.parse(t.admin_messages || "[]"), ...list]), id).run();
  if (!agreed(await talkOf(db, id))) await retract(env, id); // taken back while it was being sent
}

// ---- the bot: the answers -------------------------------------------------------------------------------------------------------
const isAsked = (message) => String(message?.reply_to_message?.text || "").startsWith(ASKED);
async function onMessage(env, message) {
  const db = env.DB, me = Number(message?.from?.id), text = String(message?.text || "").trim();
  if (message?.chat?.type !== "private" || !Number.isSafeInteger(me) || me <= 0) return false;
  const host = await db.prepare("SELECT reachable FROM host_settings WHERE telegram_user_id=? LIMIT 1;").bind(me).first();
  if (!host) return false;
  if (!Number(host.reachable)) await db.prepare("UPDATE host_settings SET reachable=1 WHERE telegram_user_id=?;").bind(me).run();
  if (text.startsWith("/")) return false;
  const to = Number(message?.reply_to_message?.message_id) || 0;
  const t = to ? await db.prepare("SELECT talk_id id,status,author_id FROM host_talks WHERE host_id=? AND host_message_id=? ORDER BY talk_id DESC LIMIT 1;").bind(me, to).first() : null;
  if (!t && isAsked(message)) { await say(env, me, "Этот вопрос уже не действует, ответ не отправлен."); return true; }
  if (!t) {
    // a text without «Ответить»: he may be an admin in the middle of another edit, else he is told how to answer
    const busy = await db.prepare("SELECT 1 ok FROM admin_bot_state WHERE telegram_user_id=? AND updated_at>=datetime('now','-30 minutes') LIMIT 1;").bind(me).first().catch(() => null);
    const open = busy ? null : await db.prepare("SELECT 1 ok FROM host_talks WHERE host_id=? AND status='sent' LIMIT 1;").bind(me).first();
    if (!open) return false;
    await say(env, me, "Чтобы ответить болельщику, нажмите «Ответить» на сообщении с его вопросом. Так мы поймём, на какой вопрос вы отвечаете.");
    return true;
  }
  if (t.status === "answered") { await say(env, me, "На этот вопрос вы уже ответили."); return true; }
  if (t.status === "reported") { await say(env, me, "Вы пожаловались на этот вопрос, ответ не отправлен."); return true; }
  if (!text) { await say(env, me, "Пока можно ответить только текстом. Напишите ответ словами, снова через «Ответить»."); return true; }
  if (text.length > ANSWER_MAX) { await say(env, me, `Получилось длиннее ${ANSWER_MAX} знаков. Сократите ответ и отправьте ещё раз через «Ответить».`); return true; }
  const full = await talkOf(db, t.id);
  const r = await db.prepare("UPDATE host_talks SET status='answered',answer=?,answered_at=CURRENT_TIMESTAMP WHERE talk_id=? AND status IN ('sent','skipped');").bind(text, t.id).run();
  if (!changes(r)) return true;
  const got = await say(env, full.author_id, `${full.host_name}: ответ на ваш вопрос\n\n«${full.question}»\n\n${text}`);
  await say(env, me, `${got.ok ? "Ответ отправлен." : "Ответ сохранён, болельщик увидит его в приложении."}\n\nМожно показать вопрос и ваш ответ в приложении? Опубликуем, только если согласится и болельщик.`, [[button("Можно", "hy", t.id), button("Нет, лично", "hn", t.id)]]);
  await say(env, full.author_id, "Можно показать ваш вопрос и ответ в приложении?", [[button("С моим именем", "an", t.id), button("Без имени", "aa", t.id)], [button("Нет, это личное", "ax", t.id)]]);
  return true;
}

// ---- the bot: the buttons ------------------------------------------------------------------------------------------------------
const TAKE_BACK = "Отозвать согласие";
async function hostAct(env, act, id, me) {
  const db = env.DB;
  if (act === "stop" || act === "on") {
    const r = await db.prepare("UPDATE host_settings SET accepts=?,updated_at=CURRENT_TIMESTAMP WHERE telegram_user_id=?;").bind(act === "on" ? 1 : 0, me).run();
    if (!changes(r)) return null;
    if (act === "on") return { note: "Включено", text: "Болельщики снова могут задавать вам вопросы." };
    return { note: "Выключено", keep: true, text: "Новые вопросы приходить не будут. На те, что уже пришли, можно ответить.", rows: [[button("Снова принимать вопросы", "on", 0)]] };
  }
  if (act === "skip") {
    const r = await db.prepare("UPDATE host_talks SET status='skipped' WHERE talk_id=? AND host_id=? AND status='sent';").bind(id, me).run();
    return changes(r) ? { note: "Пропущен" } : null;
  }
  if (act === "bad") {
    const t = await talkOf(db, id);
    if (!t || Number(t.host_id) !== me) return null;
    if (!["sent", "skipped"].includes(t.status)) return null;
    // the block first: a new question cannot slip in between
    await db.prepare("INSERT INTO host_talk_blocks(host_id,author_id) VALUES(?,?) ON CONFLICT DO NOTHING;").bind(me, t.author_id).run();
    const r = await db.prepare("UPDATE host_talks SET status='reported' WHERE talk_id=? AND host_id=? AND status IN ('sent','skipped');").bind(id, me).run();
    if (!changes(r)) return null;
    for (const admin of await adminsOf(db)) await say(env, admin, `Жалоба на вопрос\n\nКомментатор: ${t.host_name}\nВопрос: «${t.question}»\n\nЭтому комментатору автор больше писать не может. Закрыть ему вопросы ко всем?`, [[button("Закрыть всем", "ball", id), button("Оставить", "keep", id)]]);
    return { note: "Жалоба отправлена", text: "Жалоба отправлена админу. Этот болельщик больше не сможет вам писать." };
  }
  const t = await setConsent(env, "host", id, me, act === "hy" ? "yes" : "no");
  if (!t) return null;
  return act === "hy" ? { note: "Записали", text: "Записали: можно. Передумаете, нажмите кнопку.", rows: [[button(TAKE_BACK, "hn", id)]] }
    : { note: "Записали", text: "Записали: публиковать нельзя. В приложении этого ответа нет.", rows: [[button("Всё-таки можно", "hy", id)]] };
}
async function authorAct(env, act, id, me) {
  const t = await setConsent(env, "author", id, me, { an: "name", aa: "anon", ax: "no" }[act]);
  if (!t) return null;
  if (act === "ax") return { note: "Записали", text: "Записали: публиковать нельзя. В приложении этого вопроса нет.", rows: [[button("Можно с именем", "an", id), button("Можно без имени", "aa", id)]] };
  return { note: "Записали", text: `Записали: можно, ${act === "an" ? `с именем «${t.author_name}»` : "без имени"}. Если вопрос выберут, напишем.`, rows: [[button(TAKE_BACK, "ax", id)]] };
}
async function adminAct(env, act, id, me) {
  const db = env.DB, t = await talkOf(db, id);
  if (!t) return null;
  if (act === "pub") {
    const r = await db.prepare(`UPDATE host_talks SET decision='published',decided_by=?,published_at=CURRENT_TIMESTAMP WHERE talk_id=? AND decision IN ('none','hidden') AND ${AGREED};`).bind(me, id).run();
    if (!changes(r)) return { note: ["published", "declined"].includes(t.decision) ? "Уже решено" : "Согласие отозвано, публиковать нельзя" };
    if (t.decision === "none") await say(env, t.author_id, "Ваш вопрос опубликован на Трибуне.", [...(appKeyboard(env, "Открыть", `talk_${t.host_pid}`)?.inline_keyboard || []), [button("Снять с публикации", "ax", id)]]);
    return { note: "Опубликовано", text: `Опубликовано на Трибуне и в профиле: ${t.host_name}.`, rows: [[button("Скрыть", "hide", id)]] };
  }
  if (act === "nop") {
    const r = await db.prepare("UPDATE host_talks SET decision='declined',decided_by=? WHERE talk_id=? AND decision='none';").bind(me, id).run();
    return { note: changes(r) ? "Не публикуем" : "Уже решено" };
  }
  if (act === "hide") {
    const r = await db.prepare("UPDATE host_talks SET decision='hidden',decided_by=? WHERE talk_id=? AND decision='published';").bind(me, id).run();
    return changes(r) ? { note: "Скрыто", text: "Скрыто: в приложении этого ответа больше нет.", rows: [[button("Вернуть", "pub", id)]] } : { note: "Его уже нет в приложении" };
  }
  if (act === "keep") return { note: "Оставили" };
  if (t.status !== "reported") return null;
  if (act === "ball") {
    await db.prepare("INSERT INTO host_talk_blocks(host_id,author_id) VALUES(0,?) ON CONFLICT DO NOTHING;").bind(t.author_id).run();
    return { note: "Закрыто", text: "Этот болельщик больше не может задавать вопросы комментаторам.", rows: [[button("Вернуть ему вопросы", "unb", id)]] };
  }
  await db.prepare("DELETE FROM host_talk_blocks WHERE host_id=0 AND author_id=?;").bind(t.author_id).run();
  return { note: "Готово", text: "Болельщик снова может задавать вопросы всем, кроме комментатора, который пожаловался." };
}

async function onButton(env, callback) {
  const m = /^ht:([a-z]{2,4}):(\d{1,12})$/.exec(String(callback?.data || ""));
  if (!m) return false;
  const [, act] = m, id = Number(m[2]), me = Number(callback?.from?.id);
  const answer = (text) => tg(env, "answerCallbackQuery", { callback_query_id: callback.id, text });
  let out = null;
  if (["skip", "bad", "stop", "on", "hy", "hn"].includes(act)) out = await hostAct(env, act, id, me);
  else if (["an", "aa", "ax"].includes(act)) out = await authorAct(env, act, id, me);
  else if (["pub", "nop", "hide", "keep", "ball", "unb"].includes(act)) {
    if (!(await isAdmin(env.DB, me))) { await answer("Только для админов"); return true; }
    out = await adminAct(env, act, id, me);
  }
  await answer(out?.note || "Эта кнопка уже не действует");
  // the pressed buttons go away, so an old message cannot be pressed twice
  const old = callback?.message;
  const done = out?.text ? (await say(env, me, out.text, out.rows)).ok : true; // no new message: the old buttons are the only way back
  if (out && done && !out.keep && old?.message_id && old?.chat?.id) await tg(env, "editMessageReplyMarkup", { chat_id: old.chat.id, message_id: old.message_id, reply_markup: { inline_keyboard: [] } });
  return true;
}

// Called before the admin commands and the usual ones, in the webhook and in the polling (telegram-product-bot.js). Never throws.
export async function handleHostTalkUpdate(env, update) {
  const callback = update?.callback_query, message = update?.message;
  if (!env?.DB || (!callback && !message)) return { handled: false };
  try {
    return { handled: callback ? await onButton(env, callback) : await onMessage(env, message) };
  } catch (error) {
    console.error("v52 talk update failed", String(error?.message || error));
    const mine = callback ? /^ht:/.test(String(callback.data || "")) : isAsked(message);
    if (!mine) return { handled: false };
    const chat = Number((callback || message)?.from?.id);
    if (callback) await tg(env, "answerCallbackQuery", { callback_query_id: callback.id, text: "Не получилось, нажмите ещё раз" });
    else if (chat) await say(env, chat, "Не получилось сохранить. Отправьте, пожалуйста, ещё раз.");
    return { handled: true };
  }
}
