// Live Center v44 on the screen: «Сетка МЧМ-2027». A card on «Главное» and «Трибуна» opens a page over the app: the places in the groups,
// the play-off, the picture for a story, the table with the commentators.
// The function is served as text (toString) with its two arguments: RULES = bracketRules() and T = the settings of the tournament
// (telegram-center-v44-bracket-data.js: the teams, the colours, the logo, the sponsor). It must not use anything else from outside.
export function bracketApp(RULES, T) {
  const H = window.HOHV15;
  if (!H || window.HOHV44) return;
  const S = (window.HOHV44 = {});
  const API = "/api/telegram-center-v44";
  const CARDS = "/api/telegram-center-v34/cards?period=bracket";
  const LINK = "https://hoh.winpro.media/app?go=bracket";
  const DRAFT = `hoh-${T.id}-draft`, TEST_FAN = "hoh-test-fan";
  const SHOW_UNTIL = Date.UTC(2027, 0, 12); // the card leaves the app a week after the final
  const FRESH_MS = 60000;
  // view: grp | po | pic | tab · b: the bracket on the screen · d: the answer of the server · other: the bracket of another person
  const st = { open: false, view: "grp", b: null, dirty: false, d: null, at: 0, busy: false, board: null, boardAt: 0, boardBusy: false, other: null, note: "", login: false };
  S.state = st;
  const tg = () => (window.Telegram && window.Telegram.WebApp) || null;
  const inTelegram = () => Boolean(tg() && tg().initData);
  const signedIn = () => inTelegram() || Boolean(window.HOHAuth && window.HOHAuth.signedIn()) || Boolean(st.d && st.d.signed_in);
  const esc = (v) => String(v == null ? "" : v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const word = (n, one, few, many) => { const a = Math.abs(n) % 100, b = a % 10; return a > 10 && a < 20 ? many : b === 1 ? one : b >= 2 && b <= 4 ? few : many; };
  const points = (n) => `${n} ${word(n, "очко", "очка", "очков")}`;
  const dec = (n) => String(n).replace(".", ",");
  const store = {
    get(k) { try { return window.localStorage.getItem(k); } catch { return null; } },
    set(k, v) { try { if (v == null) window.localStorage.removeItem(k); else window.localStorage.setItem(k, v); } catch {} },
  };
  const empty = () => ({ A: [], B: [], q: [], s: [], c: null, t: null });
  const nm = (k) => (T.teams[k] ? T.teams[k].name : "");

  // ---- the flags: drawn here, so the picture may use them too ---------------------------------------------------------------------
  const cross = (bg, a, b) => `<rect width="36" height="24" fill="${bg}"/><path d="M0 12H36M13 0V24" stroke="${a}" stroke-width="6"/>${b ? `<path d="M0 12H36M13 0V24" stroke="${b}" stroke-width="3"/>` : ""}`;
  const star = (x, y, r) => { let p = ""; for (let i = 0; i < 10; i += 1) { const a = -Math.PI / 2 + (i * Math.PI) / 5, q = i % 2 ? r * 0.4 : r; p += `${i ? "L" : "M"}${(x + q * Math.cos(a)).toFixed(2)} ${(y + q * Math.sin(a)).toFixed(2)}`; } return `${p}Z`; };
  let stars = "";
  for (let r = 0; r < 3; r += 1) for (let c = 0; c < 4; c += 1) stars += star(2.5 + c * 3.3, 2.3 + r * 4, 1.3);
  const bands = (a, b, c) => `<rect width="36" height="24" fill="${a}"/><rect y="8" width="36" height="8" fill="${b}"/><rect y="16" width="36" height="8" fill="${c}"/>`;
  const FLAGS = {
    SWE: cross("#1561a8", "#fecc02"), FIN: cross("#fff", "#12387f"), NOR: cross("#ba1830", "#fff", "#0f2a5c"), GER: bands("#111", "#d00", "#ffce00"),
    CZE: '<rect width="36" height="24" fill="#fff"/><rect y="12" width="36" height="12" fill="#d7141a"/><path d="M0 0L18 12L0 24Z" fill="#11457e"/>',
    SVK: `${bands("#fff", "#0b4ea2", "#ee1c25")}<path d="M5 5H17V13C17 17 13 19 11 20C9 19 5 17 5 13Z" fill="#ee1c25" stroke="#fff"/><path d="M11 7V17M8.5 9.5H13.5M7.5 12.5H14.5" stroke="#fff" stroke-width="1.6"/>`,
    LAT: '<rect width="36" height="24" fill="#9d2235"/><rect y="9.6" width="36" height="4.8" fill="#fff"/>',
    SUI: '<rect width="36" height="24" fill="#d52b1e"/><path d="M18 5V19M11 12H25" stroke="#fff" stroke-width="4.5"/>',
    CAN: '<rect width="36" height="24" fill="#fff"/><path d="M0 0H9V24H0ZM27 0H36V24H27Z" fill="#d52b1e"/><path d="M18 4L19.5 7L21.4 6L20.6 10.4L22.8 8.4L23.4 9.8L25.6 9.4L24.8 11.8L25.8 12.5L22 15.6L22.4 17L18.5 16.4V20H17.5V16.4L13.6 17L14 15.6L10.2 12.5L11.2 11.8L10.4 9.4L12.6 9.8L13.2 8.4L15.4 10.4L14.6 6L16.5 7Z" fill="#d52b1e"/>',
    USA: `<rect width="36" height="24" fill="#fff"/><path d="M0 1H36M0 4.7H36M0 8.4H36M0 12.1H36M0 15.8H36M0 19.5H36M0 23.2H36" stroke="#b22234" stroke-width="1.85"/><rect width="15" height="12.8" fill="#3c3b6e"/><path d="${stars}" fill="#fff"/>`,
  };
  const uri = {}, img = {};
  for (const k of Object.keys(T.teams)) uri[k] = `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 36 24" width="360" height="240">${FLAGS[k] || '<rect width="36" height="24" fill="#4a5066"/>'}</svg>`)}`;
  const flag = (k) => `<img class="v44F" src="${uri[k]}" alt="">`;

  function css() {
    if (document.getElementById("v44css")) return;
    const L = T.look, style = document.createElement("style");
    style.id = "v44css";
    style.textContent = `
