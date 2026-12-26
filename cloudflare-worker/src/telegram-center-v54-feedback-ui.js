// Live Center v54 on the screen: «Обратная связь» is the last line of every screen and opens a page over it (the owner, 2026-12-26).
//   - the tabs and the inner pages are drawn in #view, which every layer redraws: the button stands after it, in .app
//   - the pages over the app (v44, v46, v51, v52) redraw themselves whole: the button is put back after every redraw
//   - not on the greeting (v33, v50), not on a video, not on a small dialog
// What is typed lives in the storage of the phone until the server has said that it is saved.
// The function is served as text (toString): it must not use anything from outside itself.
export function feedbackApp(T) {
  const H = window.HOHV15;
  if (!H || window.HOHV54) return;
  const S = (window.HOHV54 = {});
  const API = "/api/telegram-center-v54/send", DRAFT = "hoh-feedback-v1";
  const root = document.documentElement;
  const esc = (v) => String(v == null ? "" : v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const store = {
    get: () => { try { return JSON.parse(window.localStorage.getItem(DRAFT)) || {}; } catch (e) { return {}; } },
    set: (v) => { try { if (v) window.localStorage.setItem(DRAFT, JSON.stringify(v)); else window.localStorage.removeItem(DRAFT); } catch (e) { /* private mode */ } },
  };
  const empty = () => ({ topic: "", text: "", contact: "", key: "", tried: "" });
  const st = { open: false, screen: "", draft: { ...empty(), ...store.get() }, busy: false, sent: false, note: "", before: null };
  S.state = st;
  const tg = window.Telegram && window.Telegram.WebApp;
  // an app left open for a day keeps a sign-in the server no longer takes: such a person is asked for a contact, as a guest is
  const fresh = () => { const at = Number(new URLSearchParams(tg.initData).get("auth_date")); return !at || Date.now() / 1000 - at < 23 * 3600; };
  const signedIn = () => (tg && tg.initData ? fresh() : Boolean(window.HOHAuth && window.HOHAuth.signedIn()));

  function css() {
    if (document.getElementById("v54css")) return;
    const style = document.createElement("style");
    style.id = "v54css";
    // 94: over the admin page (91) and the first visit (88–92), under the sign-in (9999)
    style.textContent = `
.v54End{display:flex;justify-content:center;padding:18px 0 6px}
html.v42Going #view~.v54End{visibility:hidden}
/* #v54End is nobody: it gives the line the weight of an id, the pages over the app reset every button inside them */
:is(#v54End,.v54End) button[data-v54-open]{display:inline-flex;align-items:center;gap:8px;min-height:44px;width:auto;margin:0;padding:0 18px;border:1px solid rgba(255,106,26,.55);border-radius:99px;background:rgba(255,106,26,.1);color:#f7f7fb;font:inherit;font-size:14px;font-weight:800;line-height:1;cursor:pointer;-webkit-tap-highlight-color:transparent}
/* the tournament is dark in both themes */
html.v15Light :is(#v54End,.v54End):not(#v44Page *) button[data-v54-open]{border-color:rgba(217,74,0,.5);background:rgba(217,74,0,.07);color:#10121c}
.v54End svg{width:18px;height:18px;fill:none;stroke:#ff6a1a;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
html.v15Light .v54End:not(#v44Page *) svg{stroke:#d94a00}
#v54Page{--a:#ff6a1a;--go:#ff5a00;--ink:#f7f7fb;--mut:#a3a8ba;--card:#151823;--line:#2a2e3d;position:fixed;inset:0;z-index:94;overflow-y:auto;overscroll-behavior:contain;background:#0b0d14 linear-gradient(170deg,#1d1533 0,#0f0f1a 340px,#0b0d14 700px) no-repeat;color:var(--ink);font-size:15px;line-height:1.35;-webkit-text-size-adjust:100%}
html.v15Light #v54Page{--a:#c94400;--go:#d94a00;--ink:#10121c;--mut:#5c6276;--card:#fff;--line:#dfe2ec;background:#eef0f5 linear-gradient(160deg,#e9edf4,#f5f6f9 52%,#fbf1ea)}
html.v54Open,html.v54Open body{overflow:hidden!important}
#v54Page *{box-sizing:border-box;min-width:0}
#v54Page button{font:inherit;color:inherit;cursor:pointer;-webkit-tap-highlight-color:transparent}
:is(#v54Page :is(button,textarea,input),.v54End button):focus-visible{outline:2px solid #ff6a1a;outline-offset:2px}
.v54In{max-width:560px;margin:auto;padding:calc(10px + max(env(safe-area-inset-top,0px),var(--tg-safe-area-inset-top,0px)) + var(--tg-content-safe-area-inset-top,0px)) 14px calc(28px + env(safe-area-inset-bottom,0px))}
#v54Page .v54Back{min-height:44px;padding:0 14px 0 0;border:0;background:none;color:var(--mut);font-weight:700}
.v54In h2{margin:0 0 14px;font-size:26px;font-weight:900;line-height:1.1;letter-spacing:-.4px;outline:none}
.v54Tp{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:0 0 12px}
#v54Page .v54Tp button{min-height:50px;padding:6px 8px;border:1px solid var(--line);border-radius:14px;background:var(--card);font-size:14.5px;font-weight:800;line-height:1.2}
#v54Page .v54Tp button[aria-pressed="true"]{border-color:var(--go);background:var(--go);color:#fff}
#v54Page :is(textarea,input){display:block;width:100%;margin:0 0 12px;padding:13px 14px;border:1px solid var(--line);border-radius:14px;background:var(--card);color:var(--ink);font:inherit;font-size:16px;font-weight:600;-webkit-appearance:none;appearance:none}
#v54Page textarea{min-height:150px;resize:vertical}
#v54Page ::placeholder{color:var(--mut);opacity:1}
.v54Nt{margin:0 2px 14px;font-size:13.5px;font-weight:600;color:var(--mut)}
.v54Ok{margin:0 2px 20px;font-size:16px;font-weight:600;color:var(--mut)}
.v54Bad{margin:0 0 12px;padding:12px 14px;border-radius:14px;background:#b3261e;color:#fff;font-weight:700}
#v54Page .v54Go{display:block;width:100%;min-height:54px;border:0;border-radius:16px;background:var(--go);color:#fff;font-size:16px;font-weight:900}
#v54Page .v54Go[disabled]{opacity:.6}
`;
    document.head.appendChild(style);
  }

  // ---- the button at the end of the screen ----------------------------------------------------------------------------------------
  const BUTTON = '<button type="button" data-v54-open><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 11.5a7.5 7.5 0 0 1-7.5 7.5c-1.2 0-2.4-.3-3.4-.8L4 20l1.6-4.6A7.5 7.5 0 1 1 20 11.5z"/></svg>Обратная связь</button>';
  function line() {
    const el = document.createElement("div");
    el.className = "v54End";
    el.innerHTML = BUTTON;
    return el;
  }
  // [the page, the block its content ends with]
  const PAGES = [["v44Page", ".v44Body"], ["v46Page", ".v46Body"], ["v51Page", ".v51In"], ["v52Page", ".v52In"]];
  function place() {
    const view = document.getElementById("view");
    if (view && view.parentNode) {
      const old = view.parentNode.querySelector(":scope>.v54End");
      if (!old) view.after(line());
      else if (view.nextElementSibling !== old) view.after(old);
    }
    for (const [id, inner] of PAGES) {
      const page = document.getElementById(id), box = page && page.querySelector(inner);
      if (!box || box.querySelector(":scope>.v54End")) continue;
      // the question to a commentator has its button stuck to the bottom: the line stands above it
      const stuck = id === "v52Page" ? box.querySelector(":scope>.v52D") : null;
      if (stuck) stuck.before(line()); else box.appendChild(line());
    }
  }

  // ---- which screen it was ---------------------------------------------------------------------------------------------------------
  const word = (el) => (el ? String(el.textContent || "").replace(/\s+/g, " ").trim().slice(0, 50) : "");
  const TABS = { home: "Главное", matches: "Матчи", game: "Трибуна", table: "Таблица", me: "Профиль" };
  const OVER = { v51Page: "Админка", v46Page: "Анкета комментатора", v44Page: "МЧМ", v52Page: "Комментаторы" };
  function screenName() {
    const over = Object.keys(OVER).find((id) => document.getElementById(id));
    if (over) {
      const part = over === "v44Page" ? word(document.querySelector("#v44Page [data-v44-view].on")) : "";
      if (part) return `${OVER[over]}: ${part}`;
      const h = word(document.querySelector(`#${over} h2`));
      return h && h !== OVER[over] ? `${OVER[over]}: ${h}` : OVER[over];
    }
    const view = document.getElementById("view"), has = (s) => (view ? view.querySelector(s) : null);
    if (H.state && H.state.profile) {
      const kind = word(has(".v15Kind"));
      if (has("#v26Root")) {
        const teams = [...view.querySelectorAll("#v26Head .v26Team[aria-label]")].map((x) => x.getAttribute("aria-label")).join(" — "), game = window.HOHV26 && window.HOHV26.state && window.HOHV26.state.gamePk;
        return ["Матч", teams, game && `№${game}`].filter(Boolean).join(" ");
      }
      const h = word(has("h1,h2"));
      if (kind || h) return [kind, h].filter((x, i, a) => x && a.indexOf(x) === i).join(": ");
    }
    return TABS[root.dataset.v42Tab] || "Приложение";
  }
  S.screenName = screenName;

  // ---- the page --------------------------------------------------------------------------------------------------------------------
  function pageHtml() {
    const back = '<button type="button" class="v54Back" data-v54-close>‹ Назад</button>';
    if (st.sent) return `<div class="v54In">${back}<h2 id="v54T" tabindex="-1">Спасибо!</h2><p class="v54Ok" role="status">Сообщение отправлено, мы его прочитаем.</p><button type="button" class="v54Go" data-v54-close>Готово</button></div>`;
    const d = st.draft;
    return `<div class="v54In">${back}<h2 id="v54T" tabindex="-1">Обратная связь</h2>
<div class="v54Tp" role="group" aria-label="Тема">${Object.entries(T.topics).map(([k, name]) => `<button type="button" data-v54-topic="${k}" aria-pressed="${d.topic === k}">${esc(name)}</button>`).join("")}</div>
<textarea id="v54Text" maxlength="${T.max}" aria-label="Сообщение" placeholder="Что случилось или что улучшить?">${esc(d.text)}</textarea>
${signedIn() ? "" : `<input id="v54Contact" type="text" maxlength="${T.contact}" autocomplete="off" aria-label="Контакт, если хотите ответ" placeholder="Ваш контакт, если ждёте ответ" value="${esc(d.contact)}">`}
<p class="v54Nt">Вместе с текстом отправим экран, версию приложения, тип телефона и время.</p>
${st.note ? `<div class="v54Bad" role="alert">${esc(st.note)}</div>` : ""}<button type="button" class="v54Go" data-v54-send${st.busy ? " disabled" : ""}>${st.busy ? "Отправляем…" : "Отправить"}</button></div>`;
  }
  function paint() {
    let page = document.getElementById("v54Page");
    root.classList.toggle("v54Open", st.open);
    if (!st.open) { if (page) page.remove(); return; }
    if (!page) {
      page = document.createElement("div");
      page.id = "v54Page";
      page.setAttribute("role", "dialog");
      page.setAttribute("aria-modal", "true");
      page.setAttribute("aria-labelledby", "v54T");
      page.addEventListener("input", typed);
      document.body.appendChild(page);
    }
    const was = document.activeElement, id = was && page.contains(was) ? was.id : "", y = page.scrollTop;
    page.innerHTML = pageHtml();
    page.scrollTop = y;
    const next = id && document.getElementById(id);
    if (next) next.focus({ preventScroll: true });
  }
  function typed(e) {
    const t = e.target;
    if (t.id === "v54Text") st.draft.text = t.value;
    else if (t.id === "v54Contact") st.draft.contact = t.value;
    store.set(st.draft);
  }
  function title() { const h = document.getElementById("v54T"); if (h) { try { h.focus({ preventScroll: true }); } catch (e) { /* old browsers */ } } }
  S.open = () => {
    if (st.open) return;
    st.screen = screenName();
    st.before = document.activeElement;
    Object.assign(st, { open: true, sent: false, note: "" });
    css();
    paint();
    title();
  };
  S.close = () => {
    if (!st.open) return;
    st.open = false;
    paint();
    try { if (st.before && st.before.isConnected) st.before.focus({ preventScroll: true }); } catch (e) { /* it is gone */ }
  };

  // one key for one text: when the answer was lost on the way, the second try does not make a second message
  function keyFor(what) {
    const d = st.draft;
    if (!d.key || d.tried !== what) {
      const c = window.crypto;
      d.key = c && c.randomUUID ? c.randomUUID() : [...c.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, "0")).join("");
      d.tried = what;
      store.set(d);
    }
    return d.key;
  }
  const NOTES = { too_many: "Слишком много сообщений подряд. Текст сохранён, отправьте его позже.", invalid_text: `Напишите хотя бы ${T.min} знаков.` };
  const where = () => (tg && tg.initData ? "telegram" : (window.navigator.standalone || (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches)) ? "icon" : "browser");
  async function send() {
    const d = st.draft, text = d.text.trim();
    if (st.busy) return;
    st.note = !d.topic ? "Выберите тему." : text.length < T.min ? NOTES.invalid_text : "";
    if (st.note) { paint(); return; }
    const contact = signedIn() ? "" : d.contact.trim();
    const body = { topic: d.topic, text, contact, screen: st.screen, where: where(), version: T.version };
    body.key = keyFor(JSON.stringify([body.topic, text, contact]));
    st.busy = true;
    paint();
    let timer = null;
    try {
      const late = new Promise((_, no) => { timer = setTimeout(() => no(new Error("timeout")), 20000); });
      await Promise.race([H.api(API, { method: "POST", body: JSON.stringify(body) }), late]);
      // what was typed after the tap stays for the next message
      const changed = d.topic !== body.topic || d.text.trim() !== text;
      st.draft = changed ? { ...d, key: "", tried: "" } : { ...empty(), contact: d.contact };
      store.set(changed ? st.draft : null);
      st.sent = true;
      if (window.HOHV38 && window.HOHV38.buzz) window.HOHV38.buzz("medium");
    } catch (e) {
      const m = String((e && e.message) || e), k = Object.keys(NOTES).find((x) => m.includes(x));
      st.note = k ? NOTES[k] : "Не отправилось. Текст сохранён, попробуйте ещё раз.";
    } finally {
      clearTimeout(timer);
      st.busy = false;
      paint();
      if (st.open && st.sent) title();
    }
  }

  // on window: several older layers stop the event on document before it could reach a listener there
  window.addEventListener("click", (e) => {
    const t = e.target && e.target.closest ? e.target : null;
    if (!t) return;
    if (t.closest("[data-v54-open]")) { e.preventDefault(); e.stopPropagation(); S.open(); return; }
    const el = st.open ? t.closest("#v54Page button") : null;
    if (!el) return;
    e.preventDefault();
    e.stopPropagation();
    if (el.disabled) return;
    const d = el.dataset;
    if (d.v54Close !== undefined) S.close();
    else if (d.v54Topic) { if (!st.busy) { st.draft.topic = d.v54Topic; st.note = ""; store.set(st.draft); paint(); const on = document.querySelector(`#v54Page [data-v54-topic="${d.v54Topic}"]`); if (on) on.focus({ preventScroll: true }); } }
    else if (d.v54Send !== undefined) send();
  }, true);
  window.addEventListener("keydown", (e) => {
    if (!st.open) return;
    if (e.key === "Escape") { S.close(); return; }
    if (e.key !== "Tab") return;
    // the page under it stays out of reach
    const all = [...document.querySelectorAll("#v54Page :is(button,textarea,input):not([disabled])")], i = all.indexOf(document.activeElement);
    if (all.length && (e.shiftKey ? i <= 0 : i === all.length - 1)) { e.preventDefault(); all[e.shiftKey ? all.length - 1 : 0].focus(); }
  }, true);

  css();
  place();
  // before the next frame, not after a pause: the line never blinks when a page redraws itself
  if (typeof MutationObserver === "function" && document.body) new MutationObserver(place).observe(document.body, { childList: true, subtree: true });
}
