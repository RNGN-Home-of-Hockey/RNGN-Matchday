// Live Center v56 on the screen: «Главное» starts with hockey (the owner, 2026-12-28: «вот как ты нарисовал главную страницу, это хорошо»).
//   evening: the game on air → «Кто победит?» → two tiles, НХЛ and МЧМ → the bracket of МЧМ → the goals → «Вчера в НХЛ» → everything else
//            a game of МЧМ on air has the same card; when both are on, МЧМ is the big one (one game at a time, ten days a year) and the НХЛ
//            stands under it in a short card
//   morning (5:00–15:00 on the clock of the phone, nothing on air): the goals of the night → «Вчера в НХЛ» → the tiles → the bracket → «Прогнозы на вечер» → everything else
// «Вчера в НХЛ» is one block for the eye: the days, the scores and the Russians of v27 stay three sections, only the frame is common
// The blocks of the other layers are not removed, they stand lower. Two things go: the match of the day of v27 (these cards take its place;
// it stays when there is no game to show) and the request of v39 to sign in: a guest is asked after a tap on a team (v29).
// The function is served as text (toString), so it must not use anything from outside itself.
export function homeOrderApp() {
  const H = window.HOHV15;
  if (!H || window.HOHV56) return;
  const S = (window.HOHV56 = {});
  const HOUR = 3600000, FRESH_MS = 60000, WJC_GAME_MS = 3.5 * HOUR, LIVES = "https://vkvideo.ru/@nhl_home_of_hockey/lives";
  const st = (S.state = { slate: null, wjc: null, at: 0, busy: false });
  const esc = (v) => String(v == null ? "" : v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const noSpoilers = () => typeof window.HOHNoSpoilers === "function" && window.HOHNoSpoilers() === true;
  const data = () => (window.HOHV27 && window.HOHV27.state && window.HOHV27.state.data) || null;
  const codeOf = (g) => String(g.state || g.game_state || "").toUpperCase();
  const startOf = (g) => g.start || g.scheduled_start_utc;
  const isLive = (g) => /^(LIVE|CRIT)$/.test(codeOf(g));

  // «Рейнджерс», «Сент-Луис»: the city is enough, only New York has two teams
  const short = (S.short = (t) => {
    const w = String((t && (t.name_ru || t.tri)) || "").split(" ");
    return /^Нью-Йорк$/.test(w[0]) && w[1] ? w[1] : w[0];
  });
  const pad2 = (n) => String(n).padStart(2, "0");
  const dayNo = (d) => Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000);
  // the day in words: a game after midnight belongs to the night before it
  function dayWord(iso, night) {
    const d = new Date(iso), diff = dayNo(d) - dayNo(new Date()), late = d.getHours() < 8;
    if (night && ((diff === 1 && late) || (diff === 0 && (late || d.getHours() >= 18)))) return "сегодня ночью";
    if (diff === 1 && late) return "ночью";
    return diff === 0 ? "сегодня" : diff === 1 ? "завтра" : `${d.getDate()} ${["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"][d.getMonth()]}`;
  }
  const clock = (iso) => { const d = new Date(iso); return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`; };
  const plural = (n, a, b, c) => (n % 10 === 1 && n % 100 !== 11 ? a : [2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100) ? b : c);

  // ---- which games -------------------------------------------------------------------------------------------------------------
  function games() {
    const d = data() || {}, now = Date.now(), f = d.featured || null, all = d.games || [], slate = (st.slate && st.slate.games) || [];
    const live = all.filter(isLive);
    if (f && isLive(f)) { const i = live.findIndex((g) => Number(g.game_pk) === Number(f.game_pk)); if (i >= 0) live.splice(i, 1); live.unshift(f); }
    const waits = (g) => g && /^(FUT|PRE)$/.test(codeOf(g)) && Date.parse(startOf(g)) > now;
    return { live, ask: waits(f) ? f : slate.find(waits) || all.find(waits) || null, slate };
  }
  // МЧМ: nobody gives us a live score. A game is on from its start until the result, the end of the stream (broadcast.over) or 3.5 hours;
  // the end of the one before may come late, so once the next has started it stays only while VK says it is still on
  const wjcReady = () => { const T = window.HOHV44 && document.getElementById("v44Nav") ? window.HOHV44 : null; return T && typeof T.nm === "function" ? T : null; };
  function wjcLive() {
    if (!wjcReady()) return [];
    const now = Date.now(), air = (x) => x.broadcast || {};
    const on = (st.wjc || []).filter((x) => !x.result && x.home && x.away && !air(x).over && Date.parse(x.start) <= now && (air(x).live || Date.parse(x.start) + WJC_GAME_MS > now)).reverse();
    return on.filter((x, i) => !i || air(x).live);
  }
  S.morning = () => { const h = new Date().getHours(); return h >= 5 && h < 15 && !games().live.length && !wjcLive().length; };

  // ---- the blocks --------------------------------------------------------------------------------------------------------------
  const micHtml = (g) => `<div class="v55" data-v55="nhl:${esc(g.game_pk)}" data-word="1"></div>`;
  const goHtml = (url, label) => `<a class="v56Go" href="${esc(url || LIVES)}" target="_blank" rel="noopener"${label ? ` aria-label="${esc(label)}"` : ""}>Смотреть${label ? "" : " трансляцию"}</a>`;
  function wjcLiveHtml(list) {
    const g = list[0], T = wjcReady();
    if (!g || !T) return "";
    return `<article class="v27Hero v56Card" data-v56="wjc"><div class="v27HeroBody"><div class="v56Top"><span class="v27LiveBadge"><i></i>Сейчас в эфире</span><b>МЧМ</b></div><div class="v27HeroTeams v56Pair">${esc(T.nm(g.home))} — ${esc(T.nm(g.away))}</div><div class="v55" data-v55="wjc:${esc(g.no)}" data-word="1"></div>${goHtml(g.broadcast && g.broadcast.url)}${list.length > 1 ? `<button type="button" class="v56More" data-v56="wjc">Ещё ${list.length - 1} ${plural(list.length - 1, "матч", "матча", "матчей")} МЧМ в эфире ›</button>` : ""}</div></article>`;
  }
  // small: under the card of МЧМ
  function liveHtml(list, small) {
    const g = list[0];
    if (!g) return "";
    const pair = `${esc(short(g.away))} — ${esc(short(g.home))}`;
    const score = noSpoilers() ? "• : •" : `${Number(g.away_score) || 0}:${Number(g.home_score) || 0}`;
    const more = list.length - 1;
    return `<article class="v27Hero v56Card${small ? " v56Small" : ""}" data-game="${esc(g.game_pk)}"><div class="v27HeroBody"><div class="v56Top"><span class="v27LiveBadge"><i></i>${small ? "НХЛ в эфире" : "Сейчас в эфире"}</span><b>${score}</b></div><div class="v27HeroTeams v56Pair">${pair}</div>${micHtml(g)}${goHtml(g.vk_url, small ? `Смотреть трансляцию: ${short(g.away)} — ${short(g.home)}` : "")}${more > 0 ? `<button type="button" class="v56More" data-v56="matches">Ещё ${more} ${plural(more, "матч", "матча", "матчей")} в эфире ›</button>` : ""}</div></article>`;
  }
  function askHtml(g, morning) {
    if (!g) return "";
    // the line of the partner is the one of the match of the day, only for the same game
    const old = document.querySelector(`#view .v27Sec[data-sec="hero"] .v27Hero[data-game="${Number(g.game_pk)}"] .v27Wl`);
    const start = startOf(g);
    return `${morning ? `<div class="v27Head"><b>${new Date(start).getHours() >= 18 || new Date(start).getHours() < 8 ? "Прогнозы на вечер" : "Прогнозы"}</b><button type="button" data-v56="game">Все ›</button></div>` : ""}<article class="v27Hero v56Card v56Ask" data-game="${esc(g.game_pk)}"><div class="v27HeroBody"><div class="v56Top"><span>Кто победит?</span><b><small>${dayWord(start)}</small> ${clock(start)}</b></div>${micHtml(g)}<div class="v29Slot" data-v29-game="${esc(g.game_pk)}"></div>${old ? old.outerHTML : ""}</div></article>`;
  }
  function nhlTile(list) {
    if (!list.length) return "";
    const n = list.length, live = list.filter(isLive).length, next = list.find((g) => Date.parse(startOf(g)) > Date.now() && !isLive(g));
    const word = dayWord(startOf(list[0]), true);
    const line = [live ? `${live} в эфире` : "", next ? `${live ? "дальше" : "первый"} в ${clock(startOf(next))}` : ""].filter(Boolean).join(", ");
    return `<button type="button" class="v56Tile" data-v56="matches"><span>НХЛ ${word}</span><b>${n} ${plural(n, "матч", "матча", "матчей")}</b><span>${line}</span></button>`;
  }
  function wjcTile() {
    // the game that is on has its own card above, the tile names the next one
    const T = wjcReady(), now = Date.now();
    const g = T && (st.wjc || []).find((x) => !x.result && x.home && x.away && Date.parse(x.start) > now);
    if (!g) return "";
    return `<button type="button" class="v56Tile wjc" data-v56="wjc"><span>МЧМ ${dayWord(g.start)}</span><b>${esc(T.nm(g.home))} — ${esc(T.nm(g.away))}</b><span>${clock(g.start)}</span></button>`;
  }

  // ---- painting ----------------------------------------------------------------------------------------------------------------
  function put(home, id, html) {
    let el = home.querySelector(`:scope>#${id}`);
    if (!html) { if (el) el.remove(); return; }
    if (!el) {
      el = document.createElement("div");
      el.id = id; el.className = "v27Sec";
      // before the match of the day of v27: the layers that look for the first card (v32, v42) find this one
      const at = home.querySelector(':scope>[data-sec="hero"]');
      if (id === "v56Live") home.prepend(el); else home.insertBefore(el, at);
    }
    // a repaint would throw away the vote inside: only when something of ours has changed
    if (el.v56Html !== html) { el.innerHTML = html; el.v56Html = html; }
  }
  function paint() {
    const home = document.querySelector("#view>.v27Home");
    if (!home || !data()) return;
    if (!st.busy && Date.now() - st.at > FRESH_MS) load();
    const g = games(), wjc = wjcLive(), morning = S.morning(), shown = Boolean(g.live.length || wjc.length || g.ask);
    if (home.classList.contains("v56") !== shown) home.classList.toggle("v56", shown);
    if (home.classList.contains("v56Am") !== (shown && morning)) home.classList.toggle("v56Am", shown && morning);
    put(home, "v56Live", wjcLiveHtml(wjc) + liveHtml(g.live, wjc.length > 0));
    put(home, "v56Ask", askHtml(g.ask, morning));
    const tiles = shown ? nhlTile(g.slate) + wjcTile() : "";
    put(home, "v56Day", tiles && `<div class="v56Tiles">${tiles}</div>`);
    // the line about the bracket (v44) stands above the page: here it goes under the tiles
    const card = document.getElementById("v44Card");
    if (shown && card && card.parentNode !== home) home.appendChild(card);
  }
  S.paint = paint;
  async function load() {
    st.busy = true;
    try {
      const [a, b] = await Promise.allSettled([H.api("/api/telegram-center-v29/slate"), H.api("/api/telegram-center-v44/games")]);
      if (a.status === "fulfilled" && a.value && Array.isArray(a.value.games)) { st.slate = a.value; if (window.HOHV29 && window.HOHV29.give) window.HOHV29.give(a.value.games); }
      if (b.status === "fulfilled" && b.value && Array.isArray(b.value.games)) st.wjc = b.value.games;
    } finally { st.at = Date.now(); st.busy = false; paint(); }
  }

  const style = document.createElement("style");
  style.id = "v56css";
  style.textContent = `
html.v42 #view .v27Home.v56>*{order:9!important}
html.v42 #view .v27Home.v56>#v56Live{order:1!important}html.v42 #view .v27Home.v56>#v56Ask{order:2!important}html.v42 #view .v27Home.v56>:is(#v56Day,#v44Card){order:3!important}
html.v42 #view .v27Home.v56>[data-sec="goals"]{order:4!important}html.v42 #view .v27Home.v56>#v39Me{order:5!important}
html.v42 #view .v27Home.v56>:is([data-sec="days"],[data-sec="strip"],[data-sec="russians"]){order:6!important}
html.v42 #view .v27Home.v56>#v43Best{order:7!important}html.v42 #view .v27Home.v56>#v37Week{order:8!important}
html.v42 #view .v27Home.v56>:is([data-sec="news"],[data-sec="videos"]){order:10!important}
html.v42 #view .v27Home.v56Am>[data-sec="goals"]{order:1!important}html.v42 #view .v27Home.v56Am>:is([data-sec="days"],[data-sec="strip"],[data-sec="russians"]){order:2!important}html.v42 #view .v27Home.v56Am>#v56Ask{order:4!important}
.v27Home.v56>:is([data-sec="days"],[data-sec="strip"],[data-sec="russians"]){padding:0 0 12px 14px;border:solid var(--v42-line,#2a2e3d);border-width:0 1px;background:var(--v42-card,#141722);overflow:hidden}
.v27Home.v56>[data-sec="days"]:not([hidden]){display:flex;align-items:center;justify-content:space-between;gap:10px;padding:13px 13px 12px 14px;border-top-width:1px;border-radius:20px 20px 0 0}
.v27Home.v56>[data-sec="days"]:not([hidden])~:is([data-sec="strip"],[data-sec="russians"]){margin-top:-18px}
.v27Home.v56>[data-sec="russians"],.v27Home.v56:not(:has(>[data-sec="russians"]:not([hidden])))>[data-sec="strip"]{border-bottom-width:1px;border-radius:0 0 20px 20px}
.v27Home.v56:not(:has(>:is([data-sec="strip"],[data-sec="russians"]):not([hidden])))>[data-sec="days"]:not([hidden]){border-bottom-width:1px;border-radius:20px}
.v27Home.v56 .v27NhlT{display:block;font-size:18px;font-weight:900;line-height:1.2;color:var(--v42-ink,#f7f7fb)}.v27Home.v56 .v27RusT{display:block;padding:0 0 8px;font-size:14px;font-weight:800;color:var(--v42-muted,#a3a8ba)}
html.v42 .v27Home.v56 .v27Days{display:flex;flex:none;gap:0;padding:3px;border:0;border-radius:14px;background:rgba(127,130,160,.2)}
html.v42 .v27Home.v56 .v27Days button{min-height:38px;padding:0 12px;border-radius:11px;align-content:center}.v27Home.v56 .v27Days button span{display:none}
.v27Home.v56>:is([data-sec="strip"],[data-sec="russians"]) :is(.v27Strip,.v27Rus){padding-right:14px}.v27Home.v56>[data-sec="strip"]>:is(.v27HeadSeg,.v27Hint){margin-right:13px}
/* no buttons (the vote did not load): no question either */
.v27Home.v56>#v56Ask:has(.v29Slot:empty){display:none!important}
.v27Home.v56>[data-sec="hero"],.v27Home.v56>#v39Me.guest{display:none!important}
.v56Top{display:flex;justify-content:space-between;align-items:baseline;gap:10px;font-size:16px;font-weight:800;color:#fff}.v56Top>b{flex:none;font-size:18px;font-weight:900;font-variant-numeric:tabular-nums}.v56Top small{font-size:14px;font-weight:600;color:#c3c6d4}
html.v42 .v56Card .v27LiveBadge{position:static;display:inline-flex;align-items:center;gap:7px;padding:0;border:0;background:none;box-shadow:none;color:#ff7083;font-size:16px;font-weight:800;letter-spacing:0;text-transform:none}
html.v42 .v56Card .v56Pair{display:block;margin:0;font-size:21px;font-weight:900;line-height:1.2;text-align:left;color:#fff}
.v56Go{display:grid;place-items:center;min-height:50px;border-radius:14px;background:#d04600;color:#fff!important;font-size:16px;font-weight:800;text-decoration:none}
#v56Live{display:grid;gap:10px}
.v56Small .v27HeroBody{grid-template-columns:auto minmax(0,1fr);gap:6px 14px}.v56Small .v27HeroBody>*{grid-column:1/-1}
.v56Small .v27HeroBody>.v56Go{grid-column:1;min-height:44px;padding:0 18px;font-size:15px}.v56Small .v27HeroBody>.v56More{grid-column:2;margin:0;text-align:right}
html.v42 .v56Small .v56Pair{font-size:18px}
.v56More{min-height:44px;margin:-4px 0 -8px;padding:0;border:0;background:none;color:#ffb184;font:inherit;font-size:14px;font-weight:700;cursor:pointer}
.v56Tiles{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);gap:10px}
.v56Tile{display:grid;gap:4px;align-content:start;min-height:92px;padding:13px 12px;border:1px solid var(--v42-line,#2a2e3d);border-radius:18px;background:var(--v42-card,#141722);color:var(--v42-ink,#f7f7fb);font:inherit;text-align:left;cursor:pointer}
.v56Tile span{font-size:14px;font-weight:600;line-height:1.3;color:var(--v42-muted,#a3a8ba)}.v56Tile b{font-size:17px;font-weight:900;line-height:1.2;overflow-wrap:anywhere}
.v56Tile.wjc{border-color:transparent;background:linear-gradient(120deg,#4a22a0,#155c56);color:#fff}.v56Tile.wjc span{color:#e6e0f7}
.v56Ask .v29Vote{gap:10px}.v56Ask .v56Two{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:10px}
html.v42 .v56Ask .v56Two .v29Btn{position:relative;display:grid;grid-template-columns:minmax(0,1fr);justify-items:center;align-content:center;gap:4px;min-height:98px;width:100%;padding:8px 6px;overflow:hidden}
html.v42 .v56Ask .v56Two .v29Btn img{width:72px;height:48px;object-fit:contain}
html.v42 .v56Ask .v56Two .v29Btn b{font-size:16px;font-weight:800;line-height:1.2;white-space:normal;text-align:center}
.v56Ask .v56Two .v29T{justify-content:center;max-width:100%}
#view .v27Home #v44Card{margin:0}
.v56Tile:focus-visible,.v56Go:focus-visible,.v56More:focus-visible{outline:3px solid #ff8a45;outline-offset:2px}`;
  document.head.appendChild(style);

  // on window: several older layers stop the event on document before it could reach a listener there
  window.addEventListener("click", (e) => {
    const b = e.target && e.target.closest ? e.target.closest("[data-v56]") : null;
    if (!b) return;
    // the card of МЧМ opens the page of the tournament, the link and the commentator inside it work by themselves
    const own = e.target.closest("a,button");
    if (own && own !== b && b.contains(own)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (b.dataset.v56 === "wjc") { if (window.HOHV44) (window.HOHV44.tab || window.HOHV44.open)("m"); } else if (window.HOHV42) window.HOHV42.go(b.dataset.v56);
  }, true);
  let waits = false;
  new MutationObserver(() => { if (waits) return; waits = true; queueMicrotask(() => { waits = false; paint(); }); }).observe(document.body, { childList: true, subtree: true });
  setInterval(() => { if (!document.hidden) paint(); }, 30000);
  window.addEventListener("hoh-spoilers-change", paint);
  paint();
}
