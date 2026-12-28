// Live Center v52 on the screen: the row of the commentators on «Трибуна» and the pages over the app — the list, the profile, the
// question, «Мои вопросы», the published answers (the mock-up the owner approved on 2026-12-26). Both themes, the tokens of v42.
// The function is served as text (toString) with two arguments: it must not use anything else from outside.
export function hostTalksApp(MIN, MAX) {
  const H = window.HOHV15;
  if (!H || window.HOHV52) return;
  const S = (window.HOHV52 = {});
  const API = "/api/telegram-center-v52";
  const root = document.documentElement;
  // stack: the open pages, the last one is on the screen: {v: list | host | ask | mine | answers, id}
  const st = { stack: [], d: null, at: 0, busy: false, hosts: {}, contest: undefined, answers: null, mine: null, failed: "", draft: {}, sending: false, note: "", sent: null, pick: null };
  S.state = st;
  const esc = (v) => String(v == null ? "" : v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const MONTHS = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];
  const signedIn = () => Boolean(window.Telegram && window.Telegram.WebApp && window.Telegram.WebApp.initData) || Boolean(window.HOHAuth && window.HOHAuth.signedIn());
  const check = () => window.HOHCHECK || "";
  const top = () => st.stack[st.stack.length - 1] || null;

  function css() {
    if (document.getElementById("v52css")) return;
    const style = document.createElement("style");
    style.id = "v52css";
    style.textContent = `
html.v42 #v35Hosts{display:none!important}
#v52Row{display:grid;grid-template-columns:minmax(0,1fr);gap:10px}
html.v42DeckOpen #v52Row{display:none}
#v52Row,#v52Page{--a:var(--v42-accent,#ff6a1a);--ink:var(--v42-ink,#f7f7fb);--mut:var(--v42-muted,#9094a8);--card:var(--v42-card,rgba(18,20,29,.84));--line:var(--v42-line,#282b38);--chip:var(--v42-chip,rgba(255,255,255,.07));--bg:#0c0d14;--av:#3a2a22;--avt:#ffb48a;color:var(--ink)}
html.v15Light :is(#v52Row,#v52Page){--bg:#f6f3f1;--av:#ffe7d8;--avt:#b34208}
#v52Page{position:fixed;inset:0;z-index:65;overflow-y:auto;overscroll-behavior:contain;background:linear-gradient(160deg,#231a35,#11121b 45%,#0b0c12);font-size:15px;line-height:1.4;-webkit-text-size-adjust:100%}
html.v15Light #v52Page{background:linear-gradient(160deg,#e9edf4,#f5f6f9 52%,#fbf1ea)}
html.v52Open,html.v52Open body{overflow:hidden!important}
/* the bracket of a commentator lies over the profile it was opened from */
html:not(.v55Over):has(#v44Page) #v52Page{display:none}
:is(#v52Row,#v52Page) *{box-sizing:border-box;min-width:0}
:is(#v52Row,#v52Page) button{padding:0;border:0;background:none;color:inherit;font:inherit;text-align:left;cursor:pointer;-webkit-tap-highlight-color:transparent}
:is(#v52Row,#v52Page) :is(button,textarea):focus-visible{outline:2px solid var(--a);outline-offset:2px}
.v52In{display:flex;flex-direction:column;gap:12px;max-width:560px;min-height:100%;margin:auto;padding:calc(10px + max(env(safe-area-inset-top,0px),var(--tg-safe-area-inset-top,0px)) + var(--tg-content-safe-area-inset-top,0px)) 12px calc(16px + env(safe-area-inset-bottom,0px))}
.v52C{display:grid;grid-template-columns:minmax(0,1fr);gap:12px;padding:16px;border:1px solid var(--line);border-radius:18px;background:var(--card)}
.v52H{display:flex;justify-content:space-between;align-items:center;gap:10px}.v52H b{font-size:17px;font-weight:900}
#v52Page .v52T{margin:0;font-size:26px;font-weight:900;line-height:1.05;letter-spacing:-.4px;color:var(--ink)}
:is(#v52Row,#v52Page) .v52B{display:flex;align-items:center;width:max-content;min-height:44px;font-size:15px;font-weight:800}
:is(#v52Row,#v52Page) .v52L{width:max-content;min-height:44px;margin:-8px 0;color:var(--a);font-size:13.5px;font-weight:800;white-space:nowrap}
#v52Row>.v52L{margin:0 4px}
.v52S{display:flex;gap:12px;overflow-x:auto;margin:0 -16px;padding:4px 16px;scrollbar-width:none}.v52S::-webkit-scrollbar{display:none}
#v52Row .v52S button{display:grid;flex:0 0 76px;justify-items:center;align-content:start;gap:8px;font-size:12px;font-weight:700;line-height:1.25;text-align:center}
#v52Row .v52S button>span:last-child{display:block;width:100%}.v52S i{display:block;overflow:hidden;font-style:normal;text-overflow:ellipsis;white-space:nowrap}
.v52A{display:grid;place-items:center;flex:none;width:var(--s);height:var(--s);border-radius:50%;overflow:hidden;background:var(--av);color:var(--avt);font-size:calc(var(--s)*.34);font-weight:900;line-height:1}
.v52A img{width:100%;height:100%;object-fit:cover;display:block}
.v52Q{display:grid;gap:10px}.v52Q+.v52Q{border-top:1px solid var(--line);padding-top:14px}
.v52Q strong,.v52M strong{display:block;font-size:16px;font-weight:800;line-height:1.3;overflow-wrap:anywhere}
#v52Row .v52Q small,#v52Page :is(.v52Q,.v52M) small{display:block;margin-top:2px;font-size:12.5px!important;font-weight:600;color:var(--mut)}
:is(#v52Row,#v52Page) .v52N{display:grid;grid-template-columns:32px minmax(0,1fr);gap:10px;align-items:start;width:100%;font-size:14.5px;font-weight:500;line-height:1.4}
.v52N span{overflow-wrap:anywhere;white-space:pre-line}.v52N b{display:block;font-size:13px;font-weight:800}
#v52Page .v52R{display:grid;grid-template-columns:48px minmax(0,1fr) auto;gap:12px;align-items:center;width:100%;min-height:68px;border-top:1px solid var(--line)}
#v52Page .v52R:first-child{border-top:0}
.v52R b{display:block;font-size:15px;font-weight:800;line-height:1.25}.v52R small{display:block;font-size:12.5px;font-weight:600;color:var(--mut)}
.v52R em{font-style:normal;font-size:16px;font-weight:900;font-variant-numeric:tabular-nums}
.v52P{display:grid;justify-items:center;gap:6px;text-align:center}.v52P .v52A{margin-bottom:10px}
.v52P b{font-size:24px;font-weight:900;line-height:1.1;letter-spacing:-.4px;overflow-wrap:anywhere}.v52P i{font-style:normal;font-size:14px;font-weight:700;color:var(--mut)}
.v52P p{margin:4px 0 0;max-width:36ch;font-size:14.5px;font-weight:500;overflow-wrap:anywhere}
.v52C.v52St{grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);grid-template-columns:none;gap:0;padding:14px 4px;text-align:center}
.v52C.v52In2{padding:0;border:0;background:none}
.v52St div+div{border-left:1px solid var(--line)}.v52St b{display:block;font-size:24px;font-weight:900;line-height:1.1;font-variant-numeric:tabular-nums}.v52St span{font-size:12px;font-weight:700;color:var(--mut)}
.v52W{display:grid;grid-template-columns:auto minmax(0,1fr);gap:8px 14px;margin:0;font-size:14.5px}.v52W dt{color:var(--mut);font-weight:600}.v52W dd{margin:0;font-weight:800}
#v52Page .v52G{display:block;width:100%;min-height:50px;padding:0 14px;border-radius:16px;background:#ff5a00;color:#fff;font-size:16px;font-weight:900;text-align:center}
#v52Page .v52G[disabled]{opacity:.5;cursor:default}
.v52D{position:sticky;bottom:0;margin:auto -12px 0;padding:22px 12px calc(14px + env(safe-area-inset-bottom,0px));background:linear-gradient(transparent,var(--bg) 20px)}
.v52In:has(.v52D){padding-bottom:0}
.v52O{padding:14px;border-radius:16px;background:var(--chip);font-size:14px;font-weight:700;text-align:center;color:var(--mut)}
#v52Page .v52Sw{display:flex;align-items:center;justify-content:space-between;gap:12px;width:100%;min-height:54px;padding:10px 16px;border:1px solid var(--line);border-radius:16px;background:var(--card);font-weight:800}
.v52Sw i{flex:none;width:46px;height:28px;padding:3px;border-radius:99px;background:var(--mut)}.v52Sw i::after{content:"";display:block;width:22px;height:22px;border-radius:50%;background:#fff}
.v52Sw[aria-checked="true"] i{background:#ff5a00}.v52Sw[aria-checked="true"] i::after{margin-left:18px}
.v52To{display:flex;align-items:center;gap:12px;font-weight:800}
#v52Page textarea{display:block;width:100%;min-height:132px;padding:12px 14px;border:1px solid var(--line);border-radius:14px;background:var(--chip);color:var(--ink);font:inherit;font-size:16px;font-weight:500;resize:none}
.v52Nt{margin:0;font-size:13px;font-weight:600;color:var(--mut)}.v52Nt.bad{color:var(--a);font-weight:800}.v52Nt.n{margin-top:6px;text-align:right}
.v52M{display:grid;gap:8px;padding:14px 16px;border:1px solid var(--line);border-radius:18px;background:var(--card)}
.v52M em{font-style:normal;font-size:12.5px;font-weight:800;color:var(--mut)}.v52M em.on{color:var(--a)}
.v52Two{display:flex;flex-wrap:wrap;gap:0 18px}
`;
    document.head.appendChild(style);
  }

  // ---- the pieces ---------------------------------------------------------------------------------------------------------------
  const initials = (name) => String(name || "?").trim().split(/\s+/).slice(0, 2).map((w) => w.charAt(0)).join("").toUpperCase();
  const face = (h, size) => `<span class="v52A" style="--s:${size}px" data-i="${esc(initials(h.name))}">${h.photo ? `<img src="${esc(h.photo)}" alt="" loading="lazy">` : esc(initials(h.name))}</span>`;
  const by = (a) => esc(a.author || "Вопрос болельщика");
  const answerHtml = (a, host, named) => {
    const inner = `${face(host, 32)}<span>${named ? `<b>${esc(host.name)}${check()}</b>` : ""}${esc(a.answer)}</span>`;
    return `<div class="v52Q"><div><strong>${esc(a.question)}</strong><small>${by(a)}</small></div>${named ? `<button type="button" class="v52N" data-v52-host="${esc(host.id)}">${inner}</button>` : `<div class="v52N">${inner}</div>`}</div>`;
  };
  const back = '<button type="button" class="v52B" data-v52-close>‹ Назад</button>';
  const wait = () => (st.failed ? `<p class="v52O">${esc(st.failed)}</p><button type="button" class="v52G" data-v52-retry>Попробовать ещё раз</button>` : '<p class="v52O">Загружаем…</p>');
  const title = (t) => `<h2 class="v52T">${t}</h2>`;

  function rowHtml() {
    const d = st.d;
    if (!d || !d.hosts.length) return "";
    const a = d.answers[0];
    return `<section class="v52C"><div class="v52H"><b>Комментаторы</b><button type="button" class="v52L" data-v52-go="list">Все ${d.hosts.length} ›</button></div><div class="v52S">${d.hosts.map((h) => `<button type="button" data-v52-host="${esc(h.id)}">${face(h, 60)}<span>${esc(h.name).split(" ").slice(0, 2).map((w) => `<i>${w}</i>`).join("")}</span></button>`).join("")}</div></section>`
      + (a ? `<section class="v52C"><div class="v52H"><b>Ответы комментаторов</b>${d.answers.length > 1 ? '<button type="button" class="v52L" data-v52-go="answers">Все ›</button>' : ""}</div>${answerHtml(a, a.host, true)}</section>` : "")
      + (signedIn() ? '<button type="button" class="v52L" data-v52-go="mine">Мои вопросы ›</button>' : "");
  }
  function listHtml() {
    if (!st.d) return title("Комментаторы") + wait();
    const c = st.contest;
    const vs = c ? `<div class="v52C"><div class="v52H"><b>Точность за неделю</b></div><div class="v52C v52St v52In2"><div><b>${esc(c.fans.accuracy)}%</b><span>зрители</span></div><div><b>${esc(c.hosts.accuracy)}%</b><span>комментаторы</span></div></div></div>` : "";
    return `${title("Комментаторы")}${vs}<div class="v52C" style="gap:0;padding:4px 14px">${st.d.hosts.map((h) => `<button type="button" class="v52R" data-v52-host="${esc(h.id)}">${face(h, 48)}<span><b>${esc(h.name)}${check()}</b><small>${esc([h.city, h.team && `«${h.team}»`].filter(Boolean).join(" · "))}</small></span><em>${h.accuracy == null ? "" : `<span aria-label="точность прогнозов ${esc(h.accuracy)}%">${esc(h.accuracy)}%</span>`}</em></button>`).join("")}</div>`;
  }
  function hostHtml(id) {
    const h = st.hosts[id];
    if (!h) return wait();
    const nums = h.accuracy == null ? "" : `<div class="v52C v52St"><div><b>${esc(h.accuracy)}%</b><span>точность</span></div><div><b>${esc(h.settled)}</b><span>прогнозов</span></div>${h.my_accuracy == null ? "" : `<div><b>${esc(h.my_accuracy)}%</b><span>у вас</span></div>`}</div>`;
    const b = h.bracket;
    const wjc = b ? `<div class="v52C"><div class="v52H"><b>Сетка МЧМ</b>${window.HOHV44 && window.HOHV44.openOne ? `<button type="button" class="v52L" data-v52-bracket="${esc(b.id)}">Открыть ›</button>` : ""}</div><dl class="v52W"><dt>Чемпион</dt><dd>${esc(b.champion)}</dd><dt>Финал</dt><dd>${esc(b.final.join(" – "))}</dd></dl></div>` : "";
    const own = (a) => `<div class="v52Q"><div><strong>${esc(a.question)}</strong><small>${a.published ? "Опубликован" : a.agreed ? "Вы разрешили публикацию" : "Виден только вам и автору"}</small></div><div class="v52N">${face(h, 32)}<span>${esc(a.answer)}</span></div><button type="button" class="v52L" data-v52-own="${a.id},${a.agreed ? 0 : 1}">${a.published ? "Снять с публикации" : a.agreed ? "Отозвать согласие" : "Разрешить публикацию"}</button></div>`;
    const talks = h.mine ? (h.own.length ? `<div class="v52C"><div class="v52H"><b>Ваши ответы</b></div>${h.own.map(own).join("")}</div>` : "") : h.answers.length ? `<div class="v52C"><div class="v52H"><b>Ответы</b></div>${h.answers.map((a) => answerHtml(a, h, false)).join("")}</div>` : "";
    const dock = h.mine ? `<button type="button" class="v52Sw" role="switch" aria-checked="${h.accepts}" data-v52-accepts><span>Принимать вопросы</span><i aria-hidden="true"></i></button>${st.note ? `<p class="v52Nt bad">${esc(st.note)}</p>` : ""}`
      : h.accepts ? '<button type="button" class="v52G" data-v52-ask>Задать вопрос</button>' : '<div class="v52O">Сейчас не принимает вопросы</div>';
    return `<div class="v52P">${face(h, 104)}<b>${esc(h.name)}${check()}</b>${h.city || h.team ? `<i>${esc([h.city, h.team && `болеет за «${h.team}»`].filter(Boolean).join(" · "))}</i>` : ""}${h.about ? `<p>${esc(h.about)}</p>` : ""}</div>${nums}${wjc}${talks}<div class="v52D">${dock}</div>`;
  }
  function askHtml(id) {
    const h = st.hosts[id];
    if (!h) return wait();
    const to = `<div class="v52To">${face(h, 44)}<span>${esc(h.name)}${check()}</span></div>`;
    if (st.sent) return `${title("Вопрос отправлен")}${to}<p class="v52Nt">${st.sent.bot ? "Ответ придёт вам от бота." : "Ответ появится в «Моих вопросах»."}</p><div class="v52D"><button type="button" class="v52G" data-v52-go="mine">Мои вопросы</button></div>`;
    if (!signedIn()) return `${title("Ваш вопрос")}${to}${window.HOHAuth ? window.HOHAuth.needLogin("Войдите через Telegram, чтобы задать вопрос.") : '<p class="v52O">Откройте приложение в Telegram, чтобы задать вопрос.</p>'}`;
    const text = st.draft[id] || "";
    return `${title("Ваш вопрос")}${to}<div><textarea data-v52-text maxlength="${MAX}" aria-label="Ваш вопрос" placeholder="О чём спросите?">${esc(text)}</textarea><p class="v52Nt n" data-v52-left>${text.length} из ${MAX}</p></div><p class="v52Nt">Ответ придёт вам от бота. Опубликуем его, только если вы оба разрешите.</p>${st.note ? `<p class="v52Nt bad" role="alert">${esc(st.note)}</p>` : ""}<div class="v52D"><button type="button" class="v52G" data-v52-send${st.sending || text.trim().length < MIN ? " disabled" : ""}>${st.sending ? "Отправляем…" : "Отправить"}</button></div>`;
  }
  const when = (sql) => {
    const day = (ms) => new Date(ms + 3 * 3600000).toISOString().slice(0, 10), ms = Date.parse(`${String(sql).replace(" ", "T")}Z`);
    if (!Number.isFinite(ms)) return "";
    if (day(ms) === day(Date.now())) return "сегодня";
    const [, m, d] = day(ms).split("-").map(Number);
    return `${d} ${MONTHS[m - 1]}`;
  };
  function mineHtml() {
    if (!signedIn()) return title("Мои вопросы") + (window.HOHAuth ? window.HOHAuth.needLogin("Войдите через Telegram, чтобы увидеть свои вопросы.") : '<p class="v52O">Откройте приложение в Telegram.</p>');
    if (!st.mine) return title("Мои вопросы") + wait();
    const one = (q) => {
      const yes = q.show === "name" || q.show === "anon";
      const state = { sent: "Ждёт ответа", closed: "Без ответа", published: q.show === "name" ? `Опубликован с именем «${q.author}»` : "Опубликован без имени", answered: yes ? "Есть ответ, вы разрешили публикацию" : "Есть ответ, публикации нет" }[q.state];
      const answered = q.state === "answered" || q.state === "published";
      const acts = !answered ? "" : yes ? `<button type="button" class="v52L" data-v52-show="${q.id},no">${q.state === "published" ? "Снять с публикации" : "Отозвать согласие"}</button>`
        : st.pick === q.id ? `<div class="v52Two"><button type="button" class="v52L" data-v52-show="${q.id},name">С моим именем</button><button type="button" class="v52L" data-v52-show="${q.id},anon">Без имени</button></div>` : `<button type="button" class="v52L" data-v52-pick="${q.id}">Разрешить публикацию</button>`;
      return `<div class="v52M"><em class="${answered ? "on" : ""}">${esc(state)}</em><strong>${esc(q.question)}</strong>${q.answer ? `<div class="v52N" style="grid-template-columns:minmax(0,1fr)"><span><b>${esc(q.host)}</b>${esc(q.answer)}</span></div>` : ""}<small>${esc([q.answer ? "" : q.host, when(q.created_at)].filter(Boolean).join(" · "))}</small>${acts}</div>`;
    };
    return `${title("Мои вопросы")}${st.note ? `<p class="v52Nt bad" role="alert">${esc(st.note)}</p>` : ""}${st.mine.length ? st.mine.map(one).join("") : '<p class="v52O">Вы пока никого не спрашивали.</p>'}`;
  }
  const answersHtml = () => title("Ответы комментаторов") + (st.answers ? (st.answers.length ? `<div class="v52C">${st.answers.map((a) => answerHtml(a, a.host, true)).join("")}</div>` : '<p class="v52O">Ответов пока нет.</p>') : wait());

  // ---- loading --------------------------------------------------------------------------------------------------------------------
  const LOST = "Не загрузилось. Проверьте связь.";
  async function load() {
    if (st.busy) return;
    st.busy = true;
    try { const d = await H.api(`${API}/hosts`); if (d && d.ok) st.d = d; } catch { if (top() && top().v === "list") st.failed = LOST; } finally { st.at = Date.now(); st.busy = false; css(); paintRow(); if (top() && top().v === "list") paintPage(); }
  }
  async function fill() {
    const p = top();
    if (!p) return;
    st.failed = "";
    try {
      if (p.v === "list") {
        if (!st.d) load();
        if (st.contest === undefined) { st.contest = null; const d = await H.api("/api/telegram-center-v35/hosts"); st.contest = (d && d.contest) || null; }
      } else if (p.v === "host" || p.v === "ask") st.hosts[p.id] = await H.api(`${API}/hosts/${p.id}`);
      else if (p.v === "answers") st.answers = (await H.api(`${API}/answers`)).answers;
      else if (signedIn()) st.mine = (await H.api(`${API}/questions`)).questions;
    } catch (e) { st.failed = /not_found/.test(String(e && e.message)) ? "Этого комментатора в списке больше нет." : LOST; }
    paint();
  }
  const ERRORS = {
    too_many: "Сегодня вы задали 3 вопроса. Следующий можно завтра.", waiting: "Вы уже спросили этого комментатора. Дождитесь ответа.", closed: "Комментатор сейчас не принимает вопросы.",
    invalid_question: `Напишите вопрос подробнее, хотя бы ${MIN} знаков.`, yourself: "Это ваш собственный профиль.",
  };
  const explain = (e) => { const m = String((e && e.message) || e), k = Object.keys(ERRORS).find((x) => m.includes(x)); return k ? ERRORS[k] : "Не получилось. Попробуйте ещё раз."; };
  async function send(id) {
    const text = (st.draft[id] || "").trim();
    if (st.sending || text.length < MIN) return;
    st.sending = true; st.note = "";
    paint();
    try {
      const r = await H.api(`${API}/hosts/${id}/ask`, { method: "POST", body: JSON.stringify({ text }) });
      st.draft[id] = "";
      if (top() && top().v === "ask" && top().id === id) st.sent = { bot: r && r.bot !== false };
      st.mine = null;
    } catch (e) { if (top() && top().v === "ask" && top().id === id) st.note = explain(e); } finally { st.sending = false; paint(); }
  }
  async function show(id, value) {
    if (st.sending) return;
    st.sending = true; st.note = "";
    try { st.mine = (await H.api(`${API}/questions/${id}/consent`, { method: "POST", body: JSON.stringify({ show: value }) })).questions; st.pick = null; st.at = 0; st.answers = null; } catch (e) { st.note = explain(e); } finally { st.sending = false; paint(); }
  }
  async function showOwn(id, value) {
    const h = top() && st.hosts[top().id];
    if (!h || st.sending) return;
    st.sending = true; st.note = "";
    try { h.own = (await H.api(`${API}/me/${id}`, { method: "POST", body: JSON.stringify({ show: value }) })).own; st.at = 0; st.answers = null; } catch (e) { st.note = explain(e); } finally { st.sending = false; paint(); }
  }
  async function accepts(id) {
    const h = st.hosts[id];
    if (!h || st.sending) return;
    st.sending = true; st.note = "";
    try { h.accepts = (await H.api(`${API}/me`, { method: "POST", body: JSON.stringify({ accepts: !h.accepts }) })).accepts; } catch (e) { st.note = explain(e); } finally { st.sending = false; paint(); }
  }

  // ---- painting --------------------------------------------------------------------------------------------------------------------
  function paintRow() {
    const holder = document.getElementById("v42Top"), old = document.getElementById("v52Row");
    if (!holder || ((window.HOHV42 && window.HOHV42.state.tab) || root.dataset.v42Tab) !== "game") { if (old) old.remove(); return; }
    if (!st.busy && Date.now() - st.at > 60000) load();
    const html = rowHtml();
    if (!html) { if (old) old.remove(); return; }
    if (old && old.v52Html === html && old.parentNode === holder) return;
    const el = old || document.createElement("div"), x = old && old.querySelector(".v52S") ? old.querySelector(".v52S").scrollLeft : 0;
    el.id = "v52Row";
    el.innerHTML = html;
    el.v52Html = html;
    if (el.parentNode !== holder) holder.appendChild(el);
    if (x) el.querySelector(".v52S").scrollLeft = x;
  }
  function paintPage() {
    const p = top();
    let page = document.getElementById("v52Page");
    if (root.classList.contains("v52Open") !== Boolean(p)) root.classList.toggle("v52Open", Boolean(p));
    if (!p) { if (page) page.remove(); return; }
    const html = pageHtml(p);
    if (!page) { page = document.createElement("div"); page.id = "v52Page"; document.body.appendChild(page); }
    if (page.v52Html === html) return;
    const y = page.scrollTop;
    page.innerHTML = html;
    page.v52Html = html;
    page.scrollTop = y;
  }
  function pageHtml(p) {
    const body = p.v === "list" ? listHtml() : p.v === "host" ? hostHtml(p.id) : p.v === "ask" ? askHtml(p.id) : p.v === "mine" ? mineHtml() : answersHtml();
    return `<div class="v52In">${back}${body}</div>`;
  }
  function paint() { css(); paintRow(); paintPage(); }
  function go(page) {
    st.stack.push(page);
    st.note = ""; st.sent = null; st.pick = null; st.failed = "";
    paint();
    const el = document.getElementById("v52Page");
    if (el) el.scrollTop = 0;
    fill();
    return true;
  }
  S.open = (id) => { if (top() && top().v === "host" && top().id === id) return true; st.stack = []; return go({ v: "host", id }); };
  S.close = () => { st.stack.pop(); st.note = ""; st.sent = null; st.pick = null; st.failed = ""; paint(); const p = top(); if (p && p.v !== "list") fill(); };

  document.addEventListener("input", (e) => {
    const t = e.target, p = top();
    if (!p || !t || !t.dataset || t.dataset.v52Text === undefined) return;
    st.draft[p.id] = t.value;
    const left = document.querySelector("[data-v52-left]"), b = document.querySelector("[data-v52-send]");
    if (left) left.textContent = `${t.value.length} из ${MAX}`;
    if (b) b.disabled = st.sending || t.value.trim().length < MIN;
    // the page already shows this text: it must not be drawn anew under the keyboard
    const el = document.getElementById("v52Page");
    if (el) el.v52Html = pageHtml(p);
  }, true);
  // a photo that does not load gives way to the initials
  document.addEventListener("error", (e) => { const a = e.target && e.target.closest ? e.target.closest(".v52A") : null; if (a) a.textContent = a.dataset.i; }, true);
  // on window: several older layers stop the event on document before it could reach a listener there
  window.addEventListener("click", (e) => {
    const t = e.target && e.target.closest ? e.target : null;
    if (!t) return;
    // the bar below is pressed while a bracket lies over the profile: the profile goes too
    if (st.stack.length && t.closest("#v42Nav button")) { st.stack = []; paint(); return; }
    const el = t.closest("#v52Row button,#v52Page button");
    if (!el || el.disabled || el.dataset.hohLogin !== undefined) return; // the sign-in button belongs to the login layer
    e.preventDefault();
    e.stopPropagation();
    const d = el.dataset, p = top();
    if (d.v52Close !== undefined) S.close();
    else if (d.v52Host) go({ v: "host", id: d.v52Host });
    else if (d.v52Go) { if (st.sent) st.stack.pop(); go({ v: d.v52Go }); }
    else if (d.v52Retry !== undefined) { st.failed = ""; paint(); fill(); }
    else if (d.v52Ask !== undefined) go({ v: "ask", id: p.id });
    else if (d.v52Send !== undefined) send(p.id);
    else if (d.v52Accepts !== undefined) accepts(p.id);
    else if (d.v52Pick) { st.pick = Number(d.v52Pick); paint(); }
    else if (d.v52Show) { const [id, value] = d.v52Show.split(","); show(Number(id), value); }
    else if (d.v52Own) { const [id, value] = d.v52Own.split(","); showOwn(Number(id), value === "1"); }
    else if (d.v52Bracket) window.HOHV44.openOne(d.v52Bracket).catch(() => { st.failed = LOST; });
  }, true);
  css();
  let pending = null;
  if (typeof MutationObserver === "function" && document.body) {
    new MutationObserver(() => { if (pending) return; pending = setTimeout(() => { pending = null; paintRow(); }, 120); }).observe(document.body, { childList: true, subtree: true });
    new MutationObserver(paintRow).observe(root, { attributes: true, attributeFilter: ["data-v42-tab"] });
  }
  paint();
}