#v44Card,#v44Page{--m:${L.main};--b:${L.bright};--s:${L.soft};--p:${L.picked};--ice:${L.ice};--iceInk:${L.ice_ink};--card:#151823;--line:#2a2e3d;--mut:#a3a8ba}
#v44Card{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:12px;align-items:center;width:100%;padding:14px 16px;border:0;border-radius:18px;background:var(--m);color:#fff;font:inherit;text-align:left;cursor:pointer}
#v44Card b{display:block;font-size:18px;font-weight:900;line-height:1.2}#v44Card small{display:block;margin-top:3px;font-size:13px!important;font-weight:700;line-height:1.35}
#v44Card em{font-style:normal;font-weight:900;font-size:14px;background:#fff;color:#10121c;border-radius:12px;padding:10px 12px;white-space:nowrap}
#v44Page{position:fixed;inset:0;z-index:70;overflow-y:auto;overscroll-behavior:contain;background:#0b0d14;color:#f7f7fb;font-size:16px;line-height:1.45;-webkit-text-size-adjust:100%}
#v44Page *{box-sizing:border-box;min-width:0}
#v44Page button{font:inherit;color:inherit;cursor:pointer;-webkit-tap-highlight-color:transparent}
#v44Page button:focus-visible,#v44Card:focus-visible{outline:3px solid #fff;outline-offset:2px}
.v44In{max-width:560px;margin:auto;min-height:100%;display:flex;flex-direction:column}
.v44Top{padding:calc(12px + max(env(safe-area-inset-top,0px),var(--tg-safe-area-inset-top,0px)) + var(--tg-content-safe-area-inset-top,0px)) 16px 14px;background:var(--m)}
.v44Top button{min-height:44px;border:0;background:none;padding:0 12px 0 0;font-weight:800!important}
.v44Top h2{margin:0;font-size:26px;line-height:1.1;font-weight:900;color:#fff}.v44Top p{margin:6px 0 0;font-size:14px;font-weight:700;color:#fff}
.v44Top .v44Logo{float:right;max-height:48px;max-width:120px}
.v44Tabs{position:sticky;top:0;z-index:2;display:grid;grid-template-columns:repeat(4,1fr);background:#10131c;border-bottom:1px solid var(--line)}
.v44Tabs button{min-height:48px;border:0;border-bottom:3px solid transparent;background:none;padding:0;font-size:14px!important;font-weight:800!important;color:var(--mut)!important}
.v44Tabs button.on{color:#fff!important;border-color:var(--b)}
.v44Body{flex:1;padding:14px 14px calc(28px + env(safe-area-inset-bottom,0px))}
#v44Page h3{margin:14px 0 4px;font-size:18px;line-height:1.25;font-weight:900;color:#f7f7fb}#v44Page h3:first-child{margin-top:2px}
.v44N{margin:0 0 10px;color:var(--mut);font-size:14px}
.v44G{background:var(--card);border-radius:18px;padding:10px 12px;margin-bottom:12px}
.v44GH{min-height:44px;display:flex;justify-content:space-between;align-items:center}.v44GH h3{margin:0!important}
.v44GH button{border:0;background:none;color:var(--s)!important;font-weight:800!important;min-height:44px;padding:0 4px}
.v44R{display:grid;grid-template-columns:32px 34px minmax(0,1fr) auto;gap:10px;align-items:center;width:100%;min-height:48px;border:0;border-top:1px solid var(--line);background:none;text-align:left;font-weight:700!important;padding:0}
.v44R i{font-style:normal;width:30px;height:30px;border-radius:50%;display:grid;place-items:center;border:2px dashed #59607a;font-weight:900;font-size:15px}
.v44R.on i{border:0;background:var(--m)}.v44R.last i{background:#4a5066}
.v44R small{color:var(--mut);font-size:13px;font-weight:700}
.v44F{width:34px;height:23px;border-radius:4px;display:block;flex:none}
.v44P{display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-bottom:8px}
.v44P>*{display:flex;align-items:center;gap:8px;min-height:52px;border-radius:14px;border:2px solid var(--line);background:var(--card);padding:6px 10px;font-weight:800!important;font-size:15px!important;text-align:left;color:#f7f7fb}
.v44P>span.q{color:#8a90a5;border-style:dashed}.v44P>.on{border-color:var(--b);background:var(--p)}.v44P>.off{opacity:.5}
.v44Hit{color:#6fe3a1!important}.v44Miss{color:#ff9d92!important}
.v44P em{margin-left:auto;font-style:normal;font-size:13px}
.v44C{display:grid;justify-items:center;gap:6px;background:var(--ice);color:var(--iceInk);border-radius:18px;padding:16px;margin:10px 0;font-weight:900;font-size:22px}
.v44C img{width:96px;height:64px;border-radius:8px}
.v44Go{display:block;width:100%;min-height:54px;border:0;border-radius:16px;background:var(--m);font-weight:900!important;margin-top:8px;color:#fff!important}
.v44Go[disabled]{background:#333848;color:#c3c7d6!important;cursor:default}.v44Go.alt{background:#262b3a}
.v44Msg{margin:10px 0;padding:12px 14px;border-radius:14px;background:#262b3a;font-size:14px;font-weight:700}
#v44Page canvas{width:100%;height:auto;display:block;border-radius:18px}
.v44V{display:grid;grid-template-columns:1fr 1fr;border-radius:18px;overflow:hidden;margin-bottom:12px;font-weight:700;font-size:14px}
.v44V div{padding:14px;background:var(--m)}.v44V div+div{background:var(--ice);color:var(--iceInk)}.v44V b{display:block;font-size:38px;line-height:1.15;font-weight:900}
.v44L{display:grid;grid-template-columns:30px minmax(0,1fr) 34px 40px;gap:8px;align-items:center;width:100%;min-height:50px;border:0;border-top:1px solid var(--line);background:none;text-align:left;font-weight:700!important;font-size:15px!important;padding:0}
.v44Pre .v44L{grid-template-columns:minmax(0,1fr) 34px 20px}.v44L>span{overflow-wrap:anywhere}.v44L b{text-align:right;font-size:18px;font-weight:900}.v44L.me{background:#1f2433;border-radius:10px;padding:0 6px}
.v44L mark{background:var(--ice);color:var(--iceInk);border-radius:6px;padding:2px 6px;font-size:12px;font-weight:800}
.v44S{display:grid;gap:2px;background:var(--card);border-radius:18px;padding:12px 14px;margin-bottom:12px}
.v44S div{display:flex;justify-content:space-between;gap:10px;font-size:15px;font-weight:700}.v44S div:first-child{font-size:22px;font-weight:900;margin-bottom:4px}
.v44T{border:2px dashed #ffd24a;border-radius:14px;padding:10px 12px;margin-bottom:12px;font-size:14px;font-weight:700}
.v44T button{min-height:44px;border:0;border-radius:10px;background:#ffd24a;color:#171100!important;font-weight:800!important;padding:0 12px;margin:8px 6px 0 0}
.v44Sp{display:flex;gap:10px;align-items:center;justify-content:center;margin-top:16px;color:var(--mut);font-size:13px}.v44Sp img{max-height:28px}
html.v44Open,html.v44Open body{overflow:hidden!important}
`;
    document.head.appendChild(style);
  }

  // ---- the server ---------------------------------------------------------------------------------------------------------------
  function api(path, opts = {}) {
    const headers = { ...(opts.headers || {}) };
    if (st.testFan) headers["X-HOH-Test-Fan"] = st.testFan;
    return H.api(API + path, { ...opts, headers });
  }
  function take(d) {
    st.d = d;
    st.at = Date.now();
    if (d.my && !st.dirty) st.b = { ...empty(), ...d.my.bracket };
    if (d.locked) { st.dirty = false; st.b = d.my ? { ...empty(), ...d.my.bracket } : empty(); }
  }
  async function load() {
    if (st.busy) return;
    st.busy = true;
    try {
      let d = await api("/bracket");
      if (d.test && !d.signed_in) {
        // the test copy has no sign-in: this browser becomes a fan with a number of its own
        st.testFan = store.get(TEST_FAN) || String(100000 + Math.floor(Math.random() * 900000));
        store.set(TEST_FAN, st.testFan);
        d = await api("/bracket");
      }
      take(d);
    } catch { st.at = Date.now(); } finally { st.busy = false; paint(); }
  }
  async function loadBoard() {
    if (st.boardBusy) return;
    st.boardBusy = true;
    try { st.board = await api("/board"); } catch {} finally { st.boardAt = Date.now(); st.boardBusy = false; paint(); }
  }
  const ERRORS = { bracket_closed: "Турнир уже начался, сетки закрыты.", invalid_bracket: "Сетка заполнена не до конца. Проверьте группы и плей-офф." };
  async function save() {
    if (st.saving) return;
    if (!signedIn()) { st.login = true; paint(); return; }
    st.saving = true;
    st.note = "";
    paint();
    try {
      const d = await api("/bracket", { method: "POST", body: JSON.stringify({ bracket: st.b }) });
      st.dirty = false;
      st.login = false;
      store.set(DRAFT, null);
      take(d);
      st.boardAt = 0;
      go("pic");
    } catch (error) {
      const code = String((error && error.message) || "");
      // a sign-in the server does not accept any more must not start the saving again and again
      const refused = /telegram|guest|HTTP 401/.test(code);
      st.note = ERRORS[code] || (refused ? "Вход устарел. Закройте приложение и откройте его снова, сетка на экране не пропадёт." : "Не получилось сохранить. Проверьте связь и попробуйте ещё раз, сетка на экране не пропала.");
      if (code === "bracket_closed") { st.dirty = false; load(); }
    } finally { st.saving = false; paint(); }
  }

  // ---- the bracket on the screen ------------------------------------------------------------------------------------------------
  const locked = () => Boolean(st.d && st.d.locked);
  const shown = () => (st.other ? st.other.bracket : st.b) || empty();
  const truth = () => (st.other ? st.other.truth : st.d && st.d.truth) || null;
  const readOnly = () => Boolean(st.other) || locked();
  // ✓ / ✕ of a pick once its game is played
  function mark(team, list, count) {
    const t = truth();
    if (!t || !list) return "";
    if (list.includes(team)) return '<em class="v44Hit" aria-label="угадано">✓</em>';
    return list.length >= count || (t.out || []).includes(team) ? '<em class="v44Miss" aria-label="не угадано">✕</em>' : "";
  }
  function pairs(list, picks, kind, right, count) {
    return list.map((p, i) => `<div class="v44P">${p.map((k) => {
      if (!k) return '<span class="q">?</span>';
      const on = picks[i] === k, cls = picks[i] ? (on ? "on" : "off") : "";
      const inner = `${flag(k)}<span>${esc(nm(k))}</span>${on ? mark(k, right, count) : ""}`;
      return readOnly() ? `<span class="${cls}">${inner}</span>` : `<button type="button" data-v44-pick="${kind}" data-i="${i}" data-t="${k}" aria-pressed="${on}" class="${cls}">${inner}</button>`;
    }).join("")}</div>`).join("");
  }
  function group(g) {
    const order = shown()[g], t = truth(), real = t && t.places[g];
    const rows = [...order, ...RULES.groupOf(T.teams, g).filter((k) => !order.includes(k))];
    return `<div class="v44G"><div class="v44GH"><h3>Группа ${g}</h3>${readOnly() || !order.length ? "" : `<button type="button" data-v44-reset="${g}">Сбросить</button>`}</div>${rows.map((k) => {
      const i = order.indexOf(k);
      const note = i < 0 ? "" : real ? (real[i] === k ? '<small class="v44Hit">✓ угадано</small>' : `<small>на деле ${real.indexOf(k) + 1}-е</small>`) : `<small>${i < 4 ? "в плей-офф" : "5-е место"}</small>`;
      const inner = `<i>${i < 0 ? "" : i + 1}</i>${flag(k)}<span>${esc(nm(k))}</span>${note}`;
      const cls = `v44R${i < 0 ? "" : i < 4 ? " on" : " on last"}`;
      return readOnly() ? `<div class="${cls}">${inner}</div>` : `<button type="button" class="${cls}" data-v44-g="${g}" data-t="${k}">${inner}</button>`;
    }).join("")}</div>`;
  }
  function scoreHtml(s) {
    if (!s || !truth() || !truth().played) return "";
    return `<div class="v44S"><div><span>${st.other ? "Очки" : "Мои очки"}</span><span>${s.total} из 100</span></div>${s.parts.map((p) => `<div><span>${esc(p.label)}: ${p.hits} из ${p.of}</span><span>+${p.points}</span></div>`).join("")}</div>`;
  }
  const score = () => (st.other ? st.other.score : st.d && st.d.my && !st.dirty ? st.d.my.score : null);
  function groupsHtml(v) {
    return `${readOnly() ? "" : '<p class="v44N">Нажимайте сборные в том порядке, как они займут места.</p>'}${group("A")}${group("B")}`
      + `<button type="button" class="v44Go" data-v44-view="po"${v.full ? "" : " disabled"}>${v.full ? "К плей-офф" : "Расставьте все места"}</button>`;
  }
  function playoffHtml(v) {
    const t = truth();
    if (!v.full) return '<p class="v44N">Сначала расставьте места в обеих группах: из них соберутся пары.</p><button type="button" class="v44Go" data-v44-view="grp">К группам</button>';
    const one = (x) => (t && x ? [x] : t ? [] : null);
    let html = `<h3>Четвертьфиналы</h3><p class="v44N">${readOnly() ? "Кто выходит в полуфинал" : "Выберите, кто пройдёт дальше"}</p>${pairs(v.qf, v.qw, "q", t && t.semis, 4)}`
      + `<h3>Полуфиналы</h3><p class="v44N">Лучшая по местам в группах сборная играет с худшей, так решает ИИХФ</p>${pairs(v.sf, v.sw, "s", t && t.finalists, 2)}`
      + `<h3>Матч за 3-е место</h3>${pairs([v.bronze], [v.third], "t", one(t && t.third), 1)}<h3>Финал</h3><p class="v44N">${esc(T.final_ru)}</p>${pairs([v.final], [v.champion], "c", one(t && t.champion), 1)}`;
    if (v.champion) html += `<div class="v44C"><img src="${uri[v.champion]}" alt=""><span>${esc(nm(v.champion))} — чемпион</span></div>`;
    if (readOnly()) return html;
    if (st.login) html += `<div class="v44Msg">${window.HOHAuth ? window.HOHAuth.needLogin("Сетка готова. Войдите через Telegram, чтобы сохранить её и попасть в таблицу.") : "Откройте приложение в Telegram, чтобы сохранить сетку."}</div>`;
    if (st.note) html += `<div class="v44Msg" role="alert">${esc(st.note)}</div>`;
    const ready = v.done === v.total, saved = st.d && st.d.my && !st.dirty;
    return `${html}<button type="button" class="v44Go" data-v44-save${ready && !saved && !st.saving ? "" : " disabled"}>${st.saving ? "Сохраняем…" : saved ? "Сетка сохранена ✓" : ready ? "Сохранить сетку" : `Осталось выбрать: ${v.total - v.done}`}</button>`;
  }
  function pictureHtml() {
    if (!st.d || !st.d.my) return `<p class="v44N">${locked() ? "Турнир уже идёт, а вашей сетки нет. Посмотрите, как справляются комментаторы." : "Заполните и сохраните сетку, и здесь появится картинка для сторис."}</p><button type="button" class="v44Go" data-v44-view="${locked() ? "tab" : "grp"}">${locked() ? "К таблице" : "Заполнить"}</button>`;
    const story = tg() && typeof tg().shareToStory === "function" && inTelegram();
    return `<canvas id="v44Pic" width="1080" height="1920" aria-label="Картинка с моей сеткой"></canvas>${st.note ? `<div class="v44Msg" role="status">${esc(st.note)}</div>` : ""}`
      + `${story ? '<button type="button" class="v44Go" data-v44-share="story">В сторис</button>' : ""}<button type="button" class="v44Go${story ? " alt" : ""}" data-v44-share="file">${story ? "Сохранить картинку" : "Поделиться картинкой"}</button>`
      + (st.dirty ? '<p class="v44N" style="margin-top:10px">Вы изменили сетку, но не сохранили. На картинке прежняя.</p>' : "");
  }
  function boardHtml() {
    const b = st.board;
    if (!b) return `<p class="v44N">${st.boardAt ? "Таблица не загрузилась. Откройте её ещё раз чуть позже." : "Загружаем таблицу…"}</p>`;
    const side = (s, name) => `<div>${name}<b>${b.started ? (s.average == null ? "—" : dec(s.average)) : s.players}</b>${b.started ? "очков в среднем" : word(s.players, "сетка", "сетки", "сеток")}</div>`;
    const line = (r) => {
      const inner = `${b.started ? `<span>${r.rank || ""}</span>` : ""}<span>${esc(r.name)}${r.me ? " (вы)" : ""}${r.host && b.started ? " <mark>HOH</mark>" : ""}</span>${r.champion ? flag(r.champion) : "<span></span>"}<b>${b.started ? r.score : r.id ? "›" : ""}</b>`;
      return r.id ? `<button type="button" class="v44L${r.me ? " me" : ""}" data-v44-one="${esc(r.id)}">${inner}</button>` : `<div class="v44L${r.me ? " me" : ""}">${inner}</div>`;
    };
    let html = `${b.test && !(st.d && st.d.test) ? '<div class="v44T">Результаты выдуманные: это проверка подсчёта.</div>' : ""}<div class="v44V">${side(b.fans, "Болельщики")}${side(b.hosts_side, "Комментаторы")}</div>`;
    if (!b.started) {
      html += `<h3>Сетки комментаторов</h3>${b.hosts.length ? `<p class="v44N">Флаг показывает, кого выбрали чемпионом. Нажмите, чтобы увидеть всю сетку.</p><div class="v44Pre">${b.hosts.map(line).join("")}</div>` : '<p class="v44N">Комментаторы ещё заполняют свои сетки. Загляните позже.</p>'}`;
      return `${html}<p class="v44N" style="margin-top:14px">Сетки болельщиков откроются с первым матчем, ${esc(T.closes_ru)}.</p>`;
    }
    html += `<p class="v44N">Сыграно матчей: ${b.played} из ${b.total}${b.my_rank ? ` · ваше место: ${b.my_rank}` : ""}. Флаг показывает, кого выбрали чемпионом.</p>`;
    return html + (b.rows.length ? b.rows.map(line).join("") : '<p class="v44N">Сеток пока нет.</p>');
  }
  function testHtml() {
    if (!st.d || !st.d.test || st.other || st.view !== "tab") return "";
    return `<div class="v44T">Тестовая версия: результаты матчей здесь выдуманные. Нажмите, чтобы проверить подсчёт.<br>${[["groups", "Сыграть группы"], ["all", "Сыграть всё"], ["clear", "Стереть результаты"], ["host", "Я комментатор: вкл/выкл"]].map(([k, l]) => `<button type="button" data-v44-test="${k}">${l}</button>`).join("")}</div>`;
  }
  function pageHtml() {
    const v = RULES.view(shown(), T.teams), L = T.look;
    const views = st.other ? [["grp", "Группы"], ["po", "Плей-офф"]] : [["grp", "Группы"], ["po", "Плей-офф"], ["pic", "Картинка"], ["tab", "Таблица"]];
    const sub = st.other ? (st.other.host ? "Комментатор Home of Hockey" : "Сетка болельщика")
      : locked() ? (st.d.my ? `${points(st.d.my.score.total)}${st.d.my.rank ? ` · место ${st.d.my.rank}` : ""}` : "Турнир начался, сетки закрыты")
        : st.d && st.d.my && !st.dirty ? `Сохранено · меняйте до ${T.closes_ru}` : `Заполнено ${v.done} из ${v.total} · до ${T.closes_ru}`;
    let body = "";
    if (!st.d && !st.at) body = '<p class="v44N">Загружаем…</p>';
    else if (!st.d) body = '<p class="v44N">Не получилось загрузить сетку. Проверьте связь.</p><button type="button" class="v44Go" data-v44-retry>Повторить</button>';
    else if (st.view === "pic") body = pictureHtml();
    else if (st.view === "tab") body = boardHtml();
    else if (locked() && !st.other && !st.d.my) body = '<p class="v44N">Вы не заполнили сетку до начала турнира. В таблице видно, как справляются болельщики и комментаторы.</p><button type="button" class="v44Go" data-v44-view="tab">К таблице</button>';
    else body = scoreHtml(score()) + (st.view === "grp" ? groupsHtml(v) : playoffHtml(v));
    const sp = L.sponsor;
    return `<div class="v44In"><div class="v44Top">${L.logo ? `<img class="v44Logo" src="${esc(L.logo)}" alt="">` : ""}<button type="button" data-v44-close>‹ ${st.other ? "К таблице" : "Назад"}</button><h2>${esc(st.other ? st.other.name : T.title)}</h2><p>${esc(sub)}</p></div>`
      + `<div class="v44Tabs" style="grid-template-columns:repeat(${views.length},1fr)">${views.map(([k, l]) => `<button type="button" data-v44-view="${k}" class="${st.view === k ? "on" : ""}"${st.view === k ? ' aria-current="page"' : ""}>${l}</button>`).join("")}</div>`
      + `<div class="v44Body">${testHtml()}${body}${sp ? `<div class="v44Sp">${sp.logo ? `<img src="${esc(sp.logo)}" alt="">` : ""}<span>${esc(sp.label)}</span></div>` : ""}</div></div>`;
  }

  // ---- the picture ----------------------------------------------------------------------------------------------------------------
  const pictures = () => Promise.all(Object.keys(uri).map((k) => (img[k] ? null : new Promise((done) => {
    const x = new Image();
    x.onload = () => { img[k] = x; done(); };
    x.onerror = () => done();
    x.src = uri[k];
  }))));
  function draw(canvas, bracket, total) {
    const x = canvas && canvas.getContext && canvas.getContext("2d");
    if (!x) return false;
    const v = RULES.view(bracket, T.teams), L = T.look, W = 1080, mid = W / 2;
    canvas.width = W;
    canvas.height = 1920;
    const f = (weight, size) => { x.font = `${weight} ${size}px Inter, "Segoe UI", Arial, sans-serif`; };
    const t = (s, a, b, color = "#fff", align = "left") => { x.fillStyle = color; x.textAlign = align; x.fillText(s, a, b); };
    const box = (a, b, w, h, r) => { x.beginPath(); if (x.roundRect) x.roundRect(a, b, w, h, r); else x.rect(a, b, w, h); };
    const fl = (k, a, b, w) => { x.save(); box(a, b, w, (w * 2) / 3, w * 0.07); x.clip(); if (img[k]) x.drawImage(img[k], a, b, w, (w * 2) / 3); else { x.fillStyle = "#2a2e3d"; x.fillRect(a, b, w, (w * 2) / 3); } x.restore(); };
    x.fillStyle = "#0b0d14"; x.fillRect(0, 0, W, 1920);
    x.fillStyle = L.main; x.fillRect(0, 0, W, 700);
    x.strokeStyle = "rgba(255,255,255,.22)"; x.lineWidth = 8;
    x.beginPath(); x.arc(mid, 400, 290, 0, Math.PI * 2); x.stroke();
    x.beginPath(); x.moveTo(0, 400); x.lineTo(W, 400); x.stroke();
    f(800, 40); t("HOME OF HOCKEY", 60, 96); t(T.short, W - 60, 96, "#fff", "right");
    f(900, 66); t("Мой чемпион", mid, 215, "#fff", "center");
    fl(v.champion, mid - 180, 270, 360);
    f(900, 104); t(nm(v.champion), mid, 630, "#fff", "center");
    const cell = (k, a, b, on) => { x.fillStyle = on ? L.picked : "#151823"; box(a, b, 470, 92, 18); x.fill(); fl(k, a + 18, b + 22, 72); f(800, 36); t(nm(k), a + 108, b + 59); };
    f(900, 44); t("Финал", 60, 790);
    cell(v.final[0], 60, 815, v.final[0] === v.champion); cell(v.final[1], 550, 815, v.final[1] === v.champion);
    f(900, 44); t("3-е место", 60, 985); cell(v.third, 60, 1010, false);
    f(900, 44); t("Полуфиналисты", 550, 985); v.qw.forEach((k, i) => fl(k, 550 + i * 120, 1022, 104));
    [["A", 60], ["B", 550]].forEach(([g, a]) => {
      f(900, 44); t(`Группа ${g}`, a, 1190);
      bracket[g].forEach((k, i) => { const y = 1262 + i * 90; f(900, 38); t(String(i + 1), a, y + 4, i < 4 ? L.soft : "#8a90a5"); fl(k, a + 46, y - 34, 66); f(700, 38); t(nm(k), a + 130, y + 4, i < 4 ? "#fff" : "#a3a8ba"); });
    });
    x.fillStyle = L.ice; x.fillRect(0, 1740, W, 180);
    f(900, 50); t(total == null ? "Обыграй меня в приложении HOH" : `У меня ${points(total)} из 100`, mid, 1820, L.ice_ink, "center");
    f(700, 36); t(total == null ? `до ${T.closes_ru}` : "Приложение Home of Hockey", mid, 1876, L.ice_ink, "center");
    return true;
  }
  S.draw = draw;
  async function drawPicture() {
    const canvas = document.getElementById("v44Pic"), my = st.d && st.d.my;
    if (!canvas || !my) return;
    await pictures();
    try { if (document.fonts && document.fonts.load) await document.fonts.load('900 50px Inter', "Мой чемпион"); } catch {}
    const played = st.d.truth && st.d.truth.played;
    draw(canvas, my.bracket, played ? my.score.total : null);
  }
  async function share(kind) {
    st.note = "Готовим картинку…";
    paint();
    const name = `hoh-${T.id}.png`;
    try {
      await drawPicture();
      const canvas = document.getElementById("v44Pic");
      const blob = await new Promise((done) => canvas.toBlob(done, "image/png"));
      if (!blob) throw new Error("no_picture");
      if (inTelegram()) {
        const res = await fetch(CARDS, { method: "POST", headers: { "Content-Type": "image/png", "X-Telegram-Init-Data": tg().initData }, body: blob });
        const d = await res.json().catch(() => ({}));
        if (!res.ok || !d.url) throw new Error(d.error || "upload");
        if (kind === "story") tg().shareToStory(d.url, { text: `Моя сетка ${T.short}. Обыграй меня: ${LINK}`, widget_link: { url: LINK, name: "HOH" } });
        else if (typeof tg().downloadFile === "function") tg().downloadFile({ url: d.url, file_name: name });
        else tg().openLink(d.url);
      } else {
        const file = typeof File === "function" ? new File([blob], name, { type: "image/png" }) : null;
        if (file && navigator.canShare && navigator.canShare({ files: [file] })) await navigator.share({ files: [file], text: `Моя сетка ${T.short}. Обыграй меня: ${LINK}` });
        else {
          const a = document.createElement("a");
          a.href = URL.createObjectURL(blob);
          a.download = name;
          a.click();
          setTimeout(() => URL.revokeObjectURL(a.href), 10000);
        }
      }
      st.note = "";
    } catch (error) {
      st.note = error && error.name === "AbortError" ? "" : "Не получилось. Попробуйте ещё раз или сделайте снимок экрана.";
    }
    paint();
  }

  // ---- the page and the card -------------------------------------------------------------------------------------------------------
  function go(view) {
    st.view = view;
    st.note = "";
    const page = document.getElementById("v44Page");
    if (page) page.scrollTop = 0;
    if (view === "tab" && Date.now() - st.boardAt > 15000) loadBoard();
  }
  function open() {
    st.open = true;
    st.other = null;
    st.view = locked() ? "tab" : "grp";
    if (!st.b) {
      let draft = null;
      try { draft = JSON.parse(store.get(DRAFT) || "null"); } catch {}
      const known = (list) => (Array.isArray(list) ? list.filter((k) => T.teams[k]) : []);
      st.b = draft ? { A: known(draft.A), B: known(draft.B), q: known(draft.q), s: known(draft.s), c: draft.c || null, t: draft.t || null } : empty();
      st.dirty = Boolean(draft);
    }
    const stale = Date.now() - st.at > 15000;
    if (st.d) take(st.d);
    if (!st.busy && stale) load();
    if (st.view === "tab") loadBoard();
    paint();
    return true;
  }
  function close() {
    if (st.other) { st.other = null; go("tab"); paint(); return; }
    st.open = false;
    paint();
  }
  S.open = open;
  S.close = close;
  function cardHtml() {
    const d = st.d, v = st.b ? RULES.view(st.b, T.teams) : null;
    let text = `Угадайте чемпиона и обыграйте комментаторов. До ${T.closes_ru}`, act = "Заполнить";
    if (d && d.locked) { text = d.my ? `${points(d.my.score.total)}${d.my.rank ? ` · место ${d.my.rank}` : ""}` : "Болельщики против комментаторов"; act = "Смотреть"; }
    else if (d && d.my && !st.dirty) { text = `Ваш чемпион: ${nm(d.my.bracket.c)}. Менять можно до ${T.closes_ru}`; act = "Открыть"; }
    else if (v && v.done) { text = `Заполнено ${v.done} из ${v.total}. До ${T.closes_ru}`; act = "Продолжить"; }
    return `<span><b>${esc(T.title)}</b><small>${esc(text)}</small></span><em>${act}</em>`;
  }
  function paintCard() {
    const bar = document.getElementById("v42Bar"), tab = document.documentElement.dataset.v42Tab;
    let card = document.getElementById("v44Card");
    const want = bar && Date.now() < SHOW_UNTIL && (tab === "home" || tab === "game");
    if (!want) { if (card) card.remove(); return; }
    if (!st.busy && (!st.at || (!st.open && Date.now() - st.at > FRESH_MS))) load();
    const html = cardHtml();
    if (!card) {
      card = document.createElement("button");
      card.type = "button";
      card.id = "v44Card";
      bar.before(card);
    }
    if (card.dataset.html !== html) { card.innerHTML = html; card.dataset.html = html; }
  }
  function paint() {
    paintCard();
    let page = document.getElementById("v44Page");
    document.documentElement.classList.toggle("v44Open", st.open);
    if (!st.open) { if (page) page.remove(); return; }
    if (!page) {
      page = document.createElement("div");
      page.id = "v44Page";
      page.setAttribute("role", "dialog");
      page.setAttribute("aria-label", T.title);
      document.body.appendChild(page);
    }
    const html = pageHtml();
    if (page.v44Html === html) return;
    const top = page.scrollTop;
    page.innerHTML = html;
    page.v44Html = html;
    page.scrollTop = top;
    if (st.view === "pic" && !st.other) drawPicture();
  }
  S.paint = paint;
  function edited() {
    st.dirty = true;
    st.note = "";
    store.set(DRAFT, JSON.stringify(st.b));
    paint();
  }
  // on window: several older layers stop the event on document before it could reach a listener there
  window.addEventListener("click", (e) => {
    const el = e.target && e.target.closest ? e.target.closest("#v44Card,#v44Page button") : null;
    if (!el || el.disabled) return;
    const d = el.dataset;
    if (el.id === "v44Card") { e.preventDefault(); e.stopPropagation(); open(); return; }
    if (d.hohLogin !== undefined) return; // the sign-in button belongs to the login layer
    e.preventDefault();
    e.stopPropagation();
    if (d.v44Close !== undefined) close();
    else if (d.v44View) { go(d.v44View); paint(); }
    else if (d.v44Retry !== undefined) load();
    else if (d.v44Save !== undefined) save();
    else if (d.v44Share) share(d.v44Share);
    else if (d.v44One) {
      api(`/brackets/${encodeURIComponent(d.v44One)}`).then((r) => { st.other = r; go("po"); paint(); }).catch(() => { st.boardAt = 0; loadBoard(); });
    } else if (d.v44Test) {
      api("/test", { method: "POST", body: JSON.stringify({ action: d.v44Test }) }).then((r) => { take(r); loadBoard(); paint(); }).catch(() => {});
    } else if (readOnly()) return;
    else if (d.v44Reset) { st.b[d.v44Reset] = []; edited(); }
    else if (d.v44G) {
      const order = st.b[d.v44G], i = order.indexOf(d.t), all = RULES.groupOf(T.teams, d.v44G);
      if (i >= 0) order.splice(i, 1);
      else {
        order.push(d.t);
        if (order.length === all.length - 1) order.push(all.find((k) => !order.includes(k))); // the last place fills itself
      }
      edited();
    } else if (d.v44Pick) {
      const v = RULES.view(st.b, T.teams), kind = d.v44Pick;
      if (kind === "q" || kind === "s") st.b[kind] = st.b[kind].filter((k) => !(kind === "q" ? v.qf : v.sf)[Number(d.i)].includes(k)).concat(d.t);
      else st.b[kind] = d.t;
      edited();
    }
  }, true);

  css();
  let pending = null;
  if (typeof MutationObserver === "function" && document.body) {
    new MutationObserver(() => { if (!pending) pending = setTimeout(() => { pending = null; paintCard(); }, 120); }).observe(document.body, { childList: true, subtree: true });
  }
  // signed in while the page waits for it: the bracket is saved by itself
  setInterval(() => { if (st.open && st.login && signedIn()) { st.login = false; save(); } }, 1500);
  paint();
}
