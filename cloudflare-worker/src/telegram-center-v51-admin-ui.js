// Live Center v51 on the screen: «Админка» (the link ?go=admin and a row in «Профиль»). Three tabs: the question of the week, the
// numbers of the games, the brackets. Who may see it is decided by the server on every request; here is only the door.
// The function is served as text (toString): it must not use anything from outside.
export function adminApp() {
  const H = window.HOHV15;
  if (!H || window.HOHV51) return;
  const S = (window.HOHV51 = {});
  const API = "/api/telegram-center-v51", FEEDBACK = "/api/telegram-center-v54";
  // sub: the inner page { kind: "new" | "preview" | "result" | "question" | "game" | "bracket", … } · draft: the new question as it is typed
  const st = { open: false, role: undefined, asked: 0, signed: false, tab: "week", sub: null, week: null, games: null, league: "nhl", date: "", br: null, side: "all", q: "", fb: null, fbState: "new", failed: false, busy: false, note: "", sure: false, copied: "", draft: null };
  S.state = st;
  const esc = (v) => String(v == null ? "" : v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const MONTHS = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];
  const plural = (n, a, b, c) => { const x = Math.abs(n) % 100, y = x % 10; return x > 10 && x < 20 ? c : y === 1 ? a : y >= 2 && y <= 4 ? b : c; };
  const answersOf = (n) => `${n} ${plural(n, "ответ", "ответа", "ответов")}`;
  const TEXT_MAX = 200, LABEL_MAX = 40;
  const most = () => (st.draft.kind === "team" ? 4 : 8);
  const snap = () => ({ text: st.draft.text, kind: st.draft.kind, options: [...st.draft.options] });
  const typedSince = (sent) => !st.draft || JSON.stringify(snap()) !== JSON.stringify(sent);
  const emptyDraft = () => ({ text: "", kind: "options", options: ["", ""] });

  function css() {
    if (document.getElementById("v51css")) return;
    const style = document.createElement("style");
    style.id = "v51css";
    // 91: over the steps of the first visit (v33, 90), which wait under the page, and under the sign-in
    style.textContent = `
#v51Page{--a:#ff6a1a;--go:#ff5a00;--ink:#f7f7fb;--mut:#a3a8ba;--card:#151823;--line:#2a2e3d;--chip:rgba(255,255,255,.07);--v:#8b5cf6;--t:#4fe3c6;position:fixed;inset:0;z-index:91;overflow-y:auto;overscroll-behavior:contain;background:#0b0d14 linear-gradient(170deg,#1d1533 0,#0f0f1a 340px,#0b0d14 700px) no-repeat;color:var(--ink);font-size:15px;line-height:1.35;-webkit-text-size-adjust:100%}
html.v15Light #v51Page{--a:#c94400;--go:#d94a00;--ink:#10121c;--mut:#5c6276;--card:#fff;--line:#dfe2ec;--chip:rgba(16,18,28,.05);--v:#6d3bd8;--t:#0f8f80;background:#eef0f5 linear-gradient(160deg,#e9edf4,#f5f6f9 52%,#fbf1ea)}
#v51Page *{box-sizing:border-box;min-width:0}
#v51Page button{font:inherit;color:inherit;cursor:pointer;-webkit-tap-highlight-color:transparent}
#v51Page :is(button,input,textarea):focus-visible{outline:2px solid var(--a);outline-offset:2px}
.v51In{max-width:560px;margin:auto;padding:calc(10px + max(env(safe-area-inset-top,0px),var(--tg-safe-area-inset-top,0px)) + var(--tg-content-safe-area-inset-top,0px)) 14px calc(28px + env(safe-area-inset-bottom,0px))}
#v51Page .v51Back{min-height:44px;padding:0 14px 0 0;border:0;background:none;color:var(--mut);font-weight:700}
.v51In h2{margin:0 0 14px;font-size:26px;font-weight:900;line-height:1.1;letter-spacing:-.4px;color:var(--ink);overflow-wrap:anywhere}
.v51In h3{margin:20px 2px 10px;font-size:18px;font-weight:900;color:var(--ink)}
.v51Seg{display:grid;grid-auto-flow:column;grid-auto-columns:1fr;gap:4px;padding:4px;margin:0 0 14px;border:1px solid var(--line);border-radius:14px;background:var(--card)}
#v51Page .v51Seg button{min-height:44px;padding:0 4px;border:0;border-radius:10px;background:none;font-size:14px;font-weight:800;color:var(--mut)}
#v51Page .v51Seg button.on{background:var(--go);color:#fff}
.v51Seg.s{background:none;margin-top:-4px}.v51Seg.f{grid-auto-columns:auto}#v51Page .v51Seg.s button.on{background:var(--chip);color:var(--ink);box-shadow:inset 0 0 0 1px var(--line)}
.v51C{display:grid;gap:12px;margin:0 0 12px;padding:16px;border:1px solid var(--line);border-radius:20px;background:var(--card)}
.v51Top{display:flex;justify-content:space-between;gap:10px;font-size:13px;font-weight:800;color:var(--mut)}.v51Top b{color:var(--a)}
.v51Q{font-size:19px;font-weight:900;line-height:1.25;overflow-wrap:anywhere}
.v51Fb{font-size:16px;font-weight:600;line-height:1.4;white-space:pre-line;overflow-wrap:anywhere;user-select:text;-webkit-user-select:text}
.v51Sp{display:grid;gap:7px}.v51Sp>div:first-child{display:flex;justify-content:space-between;font-size:13px;font-weight:800;color:var(--mut)}
.v51Ln{display:flex;justify-content:space-between;gap:10px;font-weight:800}.v51Ln span{overflow-wrap:anywhere}
.v51Br{display:flex;gap:3px;height:9px}.v51Br i{border-radius:99px;background:var(--a)}.v51Br i+i{background:var(--chip);box-shadow:inset 0 0 0 1px var(--line)}
.v51W .v51Br i,.v51W .v51St u{background:var(--v)}.v51W .v51Br:not(.none) i+i{background:var(--t);box-shadow:none}
.v51Two{display:grid;grid-template-columns:1fr 1fr;gap:8px}
#v51Page .v51B{display:block;width:100%;min-height:48px;padding:6px 8px;border-radius:14px;border:1px solid var(--line);background:var(--chip);font-weight:800}
#v51Page .v51B.or{border-color:color-mix(in srgb,var(--a) 55%,transparent);color:var(--a);background:none}
#v51Page .v51B.go{min-height:54px;margin:0 0 8px;border:0;border-radius:16px;background:var(--go);color:#fff;font-size:16px;font-weight:900}
#v51Page .v51B[disabled]{opacity:.5}
#v51Page .v51R{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:10px;align-items:center;width:100%;min-height:56px;padding:11px 14px;margin:0 0 8px;border:1px solid var(--line);border-radius:16px;background:var(--card);font-weight:800;text-align:left}
.v51R>span:first-child{overflow-wrap:anywhere}.v51R small{display:block;margin-top:3px;font-size:13px;font-weight:600;color:var(--mut)}
.v51F{display:block;margin:0 0 14px}.v51F>b{display:block;margin:0 2px 7px;font-size:14px}
#v51Page :is(input,textarea){display:block;width:100%;min-height:50px;padding:12px 14px;border:1px solid var(--line);border-radius:14px;background:var(--card);color:var(--ink);font:inherit;font-size:16px;font-weight:700;-webkit-appearance:none;appearance:none}
#v51Page textarea{min-height:88px;resize:vertical}#v51Page ::placeholder{color:var(--mut);opacity:1}
.v51O{position:relative;margin:0 0 8px}#v51Page .v51O input{padding-right:52px}#v51Page .v51O button{position:absolute;top:3px;right:3px;width:44px;height:44px;border:0;background:none;color:var(--mut);font-size:16px}
.v51Nt{margin:0 2px 12px;font-size:14px;font-weight:600;color:var(--mut)}.v51Bad{margin:0 0 12px;padding:12px 14px;border-radius:14px;background:#b3261e;color:#fff;font-weight:700}
.v51Lg{width:34px;height:34px;object-fit:contain}.v51Fl{width:30px;height:20px;margin:0 2px;border-radius:4px;object-fit:cover;box-shadow:0 0 0 1px var(--line)}
#v51Page .v51G{display:grid;gap:9px;width:100%;padding:13px 14px;margin:0 0 8px;border:1px solid var(--line);border-radius:16px;background:var(--card);text-align:left}
.v51Gt{display:grid;grid-template-columns:34px minmax(0,1fr) auto 26px;gap:10px;align-items:center;font-weight:800;font-size:16px}.v51Gt em{font-style:normal;font-size:14px;color:var(--mut)}.v51Gt b{justify-self:end;font-size:19px;font-weight:900}
.v51Gs{display:flex;justify-content:space-between;gap:10px;font-size:13px;font-weight:800;color:var(--mut)}
.v51Vs{display:grid;grid-template-columns:1fr auto 1fr;align-items:center;text-align:center;gap:8px;font-weight:800}.v51Vs div{display:grid;justify-items:center;gap:7px}.v51Vs .v51Lg{width:56px;height:56px}.v51Vs .v51Fl{width:54px;height:36px}.v51Vs>b{font-size:28px;font-weight:900}.v51Vs>b small{display:block;font-size:13px;font-weight:800;color:var(--mut)}
.v51Kv{display:flex;justify-content:space-between;gap:12px;font-weight:700;color:var(--mut)}.v51Kv b{color:var(--ink);font-weight:900;text-align:right}
.v51Ch{display:flex;flex-wrap:wrap;gap:6px}.v51Ch span{padding:6px 10px;border-radius:99px;background:var(--chip);font-size:13px;font-weight:800;overflow-wrap:anywhere}
.v51Tx{margin:0 0 10px;padding:13px 14px;border-radius:14px;background:var(--chip);font-size:14.5px;font-weight:600;line-height:1.45;white-space:pre-line;overflow-wrap:anywhere;user-select:text;-webkit-user-select:text}
.v51St{display:grid;grid-template-columns:auto minmax(0,1fr) auto;gap:10px;align-items:center;font-weight:800}.v51St u{display:block;height:7px;margin-top:5px;border-radius:99px;background:var(--a)}.v51St>span{overflow-wrap:anywhere}.v51St em{font-style:normal;text-align:right}.v51St em small{display:block;font-size:12px;color:var(--mut)}.v51St.n{grid-template-columns:minmax(0,1fr) auto}
.v51Dt{display:grid;grid-template-columns:48px 1fr 48px;align-items:center;text-align:center;margin:0 0 10px;font-size:16px;font-weight:900}#v51Page .v51Dt button{min-height:44px;border:0;background:none;color:var(--mut);font-size:24px}#v51Page .v51Dt button[disabled]{visibility:hidden}
#v51Page .v51Ra{display:grid;grid-template-columns:24px minmax(0,1fr) auto;gap:12px;align-items:center;width:100%;min-height:54px;padding:10px 14px;margin:0 0 8px;border:1px solid var(--line);border-radius:16px;background:var(--card);font-weight:800;font-size:16px;text-align:left}.v51Ra i{width:22px;height:22px;border-radius:50%;border:2px solid var(--mut)}#v51Page .v51Ra.on{border-color:var(--a)}.v51Ra.on i{border:7px solid var(--a)}.v51Ra em{font-style:normal;color:var(--mut);font-size:14px}
.v51Pre{pointer-events:none}
html.v51Open,html.v51Open body{overflow:hidden!important}
`;
    document.head.appendChild(style);
  }

  // ---- the server ---------------------------------------------------------------------------------------------------------------
  const get = (path) => H.api(API + path);
  const post = (path, body) => H.api(API + path, { method: "POST", body: JSON.stringify(body) });
  const ERRORS = {
    invalid_text: `В вопросе должно быть от 5 до ${TEXT_MAX} знаков.`, invalid_options: "Нужно от двух до восьми ответов.", option_too_long: `Ответ длиннее ${LABEL_MAX} знаков, сократите его.`,
    same_options: "Два ответа одинаковые.", question_closed: "Ответы уже закрыты.", question_settled: "Итог уже подведён.", staff_only: "Доступ к админке закрыт.",
  };
  const explain = (e) => { const m = String((e && e.message) || e), k = Object.keys(ERRORS).find((x) => m.includes(x)); return k ? ERRORS[k] : "Не получилось. Проверьте связь и попробуйте ещё раз."; };
  const turns = { week: 0, games: 0, brackets: 0, feedback: 0 };
  // the answer to an action is newer than any load of the tab that is still on its way
  const setWeek = (d) => { turns.week += 1; st.week = d; };
  async function load() {
    const tab = st.tab, mine = (turns[tab] += 1);
    st.failed = false;
    try {
      const d = tab === "feedback" ? await H.api(`${FEEDBACK}/list?state=${st.fbState}`) : await get(tab === "week" ? "/week" : tab === "games" ? `/games?league=${st.league}${st.date ? `&date=${st.date}` : ""}` : `/brackets?side=${st.side}&q=${encodeURIComponent(st.q)}`);
      if (mine !== turns[tab]) return; // a later request answers for the screen
      if (tab === "week") st.week = d;
      else if (tab === "games") { st.games = d; st.date = d.date; } else if (tab === "feedback") st.fb = d; else st.br = d;
    } catch {
      if (mine !== turns[tab]) return;
      // old numbers never stay under a new day or a new filter
      if (tab === "week") st.week = null;
      else if (tab === "games") st.games = null;
      else if (tab === "feedback") st.fb = null;
      else st.br = null;
      if (tab === st.tab) st.failed = true;
    }
    paint();
  }
  async function act(fn) {
    if (st.busy) return;
    st.busy = true;
    st.note = "";
    paint();
    // whoever left the page meanwhile is not pulled back
    const was = [st.sub, st.tab, st.league, st.open], here = () => [st.sub, st.tab, st.league, st.open].every((x, i) => x === was[i]);
    try { await fn(here); } catch (e) { st.note = explain(e); } finally { st.busy = false; paint(); }
  }
  const openGame = (id) => act(async (here) => { const d = await get(`/game?league=${st.league}&id=${id}`); if (here()) go({ kind: "game", game: d.game }); });
  async function copy(text, key) {
    let ok = false;
    try { await navigator.clipboard.writeText(text); ok = true; } catch {
      const t = document.createElement("textarea");
      t.value = text;
      t.style.cssText = "position:fixed;top:0;opacity:0";
      document.body.appendChild(t);
      t.select();
      try { ok = document.execCommand("copy"); } catch {}
      t.remove();
    }
    st.copied = ok ? key : "";
    if (!ok) st.note = "Не скопировалось. Выделите текст и скопируйте его вручную.";
    paint();
    setTimeout(() => { if (st.copied === key) { st.copied = ""; paint(); } }, 2000);
  }

  // ---- the pieces ----------------------------------------------------------------------------------------------------------------
  const light = () => document.documentElement.classList.contains("v15Light");
  const pic = (league, code) => (league === "nhl" ? `<img class="v51Lg" src="https://assets.nhle.com/logos/nhl/svg/${esc(code)}_${light() ? "light" : "dark"}.svg" alt="">` : `<img class="v51Fl" src="${esc((window.HOHV44 && window.HOHV44.flags && window.HOHV44.flags[code]) || "")}" alt="">`);
  const bar = (l, r) => (l + r ? `<div class="v51Br" aria-hidden="true">${l ? `<i style="flex:${l}"></i>` : "<i hidden></i>"}${r ? `<i style="flex:${r}"></i>` : ""}</div>` : '<div class="v51Br none" aria-hidden="true"><i hidden></i><i style="flex:1"></i></div>');
  const pair = (who, p, a, b) => `<div class="v51Sp"><div><span>${who}</span><span>${p.total}</span></div>${p.total ? `<div class="v51Ln"><span>${esc(a)} ${p.lp}%</span><span>${esc(b)} ${p.rp}%</span></div>${bar(p.lp, p.rp)}` : ""}</div>`;
  const rowsHtml = (rows, img) => { const top = Math.max(1, ...rows.map((r) => r.pct)); return rows.map((r) => `<div class="v51St${img ? "" : " n"}">${img ? img(r) : ""}<span>${esc(r.label || r.name)}<u style="width:${Math.max(1, Math.round((100 * r.pct) / top))}%"></u></span><em>${r.pct}%<small>${r.count}</small></em></div>`).join(""); };
  const copyBtn = (key, label, cls = "or") => `<button type="button" class="v51B ${cls}" data-v51-copy="${key}">${st.copied === key ? "Скопировано ✓" : label}</button>`;
  const off = () => (st.busy ? " disabled" : "");
  const waiting = () => (st.failed ? '<p class="v51Nt">Не загрузилось.</p><button type="button" class="v51B" data-v51-retry>Попробовать ещё раз</button>' : '<p class="v51Nt">Загружаем…</p>');
  const seg = (name, now, list, cls = "") => `<div class="v51Seg ${cls}">${list.map(([id, label]) => `<button type="button" class="${id === now ? "on" : ""}" aria-pressed="${id === now}" data-v51-${name}="${id}">${label}</button>`).join("")}</div>`;
  const peopleHtml = (list) => (list.length ? `<div class="v51Ch">${list.map((p) => `<span>${p.host ? "🎙 " : ""}${esc(p.name)}</span>`).join("")}</div>` : "");

  // ---- the question of the week --------------------------------------------------------------------------------------------------
  const STATUS = { open: "Идут ответы", closed: "Ответы закрыты", settled: "Итог подведён" };
  const sideHtml = (who, p) => {
    if (p.total && p.rows.length === 2) { const [a, b] = p.rows; return pair(who, { total: p.total, lp: a.pct, rp: 100 - a.pct }, a.label, b.label); }
    return `<div class="v51Sp"><div><span>${who}</span><span>${p.total}</span></div>${p.total ? rowsHtml(p.rows.filter((r) => r.count).slice(0, 8)) : ""}</div>`;
  };
  const questionHtml = (q) => `<section class="v51C"><div class="v51Top"><b>${STATUS[q.status] || ""}</b><span>${answersOf(q.stats.all.total)}</span></div><div class="v51Q">${esc(q.text)}</div>
${q.answer_label ? `<div class="v51Kv">Верный ответ<b>${esc(q.answer_label)}</b></div><div class="v51Kv">Угадали<b>${q.stats.all.right} из ${q.stats.all.total}</b></div>${peopleHtml(q.people)}` : ""}
${sideHtml("Болельщики", q.stats.fans)}${sideHtml("Комментаторы", q.stats.hosts)}${copyBtn(`q${q.id}`, "Скопировать для поста")}
${q.status === "settled" ? "" : `<div class="${q.status === "open" ? "v51Two" : ""}">${q.status === "open" ? `<button type="button" class="v51B" data-v51-close="${q.id}"${off()}>${st.sure ? "Точно закрыть?" : "Закрыть ответы"}</button>` : ""}<button type="button" class="v51B" data-v51-settle="${q.id}">Подвести итог</button></div>`}</section>`;
  function weekHtml() {
    if (!st.week) return waiting();
    const list = st.week.questions, now = list[0] && list[0].status !== "settled" ? list[0] : null, past = list.filter((q) => q !== now);
    return `${now ? questionHtml(now) : ""}<button type="button" class="v51B go" data-v51-new>Новый вопрос</button>${past.length ? `<h3>Прошлые</h3>${past.map((q) => `<button type="button" class="v51R" data-v51-question="${q.id}"><span>${esc(q.text)}<small>${q.answer_label ? `${esc(q.answer_label)}, угадали ${q.stats.all.right} из ${q.stats.all.total}` : `${STATUS[q.status]}, ${answersOf(q.stats.all.total)}`}</small></span><span aria-hidden="true">›</span></button>`).join("")}` : ""}`;
  }
  function newHtml() {
    const d = st.draft, team = d.kind === "team";
    return `<label class="v51F"><b>Вопрос</b><textarea id="v51Text" maxlength="${TEXT_MAX}" data-v51-text>${esc(d.text)}</textarea></label>
<div class="v51F"><b>Ответы</b>${seg("kind", d.kind, [["options", "Свои"], ["team", "Команды НХЛ"]], "s")}${team ? '<p class="v51Nt">Болельщик выберет любую команду НХЛ. Можно добавить до четырёх своих ответов.</p>' : ""}
${d.options.map((o, i) => `<div class="v51O"><input id="v51Opt${i}" type="text" maxlength="${LABEL_MAX}" data-v51-opt="${i}" aria-label="Ответ ${i + 1}" placeholder="Ответ ${i + 1}" value="${esc(o)}">${team || d.options.length > 2 ? `<button type="button" data-v51-drop="${i}" aria-label="Убрать ответ ${i + 1}">✕</button>` : ""}</div>`).join("")}
${d.options.length < most() ? '<button type="button" class="v51B or" data-v51-add>Добавить ответ</button>' : ""}</div>
<button type="button" class="v51B go" data-v51-check${off()}>Посмотреть, как выйдет</button>`;
  }
  function previewHtml() {
    const open = st.week && st.week.questions.find((q) => q.status === "open");
    return `<div class="v51Pre" inert>${window.HOHV37 && window.HOHV37.preview ? window.HOHV37.preview(st.sub.question) : `<div class="v51Q">${esc(st.sub.question.text)}</div>`}</div>
${open ? `<p class="v51Nt">Вопрос «${esc(open.text)}» закроется, ответы на него сохранятся.</p>` : ""}
<button type="button" class="v51B go" data-v51-publish${off()}>${st.busy ? "Публикуем…" : "Опубликовать"}</button><button type="button" class="v51B" data-v51-back>Исправить</button>`;
  }
  function resultHtml() {
    const q = byId(st.sub.id), key = st.sub.answer;
    if (!q) return waiting();
    const count = (p, k) => { const r = p.rows.find((x) => x.key === k); return r ? r.count : 0; }, s = q.stats;
    const kv = (name, p) => `<div class="v51Kv">${name}<b>${count(p, key)} из ${p.total}</b></div>`;
    return `<p class="v51Nt">${esc(q.text)}</p>${q.options.map((o) => `<button type="button" class="v51Ra${o.key === key ? " on" : ""}" aria-pressed="${o.key === key}" data-v51-answer="${esc(o.key)}"><i></i><span>${esc(o.label)}</span><em>${answersOf(count(s.all, o.key))}</em></button>`).join("")}
${key ? `<section class="v51C" style="margin-top:14px">${kv("Угадали", s.all)}${kv("Болельщики", s.fans)}${kv("Комментаторы", s.hosts)}<div class="v51Kv">Каждому угадавшему<b>+${st.week.xp} XP</b></div></section><p class="v51Nt">Отменить итог потом нельзя.</p>` : ""}
<button type="button" class="v51B go" data-v51-finish${key && !st.busy ? "" : " disabled"}>Подвести итог</button>`;
  }

  // ---- the games ------------------------------------------------------------------------------------------------------------------
  const clock = (iso) => new Date(Date.parse(iso) + 3 * 3600000).toISOString().slice(11, 16);
  const ENDING = { OT: "Овертайм", SO: "Буллиты" };
  const statusOf = (g) => (g.status === "final" ? ENDING[g.result.ending] || "Окончен" : g.status === "live" ? "Идёт" : g.status === "void" ? "Отменён" : `Начало в ${clock(g.start)} МСК`);
  const dayOf = (iso) => { const [, m, d] = iso.split("-").map(Number); return `${d} ${MONTHS[m - 1]}`; };
  function gamesHtml() {
    const head = seg("league", st.league, [["nhl", "НХЛ"], ["wjc", "МЧМ"]], "s"), d = st.games;
    if (!d) return head + waiting();
    const line = (g, t, p, n) => `<span class="v51Gt">${pic(g.league, t.code)}<span>${esc(t.name)}</span><em>${g.stats.total ? `${p}%` : ""}</em><b>${n}</b></span>`;
    return `${head}<div class="v51Dt"><button type="button" data-v51-date="${d.prev || ""}" aria-label="День раньше"${d.prev ? "" : " disabled"}>‹</button>${dayOf(d.date)}<button type="button" data-v51-date="${d.next || ""}" aria-label="День позже"${d.next ? "" : " disabled"}>›</button></div>
${d.games.map((g) => `<button type="button" class="v51G${g.league === "wjc" ? " v51W" : ""}" data-v51-game="${g.id}">${line(g, g.left, g.stats.lp, g.result ? g.result.l : "")}${line(g, g.right, g.stats.rp, g.result ? g.result.r : "")}${bar(g.stats.lp, g.stats.rp)}<span class="v51Gs"><span>${g.stats.total} ${plural(g.stats.total, "прогноз", "прогноза", "прогнозов")}</span><span>${statusOf(g)}</span></span></button>`).join("") || '<p class="v51Nt">В этот день матчей нет.</p>'}${d.post ? copyBtn("day", "Скопировать весь день") : ""}`;
  }
  function gameHtml() {
    const g = st.sub.game, s = g.stats;
    return `<section class="v51C${g.league === "wjc" ? " v51W" : ""}"><div class="v51Vs"><div>${pic(g.league, g.left.code)}${esc(g.left.name)}</div><b>${g.result ? `${g.result.l}:${g.result.r}` : ""}<small>${statusOf(g)}</small></b><div>${pic(g.league, g.right.code)}${esc(g.right.name)}</div></div>${pair("Болельщики", s.fans, g.left.name, g.right.name)}${pair("Комментаторы", s.hosts, g.left.name, g.right.name)}</section>
${s.total ? `<section class="v51C"><div class="v51Kv">Популярный счёт<b>${s.popular ? `${s.popular.scores.join(", ")} · ${s.popular.n} ${plural(s.popular.n, "раз", "раза", "раз")}` : "нет"}</b></div>${g.result ? `<div class="v51Kv">Угадали победителя<b>${s.right} из ${s.total}</b></div>${peopleHtml(g.hosts.map((name) => ({ name, host: true })))}<div class="v51Kv">Угадали счёт<b>${s.exact}</b></div>${peopleHtml(g.exact)}` : ""}</section>` : ""}
<div class="v51Tx">${esc(g.post)}</div>${copyBtn("game", "Скопировать", "go")}`;
  }

  // ---- the brackets ----------------------------------------------------------------------------------------------------------------
  function bracketsHtml() {
    const d = st.br;
    if (!d) return waiting();
    const c = d.counts, flag = (r) => pic("wjc", r.code), block = (name, list) => `<section class="v51C v51W"><div class="v51Top"><b>${name}</b></div>${rowsHtml(list.slice(0, 5), flag)}</section>`;
    return `${seg("side", st.side, [["all", `Все ${c.all}`], ["fans", `Болельщики ${c.fans}`], ["hosts", `HOH ${c.hosts}`]], "s f")}
${d.stats.total ? `${block("Чемпион", d.stats.champion)}${block("В финале", d.stats.final)}${block("В полуфинале", d.stats.semi)}${copyBtn("br", "Скопировать сводку")}` : '<p class="v51Nt">Сеток пока нет.</p>'}
<h3>Сетки</h3><input id="v51Find" type="search" data-v51-find aria-label="Имя или ник" placeholder="Имя или ник" value="${esc(st.q)}" style="margin:0 0 8px">
${d.rows.map((r, i) => { const inner = `<span>${esc(r.name)}<small>${r.host ? "HOH" : "болельщик"}${r.score ? ` · ${r.score} ${plural(r.score, "очко", "очка", "очков")}` : ""}</small></span>`; return r.bracket ? `<button type="button" class="v51R" data-v51-bracket="${i}">${inner}${pic("wjc", r.bracket.c)}</button>` : `<div class="v51R">${inner}<span></span></div>`; }).join("") || '<p class="v51Nt">Никого не нашли.</p>'}
${d.locked ? "" : '<p class="v51Nt">Сетки болельщиков откроются с первым матчем.</p>'}${d.found > d.rows.length ? `<p class="v51Nt">Показаны ${d.rows.length} из ${d.found}, найдите нужную по имени.</p>` : ""}`;
  }
  function bracketHtml() {
    const { row, teams } = st.sub, b = row.bracket;
    const line = (k, i) => `<div class="v51St">${pic("wjc", k)}<span>${esc(teams[k] || k)}</span><em>${i || ""}</em></div>`, block = (name, list, num) => `<section class="v51C"><div class="v51Top"><b>${name}</b></div>${list.map((k, i) => line(k, num ? i + 1 : "")).join("")}</section>`;
    return `${block("Чемпион", [b.c])}${block("В финале", b.s)}${block("В полуфинале", b.q)}${block("Третье место", [b.t])}${block("Группа A", b.A, true)}${block("Группа B", b.B, true)}`;
  }

  // ---- what people write (v54), for the full admins only ------------------------------------------------------------------------------
  function feedbackHtml() {
    const d = st.fb, n = d ? d.counts : null;
    const head = seg("fb", st.fbState, [["new", `Новые${n ? ` ${n.new}` : ""}`], ["done", `Разобрано${n ? ` ${n.done}` : ""}`]], "s");
    if (!d) return head + waiting();
    const from = (f) => (f.name ? `${f.name}${f.nick ? `, @${f.nick}` : ""}` : `Гость${f.login_failed ? ", вход не сработал" : ""}${f.contact ? `, ${f.contact}` : ""}`);
    return `${head}${d.items.map((f) => `<section class="v51C"><div class="v51Top"><b>${esc(f.topic)}</b><span>${esc(f.time)}</span></div><div class="v51Fb">${esc(f.text)}</div><p class="v51Nt" style="margin:0">${[from(f), f.screen, f.phone, f.version && `версия ${f.version}`].filter(Boolean).map(esc).join("<br>")}</p>
<button type="button" class="v51B or" data-v51-done="${f.id}"${off()}>${f.done ? "Вернуть в новые" : "Разобрано"}</button></section>`).join("") || `<p class="v51Nt">${d.more ? "На этой странице всё." : st.fbState === "new" ? "Новых сообщений нет." : "Пока ничего."}</p>`}${d.more ? `<button type="button" class="v51B" data-v51-older${off()}>Показать ещё</button>` : ""}`;
  }
  const feedbackDone = (id) => act(async () => {
    const f = st.fb.items.find((x) => x.id === id);
    await H.api(`${FEEDBACK}/done`, { method: "POST", body: JSON.stringify({ id, done: !f.done }) });
    turns.feedback += 1; // a list that is still on its way does not know about it
    if (!st.fb || !st.fb.items.includes(f)) return;
    const k = f.done ? -1 : 1;
    st.fb = { ...st.fb, items: st.fb.items.filter((x) => x !== f), counts: { new: st.fb.counts.new - k, done: st.fb.counts.done + k } };
  });
  const feedbackOlder = () => act(async () => {
    const was = st.fb, d = await H.api(`${FEEDBACK}/list?state=${was.state}&before=${was.items.length ? was.items[was.items.length - 1].id : 0}`);
    if (st.fb === was) st.fb = { ...d, items: was.items.concat(d.items) };
  });

  // ---- the page --------------------------------------------------------------------------------------------------------------------
  const byId = (id) => (st.week ? st.week.questions.find((q) => q.id === id) : null);
  const SUBS = {
    new: () => ["Новый вопрос", newHtml()], preview: () => ["Так увидят болельщики", previewHtml()], result: () => ["Какой ответ верный?", resultHtml()],
    question: () => ["Вопрос недели", byId(st.sub.id) ? questionHtml(byId(st.sub.id)) : waiting()], game: () => [`${esc(st.sub.game.left.name)} — ${esc(st.sub.game.right.name)}`, gameHtml()], bracket: () => [esc(st.sub.row.name), bracketHtml()],
  };
  function pageHtml() {
    const note = st.note ? `<div class="v51Bad" role="alert">${esc(st.note)}</div>` : "";
    const frame = (title, body, back = "Назад") => `<div class="v51In"><button type="button" class="v51Back" data-v51-back>‹ ${back}</button><h2>${title}</h2>${note}${body}</div>`;
    if (st.role === undefined) return frame("Админка", waiting(), "В приложение");
    if (!st.role) return frame("Админка", `<p class="v51Nt">${!st.signed && window.HOHAuth ? window.HOHAuth.needLogin("Войдите через Telegram, чтобы мы узнали, кто вы.") : "Этот раздел только для команды Home of Hockey."}</p>`, "В приложение");
    if (st.sub) { const [title, body] = SUBS[st.sub.kind](); return frame(title, body); }
    return frame("Админка", seg("tab", st.tab, [["week", "Вопрос"], ["games", "Цифры"], ["brackets", "Сетки"], ...(st.role === "admin" ? [["feedback", "Отзывы"]] : [])]) + (st.tab === "feedback" ? feedbackHtml() : st.tab === "week" ? weekHtml() : st.tab === "games" ? gamesHtml() : bracketsHtml()), "В приложение");
  }
  function paint() {
    let page = document.getElementById("v51Page");
    document.documentElement.classList.toggle("v51Open", st.open);
    if (!st.open) { if (page) page.remove(); return; }
    if (!page) {
      page = document.createElement("main");
      page.id = "v51Page";
      document.body.appendChild(page);
      page.addEventListener("input", typed);
    }
    const html = pageHtml();
    if (page.v51Html === html) return;
    // what is being typed keeps its place
    const was = document.activeElement, id = was && page.contains(was) ? was.id : "", at = id ? was.selectionStart : 0, top = page.scrollTop;
    page.innerHTML = html;
    page.v51Html = html;
    page.scrollTop = top;
    const next = id && document.getElementById(id);
    if (next) { next.focus({ preventScroll: true }); try { next.setSelectionRange(at, at); } catch {} }
  }
  function go(sub) {
    st.sub = sub;
    st.note = "";
    st.sure = false;
    paint();
    const page = document.getElementById("v51Page");
    if (page) page.scrollTop = 0;
  }
  let finding = null;
  function typed(e) {
    const t = e.target, d = t.dataset;
    if (d.v51Text !== undefined) st.draft.text = t.value;
    else if (d.v51Opt !== undefined) st.draft.options[Number(d.v51Opt)] = t.value;
    else if (d.v51Find !== undefined) { st.q = t.value; clearTimeout(finding); finding = setTimeout(load, 300); }
  }
  async function who() {
    st.failed = false;
    if (st.asked && Date.now() - st.asked < 60000 && st.role !== undefined) return;
    st.asked = Date.now();
    try { const d = await get("/me"); st.role = d.role || null; st.signed = Boolean(d.signed_in); } catch { st.failed = true; }
  }
  S.open = () => {
    st.open = true;
    st.sub = null;
    st.note = "";
    css();
    paint();
    who().then(() => { if (st.role) load(); else paint(); });
    return true;
  };
  S.close = () => { st.open = false; st.sub = null; paint(); };
  function back() {
    if (!st.sub) S.close();
    else if (st.sub.kind === "preview") go({ kind: "new" });
    else go(null);
  }
  // on window: several older layers stop the event on document before it could reach a listener there
  window.addEventListener("click", (e) => {
    const t = e.target && e.target.closest ? e.target : null;
    if (!t) return;
    if (t.closest("[data-v51-door]")) { e.preventDefault(); e.stopPropagation(); S.open(); return; }
    const el = st.open ? t.closest("#v51Page button") : null;
    if (!el || el.disabled) return;
    const d = el.dataset;
    if (d.hohLogin !== undefined) return; // the sign-in button belongs to the login layer
    e.preventDefault();
    e.stopPropagation();
    if (d.v51Close === undefined) st.sure = false;
    if (d.v51Back !== undefined) back();
    else if (d.v51Retry !== undefined) { if (st.role) load(); else S.open(); }
    else if (d.v51Tab) { st.tab = d.v51Tab; st.note = ""; load(); paint(); }
    else if (d.v51League) { st.league = d.v51League; st.games = null; load(); paint(); }
    else if (d.v51Date) { st.date = d.v51Date; load(); }
    else if (d.v51Fb) { st.fbState = d.v51Fb; st.fb = null; load(); paint(); }
    else if (d.v51Done) feedbackDone(Number(d.v51Done));
    else if (d.v51Older !== undefined) feedbackOlder();
    else if (d.v51Side) { st.side = d.v51Side; st.br = null; load(); paint(); }
    else if (d.v51Game) openGame(Number(d.v51Game));
    else if (d.v51Bracket) go({ kind: "bracket", row: st.br.rows[Number(d.v51Bracket)], teams: st.br.teams });
    else if (d.v51Question) go({ kind: "question", id: Number(d.v51Question) });
    else if (d.v51New !== undefined) { st.draft = st.draft || emptyDraft(); go({ kind: "new" }); }
    else if (d.v51Kind) { const f = st.draft; f.kept = { ...f.kept, [f.kind]: f.options }; f.kind = d.v51Kind; f.options = f.kept[f.kind] || (f.kind === "team" ? [] : ["", ""]); paint(); }
    else if (d.v51Add !== undefined) { st.draft.options.push(""); paint(); const last = document.getElementById(`v51Opt${st.draft.options.length - 1}`); if (last) last.focus(); }
    else if (d.v51Drop) { st.draft.options.splice(Number(d.v51Drop), 1); paint(); }
    else if (d.v51Check !== undefined) act(async (here) => { const sent = snap(), r = await post("/week/check", sent); if (here() && !typedSince(sent)) go({ kind: "preview", question: r.question, sent }); });
    else if (d.v51Publish !== undefined) act(async (here) => { const { sent } = st.sub; setWeek(await post("/week", sent)); if (!typedSince(sent)) st.draft = null; if (here()) go(null); });
    else if (d.v51Close) { if (!st.sure) { st.sure = true; paint(); } else act(async () => { st.sure = false; setWeek(await post("/week/close", { id: Number(d.v51Close) })); }); }
    else if (d.v51Settle) go({ kind: "result", id: Number(d.v51Settle), answer: null });
    else if (d.v51Answer) { st.sub.answer = d.v51Answer; paint(); }
    else if (d.v51Finish !== undefined) act(async (here) => { const { id, answer } = st.sub; setWeek(await post("/week/result", { id, answer })); if (here()) go({ kind: "question", id }); });
    else if (d.v51Copy) { const k = d.v51Copy; copy(k === "day" ? st.games.post : k === "game" ? st.sub.game.post : k === "br" ? st.br.post : byId(Number(k.slice(1))).post, k); }
  }, true);

  // ---- the door in «Профиль» --------------------------------------------------------------------------------------------------------
  const signedIn = () => Boolean((window.Telegram && window.Telegram.WebApp && window.Telegram.WebApp.initData) || (window.HOHAuth && window.HOHAuth.signedIn()));
  function door() {
    const row = document.querySelector("#v42Top [data-v42-spoilers]");
    if (!row || row.parentNode.querySelector("[data-v51-door]")) return;
    if (st.role) { row.insertAdjacentHTML("beforebegin", '<button type="button" class="v42Row" data-v51-door><span><b>Админка</b></span><span aria-hidden="true">›</span></button>'); return; }
    // asked once a minute at most, and only while «Профиль» is on the screen
    if (signedIn() && Date.now() - st.asked > 60000) { st.asked = Date.now(); get("/me").then((d) => { st.role = d.role || null; st.signed = Boolean(d.signed_in); if (st.role) door(); }).catch(() => {}); }
  }
  let pending = null;
  if (typeof MutationObserver === "function" && document.body) {
    new MutationObserver(() => {
      if (pending) return;
      pending = setTimeout(() => { pending = null; door(); }, 80);
    }).observe(document.body, { childList: true, subtree: true });
  }
  door();
}
