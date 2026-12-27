// Live Center v50 on the screen: a few short slides about what the app can do.
//   - everybody sees them once, a guest too; again by «Что умеет приложение» in «Профиль»
//   - one way together with the questions of v33 (the favourite team): a new fan gets them from the last slide by a tap, never as a
//     second window by itself
//   - who came by a link (?go=…, startapp) came for that screen: the slides wait for the next plain visit
// The function is served as text (fn.toString()), so it must not use anything from outside itself.
export function welcomeApp(T) {
  const H = window.HOHV15;
  if (!H || window.HOHV50) return;
  const S = (window.HOHV50 = {});
  const KEY = "hoh-welcome-v1"; // shown on this device
  const KEY_SENT = "hoh-welcome-sent-v1"; // the server knows it
  const ME = "/api/telegram-center-v33/me";
  const skew = Number(T.now) - Date.now();
  const st = { at: 0, el: null, slides: [], end: "start", again: false, question: null, before: null };
  S.state = st;
  const esc = (v) => String(v == null ? "" : v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const store = {
    get: (k) => { try { return window.localStorage.getItem(k); } catch (e) { return null; } },
    set: (k, v) => { try { window.localStorage.setItem(k, v); } catch (e) { /* private mode */ } },
  };
  const tg = window.Telegram && window.Telegram.WebApp;
  const signedIn = () => Boolean((tg && tg.initData) || (window.HOHAuth && window.HOHAuth.signedIn()));
  const phase = () => { const t = Date.now() + skew; return t < T.lock ? "bracket" : t < T.over ? "games" : "over"; };

  function css() {
    if (document.getElementById("v50css")) return;
    const style = document.createElement("style");
    style.id = "v50css";
    style.textContent = `
.v50{--a:#ff6a1a;--ink:#f7f7fb;--mut:#a3a8ba;--card:#151823;--line:#2a2e3d;--chip:rgba(255,255,255,.07);position:fixed;top:0;right:0;bottom:0;left:0;z-index:88;display:grid;justify-items:center;background:#0b0d14 linear-gradient(170deg,#1d1533 0,#0f0f1a 45%,#0b0d14 100%);color:var(--ink);font-family:inherit;-webkit-text-size-adjust:100%}
html.v15Light .v50{--a:#d94a00;--ink:#10121c;--mut:#5c6276;--card:#fff;--line:#dfe2ec;--chip:rgba(16,18,28,.05);background:#eef0f5 linear-gradient(160deg,#e9edf4,#f5f6f9 52%,#fbf1ea)}
.v50 *{box-sizing:border-box;min-width:0}
.v50In{display:grid;grid-template-rows:auto minmax(0,1fr) auto;width:min(480px,100%);height:100%;padding:calc(14px + max(env(safe-area-inset-top,0px),var(--tg-safe-area-inset-top,0px)) + var(--tg-content-safe-area-inset-top,0px)) 20px calc(18px + env(safe-area-inset-bottom,0px))}
.v50Top{display:flex;align-items:center;justify-content:space-between;gap:12px;min-height:44px}
.v50Dots{display:flex;gap:6px}
.v50Dots i{width:7px;height:7px;border-radius:99px;background:var(--mut);opacity:.4;transition:width .2s}
.v50Dots i.on{width:22px;background:var(--a);opacity:1}
.v50 button{font:inherit;color:inherit;cursor:pointer;-webkit-tap-highlight-color:transparent}
.v50 button:focus-visible{outline:3px solid var(--a);outline-offset:2px}
.v50Skip{min-height:44px;padding:0 0 0 14px;border:0;background:none;color:var(--mut)!important;font-size:15px!important;font-weight:700!important}
.v50Body{overflow:auto;display:grid;align-content:safe center;gap:22px;padding:12px 0;animation:v50In .22s ease-out}
@keyframes v50In{from{opacity:0;transform:translateX(16px)}}
@media (prefers-reduced-motion:reduce){.v50Body{animation:none}.v50Dots i{transition:none}}
.v50 h2{margin:0;font-size:28px;font-weight:900;line-height:1.12;overflow-wrap:break-word;outline:none}
.v50 p{margin:-12px 0 0;color:var(--mut);font-size:16px;font-weight:600;line-height:1.4}
.v50Pic{padding:16px;border:1px solid var(--line);border-radius:20px;background:var(--card)}
.v50Pic.wjc{border-color:color-mix(in srgb,${T.look.bright} 40%,transparent);background:linear-gradient(120deg,${T.look.fade[0]} 0%,${T.look.fade[1]} 58%,${T.look.fade[2]} 100%);color:#fff}
.v50Vs{display:grid;grid-template-columns:minmax(0,1fr) auto minmax(0,1fr);align-items:center;gap:10px;font-size:13px;font-weight:800;text-align:center}
.v50Side{display:grid;justify-items:center;align-content:center;gap:8px;min-height:92px;padding:10px 6px;border:1px solid var(--line);border-radius:14px;background:var(--chip);font-size:15px;font-weight:800}
.v50Pic.wjc .v50Side{border-color:rgba(255,255,255,.24);background:rgba(255,255,255,.09)}
.v50 .v50Side.on{border-color:transparent;background:${T.look.button};color:#fff}
.v50Side img{width:52px;height:52px;object-fit:contain}
.v50Flag{display:block;width:42px;height:28px;border-radius:5px}
.v50Pts{display:flex;justify-content:center;gap:8px;margin-top:12px}
.v50Pts span{padding:7px 12px;border-radius:99px;background:var(--chip);font-size:13px;font-weight:800;white-space:nowrap}
.v50Pic.wjc .v50Pts span{background:rgba(255,255,255,.12)}
.v50Pts b{color:var(--a)}.v50Pic.wjc .v50Pts b{color:${T.look.bright}}
.v50Net{display:grid;grid-template-columns:minmax(0,1fr) 18px minmax(0,1fr);align-items:center}
.v50Net>div{display:grid;gap:8px}
.v50T{display:flex;align-items:center;gap:8px;min-height:42px;padding:6px 9px;border-radius:12px;background:rgba(255,255,255,.1);font-size:14px;font-weight:800;overflow:hidden}
.v50T .v50Flag{flex:none;width:27px;height:18px;border-radius:3px}
.v50T.off{opacity:.55}
.v50T.cup{justify-content:center;background:${T.look.button}}
.v50Net>i{height:58%;border:2px solid ${T.look.bright};border-left:0;border-radius:0 8px 8px 0;opacity:.7}
.v50Goal{position:relative;display:grid;place-items:center;min-height:150px;aspect-ratio:16/9;max-height:30vh;width:100%;border-radius:14px;overflow:hidden;background:radial-gradient(90% 120% at 70% 20%,#3a2b63,#12131c 70%)}
.v50Goal>img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.v50Goal>svg{position:relative;width:58px;height:58px;padding:17px 14px 17px 18px;border-radius:50%;background:rgba(8,9,14,.62);fill:#fff}
.v50Fire{display:flex;align-items:center;justify-content:center;gap:8px;width:max-content;margin:12px auto 0;padding:10px 18px;border-radius:99px;background:linear-gradient(135deg,#ff8a3d,#ff4d00);color:#fff;font-size:15px;font-weight:900}
.v50Q{font-size:18px;font-weight:900;line-height:1.25}
.v50Q small{display:block;margin-bottom:6px;color:var(--a);font-size:13px;font-weight:800}
.v50Opt{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:12px}
.v50Opt span{display:grid;place-items:center;min-height:46px;padding:6px 8px;border:1px solid var(--line);border-radius:14px;background:var(--chip);font-size:15px;font-weight:800;text-align:center;overflow-wrap:anywhere}
.v50Say{display:flex;align-items:center;justify-content:space-between;gap:8px;min-height:46px;margin-top:8px;padding:0 6px 0 14px;border:1px solid var(--line);border-radius:14px;color:var(--mut);font-size:15px;font-weight:600}
.v50Say b{display:grid;place-items:center;width:36px;height:36px;border-radius:10px;background:#ff5a00;color:#fff}
.v50Bell{display:grid;gap:8px}
.v50Bell div{display:grid;grid-template-columns:44px minmax(0,1fr) auto;align-items:center;gap:12px;min-height:58px;padding:8px 12px;border-radius:14px;background:var(--chip);font-size:15px;font-weight:800;line-height:1.25}
.v50Bell img{width:44px;height:44px;border-radius:50%;object-fit:cover;background:var(--chip)}
.v50Bell em{display:grid;place-items:center;width:34px;height:34px;border-radius:50%;background:#ff5a00;color:#fff;font-size:20px;font-style:normal;font-weight:800}
.v50Btns{display:grid;gap:4px}
.v50Go{min-height:54px;padding:0 16px;border:0;border-radius:16px;background:${T.look.button};color:#fff!important;font-size:17px!important;font-weight:900!important}
.v50Later{min-height:44px;border:0;background:none;color:var(--mut)!important;font-size:15px!important;font-weight:700!important}
@media (max-height:640px){.v50 h2{font-size:24px}.v50 p{font-size:15px}.v50Body{gap:18px}}
`;
    document.head.appendChild(style);
  }

  // ---- the pictures: small pieces of the app itself -------------------------------------------------------------------------------
  const FLAG = {
    SWE: '<path fill="#006aa7" d="M0 0h36v24H0z"/><path fill="#fecc00" d="M10 0h5v24h-5zM0 9.5h36v5H0z"/>',
    FIN: '<path fill="#fff" d="M0 0h36v24H0z"/><path fill="#003580" d="M10 0h6v24h-6zM0 9h36v6H0z"/>',
    LAT: '<path fill="#9e3039" d="M0 0h36v24H0z"/><path fill="#fff" d="M0 9.6h36v4.8H0z"/>',
    SUI: '<path fill="#d52b1e" d="M0 0h36v24H0z"/><path fill="#fff" d="M15.8 5h4.4v14h-4.4zM11 9.8h14v4.4H11z"/>',
  };
  const flag = (k) => `<svg class="v50Flag" viewBox="0 0 36 24" preserveAspectRatio="none" aria-hidden="true">${FLAG[k]}</svg>`;
  const logo = (tri) => `<img src="https://assets.nhle.com/logos/nhl/svg/${tri}_${document.documentElement.classList.contains("v15Light") ? "light" : "dark"}.svg" alt="">`;
  const side = (pic, name, on) => `<span class="v50Side${on ? " on" : ""}">${pic}${name}</span>`;
  const POINTS = '<div class="v50Pts"><span>Победитель <b>+11</b></span><span>Точный счёт <b>+25</b></span></div>';
  const row = (k, name, off) => `<span class="v50T${off ? " off" : ""}">${flag(k)}${name}</span>`;
  const pics = {
    bracket: () => `<div class="v50Pic wjc" aria-hidden="true"><div class="v50Net"><div>${row("SWE", "Швеция")}${row("LAT", "Латвия", true)}${row("FIN", "Финляндия")}${row("SUI", "Швейцария", true)}</div><i></i><div>${row("SWE", "Швеция")}<span class="v50T cup">🏆 Чемпион</span>${row("FIN", "Финляндия")}</div></div></div>`,
    games: () => `<div class="v50Pic wjc" aria-hidden="true"><div class="v50Vs">${side(flag("SWE"), "Швеция", true)}<span>Кто<br>победит?</span>${side(flag("FIN"), "Финляндия")}</div>${POINTS}</div>`,
    nhl: () => `<div class="v50Pic" aria-hidden="true"><div class="v50Vs">${side(logo("WPG"), "Виннипег")}<span>Кто<br>победит?</span>${side(logo("MIN"), "Миннесота", true)}</div>${POINTS}</div>`,
    goals: () => {
      // the picture of a real goal, when the home screen under the slides has one already
      const img = document.querySelector("#view .v27Home .v27Goal img.cover[src],#view .v27Home .v43Thumb img[src]");
      return `<div class="v50Pic" aria-hidden="true"><div class="v50Goal">${img ? `<img src="${esc(img.getAttribute("src"))}" alt="">` : ""}<svg viewBox="0 0 24 24"><path d="M3 1v22l19-11z"/></svg></div><div class="v50Fire">🔥 Топовый гол</div></div>`;
    },
    week: () => {
      const q = st.question || { text: "Забьёт ли Овечкин 10 голов до конца сезона?", options: ["Да", "Нет"] };
      return `<div class="v50Pic" aria-hidden="true"><div class="v50Q"><small>Вопрос недели</small>${esc(q.text)}</div>${q.options.length ? `<div class="v50Opt">${q.options.map((o) => `<span>${esc(o)}</span>`).join("")}</div>` : ""}<div class="v50Say">Ваше мнение… <b>↑</b></div></div>`;
    },
    bell: () => `<div class="v50Pic v50Bell" aria-hidden="true">${[[8471214, "Александр Овечкин"], [8478864, "Кирилл Капризов"]].map(([id, name]) => `<div><img src="https://assets.nhle.com/mugs/nhl/latest/${id}.png" alt=""><span>${name}</span><em>+</em></div>`).join("")}</div>`,
  };
  function slides() {
    const p = phase();
    return [
      p === "bracket" ? { pic: "bracket", title: "Соберите сетку МЧМ", text: "И сравните её с сетками наших комментаторов. Заполнить можно в любой день турнира." }
        : p === "games" ? { pic: "games", title: "Прогнозы на МЧМ", text: "Угадывайте матчи и соревнуйтесь с нашими комментаторами." } : null,
      { pic: "nhl", title: "Прогнозы на НХЛ", text: "Очки за каждый матч и место в рейтинге болельщиков." },
      { pic: "goals", title: "Голы на видео", text: "Смотрите их в карточке матча и голосуйте за топовый." },
      { pic: "week", title: "Трибуна", text: "Отвечайте на вопрос недели и задавайте свои комментаторам." },
      { pic: "bell", title: "Любимые игроки", text: "Подпишитесь, и бот скажет, когда они играют, и пришлёт отчёт после матча." },
    ].filter(Boolean);
  }
  function buttons() {
    if (st.at < st.slides.length - 1) return '<button type="button" class="v50Go" data-v50="next">Дальше</button>';
    if (st.end === "team") return '<button type="button" class="v50Go" data-v50="team">Выбрать любимую команду</button><button type="button" class="v50Later" data-v50="done">Позже</button>';
    if (st.end === "login") return '<button type="button" class="v50Go" data-v50="login">Войти через Telegram</button><button type="button" class="v50Later" data-v50="done">Пока без входа</button>';
    return `<button type="button" class="v50Go" data-v50="done">${st.again ? "Понятно" : "Начать"}</button>`;
  }
  function paint() {
    if (!st.el) return;
    const s = st.slides[st.at], last = st.at === st.slides.length - 1;
    st.el.innerHTML = `<div class="v50In"><div class="v50Top"><span class="v50Dots" role="img" aria-label="${st.at + 1} из ${st.slides.length}">${st.slides.map((x, i) => `<i${i === st.at ? ' class="on"' : ""}></i>`).join("")}</span>${last ? "" : '<button type="button" class="v50Skip" data-v50="skip">Пропустить</button>'}</div>`
      + `<div class="v50Body">${pics[s.pic]()}<h2 id="v50T" tabindex="-1">${esc(s.title)}</h2><p>${esc(s.text)}</p></div><div class="v50Btns">${buttons()}</div></div>`;
    const h = st.el.querySelector("h2");
    if (h) { try { h.focus({ preventScroll: true }); } catch (e) { /* old browsers */ } }
  }
  function step(by) {
    const to = Math.max(0, Math.min(st.slides.length - 1, st.at + by));
    if (to === st.at) return;
    st.at = to;
    paint();
  }

  // ---- shown once ------------------------------------------------------------------------------------------------------------------
  function remember() {
    store.set(KEY, "1");
    if (!signedIn() || store.get(KEY_SENT) === "1") return;
    Promise.resolve(H.api(ME, { method: "PUT", body: JSON.stringify({ welcome: true }) })).then(() => store.set(KEY_SENT, "1")).catch(() => { /* sent at the next visit */ });
  }
  async function loadQuestion() {
    try {
      const d = await H.api("/api/telegram-center-v37/week");
      const q = d && d.question;
      if (!q || q.status !== "open" || !q.text) return;
      const o = (q.options || []).map((x) => x && x.label).filter(Boolean);
      st.question = { text: q.text, options: o.length === 2 ? o : [] };
    } catch (e) { /* the example stays */ }
  }
  function open(end, again) {
    if (st.el) return;
    css();
    st.slides = slides();
    st.at = 0;
    st.end = end || "start";
    st.again = Boolean(again);
    st.before = document.activeElement;
    st.el = document.createElement("div");
    st.el.className = "v50";
    st.el.id = "v50";
    st.el.setAttribute("role", "dialog");
    st.el.setAttribute("aria-modal", "true");
    st.el.setAttribute("aria-labelledby", "v50T");
    document.body.appendChild(st.el);
    paint();
    loadQuestion();
    remember();
  }
  function close(how) {
    if (!st.el) return;
    const end = st.end, F = window.HOHV33;
    st.el.remove();
    st.el = null;
    try { if (st.before && st.before.focus) st.before.focus({ preventScroll: true }); } catch (e) { /* it is gone */ }
    if (how === "login" && window.HOHAuth) { window.HOHAuth.login(); return; }
    if (end !== "team" || !F) return;
    // the questions of v33 are the end of the same way: opened by the tap, or answered with «later» (they stay in «Настроить главную»)
    if (how === "team") F.open();
    else if (F.later) F.later();
  }
  S.open = () => open("start", true);
  S.close = close;

  const busy = () => {
    const link = window.HOHV38 && window.HOHV38.startLink;
    return Boolean(link || document.querySelector("#v44Page,#v46Page,#v51Page,#v52Page,.v33Shade") || store.get("hoh-web-login-v1")
      || (H.state && H.state.profile) || (H.currentTab && !["games", "home"].includes(H.currentTab())));
  };
  async function start() {
    const F = window.HOHV33;
    if (busy()) return;
    if (store.get(KEY) === "1") {
      remember();
      if (F) F.maybeOnboard();
      return;
    }
    if (!signedIn()) { open(window.HOHAuth ? "login" : "start"); return; }
    const me = F && F.loadMe ? await F.loadMe() : null;
    // no answer of the server: whether it was shown is not known, so the next visit decides
    if (!me || me.guest || busy()) return;
    if (me.welcome) {
      store.set(KEY, "1");
      store.set(KEY_SENT, "1");
      F.maybeOnboard();
      return;
    }
    open(await F.wanted() ? "team" : "start");
  }
  S.start = start;

  // ---- «Профиль»: see it again --------------------------------------------------------------------------------------------------------
  function paintRow() {
    const spoilers = document.querySelector("#v42Top [data-v42-spoilers]");
    if (!spoilers || spoilers.parentNode.querySelector("[data-v50-again]")) return;
    css();
    spoilers.insertAdjacentHTML("afterend", '<button type="button" class="v42Row" data-v50-again><span><b>Что умеет приложение</b></span><span aria-hidden="true">›</span></button>');
  }

  // on window: several older layers stop the event on document before it could reach a listener there
  window.addEventListener("click", (e) => {
    const t = e.target && e.target.closest ? e.target : null;
    if (!t) return;
    if (t.closest("[data-v50-again]")) { S.open(); return; }
    const b = st.el && t.closest("[data-v50]");
    if (!b) return;
    e.preventDefault();
    e.stopPropagation();
    if (b.dataset.v50 === "next") step(1);
    else close(b.dataset.v50);
  }, true);
  window.addEventListener("keydown", (e) => {
    if (!st.el) return;
    if (e.key === "Escape") close("skip");
    else if (e.key === "ArrowRight") step(1);
    else if (e.key === "ArrowLeft") step(-1);
    else if (e.key === "Tab") {
      // the page under the slides stays out of reach
      const all = [...st.el.querySelectorAll("button")], i = all.indexOf(document.activeElement);
      e.preventDefault();
      all[(i + (e.shiftKey ? all.length - 1 : 1) + (i < 0 && e.shiftKey ? 1 : 0)) % all.length].focus();
    }
  }, true);
  let from = null;
  window.addEventListener("touchstart", (e) => { from = st.el && e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null; }, { passive: true, capture: true });
  window.addEventListener("touchend", (e) => {
    if (!st.el || !from || !e.changedTouches.length) return;
    const dx = e.changedTouches[0].clientX - from.x, dy = e.changedTouches[0].clientY - from.y;
    from = null;
    if (Math.abs(dx) > 50 && Math.abs(dx) > 1.5 * Math.abs(dy)) step(dx < 0 ? 1 : -1);
  }, { passive: true, capture: true });

  let pending = null;
  if (typeof MutationObserver === "function" && document.body) {
    new MutationObserver(() => {
      if (pending) return;
      pending = setTimeout(() => { pending = null; paintRow(); }, 80);
    }).observe(document.body, { childList: true, subtree: true });
  }
  paintRow();
  setTimeout(start, 0);
}
