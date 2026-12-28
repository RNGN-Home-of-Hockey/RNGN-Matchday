// Live Center v42: the new look (stage 2 of the 2026-12-10 interface review). The main look of the app since 2026-12-14.
//  - the tabs moved down, under the thumb: Главное · Матчи · Игра · Таблица · Я. The old row (tabs, the eye, the gear) is hidden
//    but stays in the page: the new bar presses its buttons, so every older layer works as before;
//  - «Трибуна» (was «Игра» until 2026-12-14: the owner found it the same list of today's games as «Матчи») is the fan's place,
//    not a second schedule: «Мой сезон» (the place of the week, the streak, the accuracy, the level), one button «Играть» that
//    opens today's predictions as cards, one game a screen, then the fans' rating, the achievements, the hosts and the question
//    of the week. «Профиль» is the profile, my teams and players, the look, no-spoilers;
//  - the home screen: the personal strip first, the match of the day as a poster with a countdown, the goals as a feed;
//  - «Матчи»: the week strip and the compact rows of the chosen day first, the month calendar opens by a tap;
//  - one accent, the orange of HOH; the dark theme is the main one (v38 already follows Telegram).
// The older layers are not changed. The function is served as text (fn.toString()), so it must not use anything from outside itself.
export function shellApp() {
  const H = window.HOHV15;
  if (!H || window.HOHV42) return;
  const S = (window.HOHV42 = {});
  const root = document.documentElement;
  const SLATE = "/api/telegram-center-v29/slate";
  const FRESH_MS = 60000;
  const ICON = {
    home: '<path d="M4 11.2 12 4l8 7.2V20a1 1 0 0 1-1 1h-4.5v-5.5h-5V21H5a1 1 0 0 1-1-1z"/>',
    matches: '<rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
    game: '<path d="M3.5 20.5h17M5 20.5v-4h4.5v-4H14v-4h5v12"/><path d="M14 4.5h5"/>',
    table: '<path d="M4 6h16M4 12h16M4 18h10"/><circle cx="18.5" cy="18" r="1.4" fill="currentColor"/>',
    me: '<circle cx="12" cy="8.2" r="3.9"/><path d="M4.5 20.5c.9-4 3.9-6 7.5-6s6.6 2 7.5 6"/>',
  };
  const TABS = [
    { id: "home", old: "games", label: "Главное", title: "Главное" },
    { id: "matches", old: "broadcasts", label: "Матчи", title: "Матчи" },
    { id: "game", old: "follows", label: "Трибуна", title: "Трибуна" },
    { id: "table", old: "teams", label: "Таблица", title: "Таблица" },
    { id: "me", old: "follows", label: "Профиль", title: "Профиль" },
  ];
  // tab: the new tab · sub: what «Таблица» shows · cal: the month calendar is open · slate: today's games for the predictions
  // deck: the card of today's games open in «Трибуна» (its index), null = the cards are closed
  const st = { tab: "home", sub: "teams", cal: false, slate: null, slateAt: 0, busy: false, deck: null };
  S.state = st;
  const esc = (v) => String(v == null ? "" : v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const plural = (n, one, few, many) => { const x = Math.abs(n) % 100, y = x % 10; return x > 10 && x < 20 ? many : y === 1 ? one : y >= 2 && y <= 4 ? few : many; };
  const oldTab = () => { const t = H.currentTab ? H.currentTab() : ""; return t === "mine" ? "follows" : t; };
  const atRoot = () => !(H.state && H.state.profile) && (H.tabsVisible ? Boolean(H.tabsVisible()) : true);
  const oldButton = (name) => document.querySelector(name === "follows" ? '.tab[data-tab="follows"],.tab[data-tab="mine"]' : `.tab[data-tab="${name}"]`);
  const setHtml = (el, html) => { if (el && el.dataset.v42Html !== html) { el.innerHTML = html; el.dataset.v42Html = html; } };

  function css() {
    if (document.getElementById("v42css")) return;
    const style = document.createElement("style");
    style.id = "v42css";
    style.textContent = `
html.v42{--lav:#ff5a00;--lav2:#ff8a3d;--v42-accent:#ff6a1a;--v42-ink:#f7f7fb;--v42-muted:#9094a8;--v42-card:rgba(18,20,29,.84);--v42-line:#282b38;--v42-chip:rgba(255,255,255,.07)}
html.v42.v15Light{--v42-accent:#e04f00;--v42-ink:#10121c;--v42-muted:#646a7e;--v42-card:rgba(255,255,255,.9);--v42-line:#e1e4ec;--v42-chip:rgba(16,18,28,.06)}
html.v42.v15Light{background:#eef0f5!important}
html.v42.v15Light body::before{background:linear-gradient(160deg,#e9edf4,#f5f6f9 52%,#fbf1ea)!important}
html.v42.v15Light #hohSil{background-image:linear-gradient(165deg,#8d97ad,#cdd3df)!important}
html.v42:not(.v15Light) #hohSil{background-image:linear-gradient(165deg,#565c78,#2b2f45)!important}
html.v42 .v40Demo em{background:#ff5a00!important}
html.v42 .v15Kind{color:var(--v42-accent)!important}
/* one accent on the signed-in blocks too: the older layers draw their own lilac */
html.v42 .v29Done{border-color:color-mix(in srgb,var(--v42-accent) 55%,transparent)!important}
html.v42 :is(.v29Edit,.v29ScOpen,.v29More,.v29Link,.v29Better b,.v33AchHead button,.v35Host button,.v35Mine small,.v15MineCountry){color:var(--v42-accent)!important;border-color:color-mix(in srgb,var(--v42-accent) 55%,transparent)!important}
html.v42 :is(.v29Bar i,.v33Badge .bar i){background:linear-gradient(90deg,#ff8a3d,#ff5a00)!important}
html.v42 :is(.v29Seg button.on,.v34Btns button,.v35Send,.v35Av,.v37Tag){background:#ff5a00!important;color:#fff!important}
html.v42 .v37Week{box-shadow:none!important}
html.v42 .v29Done{background:color-mix(in srgb,var(--v42-accent) 10%,transparent)!important}
/* the poster of the match of the day is dark in both themes: my pick on it is drawn for a dark ground */
html.v42 .v27Hero :is(.v29Done,.v29DoneT,.v29Fact){color:#fff!important}
html.v42 .v27Hero .v29Edit{background:rgba(255,255,255,.08)!important;color:#ff9a57!important}
html.v42 .v27Hero .v29ScOpen{color:#ff9a57!important}
html.v42 .v22NavRow{display:none!important}
/* the top: Telegram's own buttons lie over the page in the full screen mode, it gives their height in --tg-content-safe-area-inset-top */
html.v42 .app{padding-top:calc(18px + max(env(safe-area-inset-top,0px),var(--tg-safe-area-inset-top,0px)) + var(--tg-content-safe-area-inset-top,0px))!important;padding-bottom:calc(84px + env(safe-area-inset-bottom,0px))!important}
html.v42:not(.v42Root) .app{padding-bottom:24px!important}
html.v42 .v27Home,html.v42 .v27NewsPage{--c-lav:#ff7a33}
html.v42.v15Light .v27Home,html.v42.v15Light .v27NewsPage{--c-lav:#d94a00}

#v42Nav{position:fixed;left:0;right:0;bottom:0;z-index:60;display:grid;grid-template-columns:repeat(5,minmax(0,1fr));padding:0 max(6px,env(safe-area-inset-right,0px)) env(safe-area-inset-bottom,0px) max(6px,env(safe-area-inset-left,0px));background:rgba(13,15,22,.88);border-top:1px solid rgba(255,255,255,.09);border-radius:20px 20px 0 0;-webkit-backdrop-filter:blur(16px) saturate(130%);backdrop-filter:blur(16px) saturate(130%);box-shadow:0 -8px 28px rgba(0,0,0,.32)}
html.v15Light #v42Nav{background:rgba(255,255,255,.92);border-top-color:#e1e4ec;box-shadow:0 -8px 24px rgba(20,24,40,.09)}
html.v42:not(.v42Root) #v42Nav{display:none}
#v42Nav button{position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;height:58px;min-width:0;padding:0;border:0;background:none;color:#8a8fa3;font:inherit;font-size:10.5px;font-weight:700;letter-spacing:.1px;cursor:pointer;-webkit-tap-highlight-color:transparent}
html.v15Light #v42Nav button{color:#737990}
#v42Nav svg{width:24px;height:24px;fill:none;stroke:currentColor;stroke-width:1.9;stroke-linecap:round;stroke-linejoin:round}
#v42Nav button.on,html.v15Light #v42Nav button.on{color:var(--v42-accent)}
#v42Nav button.on svg{filter:drop-shadow(0 0 8px rgba(255,106,26,.5))}
html.v15Light #v42Nav button.on svg{filter:none}
#v42Nav i{position:absolute;top:7px;left:calc(50% + 6px);min-width:17px;height:17px;padding:0 4px;border-radius:99px;background:#ff5a00;color:#fff;font-style:normal;font-size:10.5px;font-weight:900;line-height:17px;text-align:center;box-shadow:0 0 0 2px rgba(13,15,22,.9)}
html.v15Light #v42Nav i{box-shadow:0 0 0 2px #fff}
@media (min-width:760px){#v42Nav{left:50%;right:auto;width:720px;transform:translateX(-50%);border:1px solid rgba(255,255,255,.09);border-bottom:0}}

#v42Top{position:relative;display:grid;gap:10px;margin:0 0 12px;min-width:0}
/* a tab switch: the page waits hidden for its content (see go()), a thin line says it is coming */
html.v42 #view{transition:opacity .14s ease-out}
html.v42Going #view{opacity:0!important;transition:none!important}
html.v42Going #v42Top::after{content:"";position:absolute;left:0;bottom:-7px;height:2px;width:38%;border-radius:2px;background:var(--v42-accent);animation:v42Load .9s ease-in-out infinite}
@keyframes v42Load{0%{left:0;width:12%}50%{left:30%;width:45%}100%{left:88%;width:12%}}
html.v42:not(.v42Root) #v42Top{display:none}
.v42Head small{display:block;margin-bottom:2px;font-size:10px;font-weight:900;letter-spacing:1.6px;text-transform:uppercase;color:var(--v42-accent)}
.v42Head b{display:block;font-size:26px;font-weight:900;line-height:1.05;letter-spacing:-.4px;color:var(--v42-ink)}
.v42Logo{display:none}
html.v42[data-v42-tab="home"] .v42Logo{display:block;width:min(230px,64vw);aspect-ratio:10/1;background:url(/telegram-app/hoh-logo-white.png) left center/contain no-repeat}
html.v42.v15Light[data-v42-tab="home"] .v42Logo{background-image:url(/telegram-app/hoh-logo.png)}
/* no title on «Главное» (the owner, 2026-12-21: "it only takes room"): the logo, the card of the tournament, then the match of the day */
html.v42[data-v42-tab="home"] .v42Head{display:none}
#v42Bar:empty{display:none}
#v42Bar{display:grid;gap:10px;min-width:0}

.v42Seg{display:grid;grid-template-columns:1fr 1fr;gap:4px;padding:4px;border:1px solid var(--v42-line);border-radius:14px;background:var(--v42-card)}
.v42Seg button{min-height:36px;border:0;border-radius:10px;background:none;color:var(--v42-muted);font:inherit;font-size:14px;font-weight:800;cursor:pointer}
.v42Seg button.on{background:#ff5a00;color:#fff}

.v42Week{display:grid;grid-template-columns:repeat(7,minmax(0,1fr)) auto;gap:5px;align-items:stretch}
.v42Week button{display:grid;gap:1px;justify-items:center;align-content:center;min-height:54px;min-width:0;padding:4px 0;border:1px solid var(--v42-line);border-radius:13px;background:var(--v42-card);color:var(--v42-ink);font:inherit;cursor:pointer;-webkit-tap-highlight-color:transparent}
.v42Week button small{font-size:10px;font-weight:800;text-transform:uppercase;color:var(--v42-muted)}
.v42Week button b{font-size:16px;font-weight:900;line-height:1.1}
.v42Week button em{font-style:normal;font-size:10px;font-weight:800;color:var(--v42-muted)}
.v42Week button.today b{color:var(--v42-accent)}
.v42Week button.sel{border-color:#ff5a00;background:#ff5a00;color:#fff}
.v42Week button.sel small,.v42Week button.sel em,.v42Week button.sel b{color:#fff}
.v42Week button:disabled{opacity:.35;cursor:default}
.v42Week button.v42Month{padding:4px 9px;gap:3px}
.v42Week button.v42Month svg{width:19px;height:19px;fill:none;stroke:currentColor;stroke-width:1.9;stroke-linecap:round;stroke-linejoin:round}
.v42Week button.v42Month.on{border-color:#ff5a00;color:var(--v42-accent)}
html.v42:not(.v42CalOpen) #view .v19Cal{display:none!important}
html.v42 #view .v19Cal{margin-bottom:10px}
html.v42 #view .v19DateTitle{margin:2px 2px 8px}

html.v42 #v29MatchesHead{margin:0 0 8px!important;padding:10px 12px!important;border-radius:14px!important}
html.v42 #v29MatchesHead .v29FxE{display:none!important}
html.v42 #v29MatchesHead .v29Fx{margin:0!important}
html.v42 #view .v19BroadcastList{display:grid!important;gap:6px!important}
html.v42 #view .v19Broadcast{display:grid!important;grid-template-columns:minmax(0,1fr) auto!important;align-items:center!important;gap:6px 10px!important;margin:0!important;padding:8px 10px!important;min-height:0!important;border:1px solid var(--v42-line)!important;border-radius:14px!important;background:var(--v42-card)!important;box-shadow:none!important}
html.v42 #view .v19Broadcast .v19Thumb{min-width:0!important;min-height:0!important;height:auto!important;aspect-ratio:auto!important;padding:0!important;margin:0!important;border:0!important;border-radius:0!important;background:none!important;overflow:visible!important}
html.v42 #view .v19Broadcast .v19ThumbTeams{display:grid!important;grid-template-columns:minmax(48px,auto) minmax(0,1fr)!important;grid-template-areas:"mid away" "mid home"!important;align-items:center!important;gap:5px 8px!important;padding:0!important;min-height:0!important}
html.v42 #view .v19Broadcast .v19ThumbTeams>[data-v19-side]{display:flex!important;flex-direction:row!important;align-items:center!important;justify-content:flex-start!important;gap:7px!important;min-width:0!important;text-align:left!important}
html.v42 #view .v19Broadcast .v19ThumbTeams>[data-v19-side="away"]{grid-area:away!important}
html.v42 #view .v19Broadcast .v19ThumbTeams>[data-v19-side="home"]{grid-area:home!important}
html.v42 #view .v19Broadcast .v19ThumbTeams img{width:22px!important;height:22px!important;flex:0 0 22px!important;margin:0!important;object-fit:contain!important}
html.v42 #view .v19Broadcast .v19ThumbTeams span{font-size:13.5px!important;font-weight:700!important;line-height:1.15!important;white-space:nowrap!important;overflow:hidden!important;text-overflow:ellipsis!important;color:var(--v42-ink)!important}
html.v42 #view .v19Broadcast .v19CardMid{grid-area:mid!important;display:grid!important;justify-items:start!important;min-width:0!important;padding:0!important}
html.v42 #view .v19Broadcast .v19CardMid i{font-style:normal!important;font-size:15px!important;font-weight:900!important;line-height:1.1!important;color:var(--v42-ink)!important;white-space:nowrap!important}
html.v42 #view .v19Broadcast .v19BroadcastText{display:grid!important;gap:4px!important;min-width:0!important;padding:0!important}
html.v42 #view .v19Broadcast .v29CardSlot{margin:0!important}
html.v42 #view .v19Broadcast .v29Vote.compact .v29Btns{display:grid!important;grid-template-columns:1fr!important;gap:4px!important}
html.v42 #view .v19Broadcast .v29Vote.compact .v29Btn{min-height:30px!important;min-width:74px!important;padding:3px 9px!important;border-radius:9px!important}
html.v42 #view .v19Broadcast .v29Vote.compact .v29Btn img{width:16px!important;height:16px!important}
html.v42 #view .v19Broadcast .v29Vote.compact .v29Line{display:none!important}
/* a row with my pick (or the score form): the teams stay on the first line, the pick takes the whole width under them */
html.v42 #view .v19Broadcast:has(.v29Vote:is([data-v29-stage="done"],[data-v29-stage="score"])){grid-template-columns:minmax(0,1fr)!important}
html.v42 #view .v19Broadcast>.v19Thumb>img{width:92px!important;height:52px!important;border-radius:9px!important;object-fit:cover!important;display:block!important}
html.v42 #view .v19Broadcast:has(>.v19Thumb>img){grid-template-columns:92px minmax(0,1fr)!important}
html.v42 #view .v19Broadcast .v19ThumbTeams{background:none!important}
html.v42 #view .v19Broadcast .v19Board{display:grid!important;grid-template-columns:minmax(0,1fr) auto!important;grid-template-areas:"away mid" "home mid"!important;align-items:center!important;gap:3px 10px!important}
html.v42 #view .v19Broadcast .v19Board>span{font-size:13.5px!important;font-weight:700!important;line-height:1.2!important;text-align:left!important;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
html.v42 #view .v19Broadcast .v19Board>[data-v19-side="away"]{grid-area:away}
html.v42 #view .v19Broadcast .v19Board>[data-v19-side="home"]{grid-area:home}
html.v42 #view .v19Broadcast .v19Board>.v19CardMid{grid-area:mid!important;display:block!important;font-size:17px!important}
html.v42 #view .v19Broadcast .v19Board>.v19CardMid i{font-size:17px!important}
html.v42 #v29MatchesHead .v29FxT span{display:none!important}
html.v42 #v29MatchesHead .hohNeedLogin{margin-top:6px!important}
html.v42 #view .v19Day.h0{background:rgba(255,90,0,.08)!important}
html.v42 #view .v19Day.h1{background:rgba(255,90,0,.17)!important}
html.v42 #view .v19Day.h2{background:rgba(255,90,0,.28)!important}
html.v42 #view .v19Day.h3{background:rgba(255,90,0,.42)!important}
html.v42 #view .v19Day.sel{background:#ff5a00!important;color:#fff!important}
html.v42 #view .v19Heat i.h0{background:rgba(255,90,0,.08)!important}
html.v42 #view .v19Heat i.h1{background:rgba(255,90,0,.17)!important}
html.v42 #view .v19Heat i.h2{background:rgba(255,90,0,.28)!important}
html.v42 #view .v19Heat i.h3{background:rgba(255,90,0,.42)!important}
html.v42 #view .v19Broadcast .v19BroadcastText>.top{display:none!important}

html.v42 .v27Home>#v39Me{order:-3!important}
html.v42 .v27Home>.v27Sec[data-sec="hero"],html.v42 .v27Home>#v37Week{order:-2!important}
html.v42 .v27Hero{position:relative;border:0;border-radius:22px;background:radial-gradient(130% 95% at 50% -10%,#4a2206 0%,#1b1320 48%,#0b0c12 100%);color:#fff;box-shadow:0 16px 38px rgba(0,0,0,.34);-webkit-backdrop-filter:none;backdrop-filter:none}
html.v42 .v27Hero::before{content:"";position:absolute;inset:0;border-radius:22px;border:1px solid rgba(255,138,61,.28);pointer-events:none}
html.v42 .v27HeroBody{padding:16px 14px 14px;gap:12px}
html.v42 .v27HeroTeams img{width:64px;height:64px;filter:drop-shadow(0 6px 14px rgba(0,0,0,.45))}
html.v42 .v27HeroTeams .nm{margin-top:6px;font-size:14px;font-weight:800;color:#fff}
html.v42 .v27HeroTeams .rec{color:#a9adbf}
html.v42 .v27HeroMid .lab{padding:3px 9px;border-radius:99px;background:#ff5a00;color:#fff;font-size:10px;letter-spacing:1px;margin-bottom:4px}
html.v42 .v27HeroMid strong{font-size:34px;font-weight:900;letter-spacing:-.5px;color:#fff}
html.v42 .v27HeroMid small{color:#c3c6d4}
html.v42 .v27HeroMid .v42Count{display:block;margin-top:1px;font-size:11.5px;font-weight:800;color:#ff9a57;text-align:center;white-space:nowrap}
html.v42 .v27Hero .v29Mid,html.v42 .v27Hero .v29Line{color:#c3c6d4!important}
html.v42 .v27Hero .v29Btn{min-height:46px;border:1px solid rgba(255,255,255,.2)!important;border-radius:14px;background:rgba(255,255,255,.08)!important;color:#fff!important}
html.v42 .v27Hero .v29Btn[aria-pressed="true"]{border-color:#ff5a00!important;background:#ff5a00!important;color:#fff!important}
html.v42 :is(.v27Hero,#v42Deck) .v29Scale.mine{border-color:#ff6a1a!important;box-shadow:0 0 0 1px #ff6a1a}
html.v42 .v27Hero .v29Btn b{color:#fff!important}
html.v42 .v27Hero .v27Cta{border:1px solid rgba(255,255,255,.16)!important;border-radius:12px;background:rgba(255,255,255,.05)!important;color:#e7e8ee!important}
html.v42 .v27Hero .v27Cta span{color:#e7e8ee!important}
/* the exact score goes on with the same card (the owner, 2026-12-21: «инородная вставка»): the counters stand where the buttons of the
   teams were, in the same shape, my team orange; no frame, no lilac; the poster is dark in both themes, so are the colours on it */
html.v42 .v29Vote{--v29-pick:var(--v42-accent);--v29-odd:var(--v42-accent);--v29-odd-bg:rgba(255,90,0,.12);--v29-bar:rgba(255,90,0,.14)}
html.v42 .v29ScSave{background:#ff5a00!important;color:#fff!important}
html.v42 .v27Hero{--c-card:rgba(255,255,255,.06);--c-line:rgba(255,255,255,.2);--c-text:#fff;--c-muted:#c3c6d4}
html.v42 .v27Hero .v27Wl{border-color:rgba(255,138,61,.38);background:rgba(255,90,0,.1)}
html.v42 :is(.v27Hero,#v42Deck) .v29Vote{--v29-line:rgba(255,255,255,.2);--v29-btn:rgba(255,255,255,.08);--v29-text:#fff;--v29-muted:#c3c6d4;--v29-win:#ff9a57;--v29-pick:#ff9a57;--v29-odd:#ff9a57;--v29-bar:rgba(255,120,40,.26)}
html.v42 .v27Hero .v29Offer{background:rgba(255,90,0,.12);border-color:rgba(255,120,40,.38)}
html.v42 .v27Hero .v29OfWin{color:#ff9a57}
html.v42 .v27Hero :is(.v29Line,.v29Fact){text-align:center;text-wrap:balance}
html.v42 .v27Hero .v29Fact{font-weight:700}
html.v42 :is(.v27Hero,#v42Deck) .v29Btn[aria-pressed="true"] :is(.v29Tick,.v29Pc){color:#fff!important}
html.v42 :is(.v27Hero,#v42Deck) .v29Score{gap:12px;padding:0;border:0;border-radius:0;background:none;text-align:center}
html.v42 :is(.v27Hero,#v42Deck) .v29Ok{justify-content:center;font-size:12px;font-weight:600;color:#c3c6d4}
html.v42 :is(.v27Hero,#v42Deck) .v29Ok img{display:none}
html.v42 :is(.v27Hero,#v42Deck) .v29Ok i{margin:0 0 0 -3px;font-size:13px;color:#ff9a57}
html.v42 :is(.v27Hero,#v42Deck) .v29ScQ{order:-1;font-size:15px}
html.v42 :is(.v27Hero,#v42Deck) .v29ScRow{display:grid;grid-template:"at . ht" auto "as c hs" auto/minmax(0,1fr) auto minmax(0,1fr);gap:5px 10px}
html.v42 :is(.v27Hero,#v42Deck) .v29ScTri{grid-area:at;color:#fff}
html.v42 :is(.v27Hero,#v42Deck) .v29ScTri:last-child{grid-area:ht}
html.v42 :is(.v27Hero,#v42Deck) .v29ScColon{grid-area:c;font-size:24px}
html.v42 :is(.v27Hero,#v42Deck) .v29Step{grid-area:as;display:grid;grid-template-columns:minmax(40px,1fr) auto minmax(40px,1fr);border-radius:14px}
html.v42 :is(.v27Hero,#v42Deck) .v29ScColon~.v29Step{grid-area:hs}
html.v42 :is(.v27Hero,#v42Deck) .v29Step.mine{border-color:#ff5a00;background:#ff5a00}
html.v42 :is(.v27Hero,#v42Deck) .v29Step button{width:auto;height:46px;color:#fff}
html.v42 :is(.v27Hero,#v42Deck) .v29Step b{min-width:28px;font-size:24px}
html.v42 :is(.v27Hero,#v42Deck) .v29ScAct{grid-template-columns:minmax(0,1fr) minmax(0,1.6fr)}
html.v42 :is(.v27Hero,#v42Deck) .v29ScAct button{min-height:46px;border-radius:14px;font-size:14px;font-weight:800}
html.v42 :is(.v27Hero,#v42Deck) .v29Back{background:rgba(255,255,255,.08)}
html.v42 :is(.v27Hero,#v42Deck) .v29ScBad{color:#ff9a57}
html.v42 :is(.v27Hero,#v42Deck) .v29Skip{min-height:32px;margin:-6px 0;padding:0 14px;font-size:12.5px}

html.v42 .v27GoalAll .v27Poster{background:linear-gradient(150deg,#ff5a00,#7a2600)!important}
html.v42 .v39Bar{background:rgba(255,90,0,.18)}
html.v42 .v39Bar span{background:linear-gradient(90deg,#ff8a3d,#ff5a00)}
html.v42 .v39Todo.need{background:linear-gradient(150deg,rgba(255,90,0,.22),rgba(255,90,0,.06))}
html.v42.v15Light .v39Todo.need{background:linear-gradient(150deg,#fff1e8,#fff8f3)}
html.v42 .v39Login,html.v42 .v40Btn{background:#ff5a00}

html.v42Root[data-v42-tab="game"] #view>:not(#v40Join):not(#v29Me):not(#v34Box):not(#v33Ach):not(#v35Hosts):not(#v35Ask):not(#v37Week){display:none!important}
html.v42Root[data-v42-tab="me"] #view>:is(#v40Join,#v29Me,#v34Box,#v33Ach,#v35Hosts,#v35Ask,#v37Week){display:none!important}
html.v42Root.v40Guest[data-v42-tab="me"] #view>#hohAccount{display:grid!important}

.v42Me{display:grid;grid-template-columns:58px minmax(0,1fr) auto;align-items:center;gap:12px;padding:14px;border:1px solid var(--v42-line);border-radius:20px;background:radial-gradient(120% 140% at 0% 0%,rgba(255,90,0,.18),transparent 60%),var(--v42-card);color:var(--v42-ink);min-width:0}
.v42Av{display:grid;place-items:center;width:58px;height:58px;border-radius:50%;overflow:hidden;background:linear-gradient(150deg,#ff8a3d,#ff5a00);color:#fff;font-size:24px;font-weight:900;box-shadow:0 0 0 3px color-mix(in srgb,var(--v42-accent) 30%,transparent)}
.v42Av img{width:100%;height:100%;object-fit:cover}
.v42Me.guest .v42Av{background:var(--v42-chip);color:var(--v42-muted);box-shadow:none}
.v42MeText{display:grid;gap:3px;min-width:0}
.v42MeText b{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;font-size:19px;font-weight:900;line-height:1.15;overflow-wrap:anywhere;hyphens:none}
.v42MeText small{display:flex;flex-wrap:wrap;align-items:center;gap:2px 6px;font-size:12.5px;font-weight:700;line-height:1.35;color:var(--v42-muted)}
.v42Fav{width:18px;height:18px;object-fit:contain;flex:0 0 18px}
.v42Streak{font-style:normal;color:var(--v42-accent);font-weight:900;white-space:nowrap}
.v42MeEdit{min-height:34px;padding:0 12px;border:1px solid color-mix(in srgb,var(--v42-accent) 55%,transparent);border-radius:11px;background:none;color:var(--v42-accent);font:inherit;font-size:13px;font-weight:800;cursor:pointer}
.v42MeLogin{grid-column:1/-1}
html.v42Root[data-v42-tab="me"] #view>#v15Theme{display:flex!important;align-items:center!important;justify-content:space-between!important;gap:10px!important;padding:12px 14px!important;border:1px solid var(--v42-line)!important;border-radius:16px!important;background:var(--v42-card)!important;color:var(--v42-ink)!important;font-size:15px!important;font-weight:800!important}
html.v42 #view #v15Theme [data-theme]{min-height:34px!important;padding:0 13px!important;border:1px solid var(--v42-line)!important;border-radius:10px!important;background:none!important;color:var(--v42-muted)!important;font:inherit!important;font-size:13px!important;font-weight:800!important}
html.v42 #view #v15Theme [data-theme].on{border-color:#ff5a00!important;background:#ff5a00!important;color:#fff!important}
.v42MeLogin .hohLoginBtn{width:100%}
html.v42Root[data-v42-tab="me"] #view>#v22ProfileCard{display:none!important}
.v42Card{display:grid;gap:10px;padding:14px;border:1px solid var(--v42-line);border-radius:18px;background:var(--v42-card);color:var(--v42-ink);min-width:0}
.v42CardHead{display:flex;align-items:baseline;justify-content:space-between;gap:10px}
.v42CardHead b{font-size:17px;font-weight:900;line-height:1.2}
.v42CardHead span{font-size:12px;font-weight:800;color:var(--v42-muted);white-space:nowrap}
.v42CardHead span.need{color:var(--v42-accent)}
/* «Матчи» and «Трибуна» are no longer the same list twice (the owner, 2026-12-14): «Матчи» is the schedule and the score with a small
   mark of my prediction, the prediction itself is made on the cards of «Трибуна» */
html.v42Root[data-v42-tab="matches"] #v29MatchesHead{display:none!important}
html.v42 #view .v19Broadcast .v29Vote.compact:not([data-v29-stage]) .v29Btns{display:none!important}
html.v42 #view .v19Broadcast .v29Vote.compact:not([data-v29-stage]) .v29Line{display:none!important}
html.v42 #view .v19Broadcast .v29Vote.compact:not([data-v29-stage]) .v29Tally{display:none!important}
html.v42 #view .v19Broadcast .v29Vote[data-v29-stage="done"] :is(.v29Edit,.v29ScOpen,.v29Line){display:none!important}
html.v42 #view .v19Broadcast .v29Vote[data-v29-stage="done"] .v29Done{display:inline-flex!important;align-items:center!important;gap:6px!important;width:auto!important;min-height:0!important;margin:0!important;padding:4px 10px!important;border-radius:99px!important;font-size:12px!important;font-weight:800!important}
html.v42 #view .v19Broadcast .v29Vote[data-v29-stage="done"] .v29Done img{width:16px!important;height:16px!important}
/* a game with the odds of the partner: the teams and «Прогноз» in the first line, the odds under them in the whole width (they lay over the logos) */
html.v42 #view .v19Broadcast:not(:has(>.v19Thumb>img)):has(.v19CardOdds)>.v19Thumb{grid-column:1!important;grid-row:1!important}
html.v42 #view .v19Broadcast:not(:has(>.v19Thumb>img)):has(.v19CardOdds)>.v19BroadcastText{display:contents!important}
html.v42 #view .v19Broadcast:not(:has(>.v19Thumb>img)):has(.v19CardOdds) .v42PickChip{grid-column:2;grid-row:1}
html.v42 #view .v19Broadcast:not(:has(>.v19Thumb>img)):has(.v19CardOdds) .v19CardOdds{grid-column:1/-1!important;grid-row:2!important;width:100%!important;margin:0!important}
html.v42 #view .v19Broadcast:not(:has(>.v19Thumb>img)):has(.v19CardOdds) .v29CardSlot{grid-column:1/-1!important;grid-row:3!important}
html.v42 #view .v19Broadcast:not(:has(>.v19Thumb>img)):has(.v19CardOdds) .v29CardSlot:has(.v29Vote.compact:not([data-v29-stage])){display:none!important}
/* the same with a cover: the cover, the teams beside it, the odds under both (beside the cover they did not fit their buttons) */
html.v42 #view .v19Broadcast:has(>.v19Thumb>img):has(.v19CardOdds){grid-template-columns:92px minmax(0,1fr)!important}
html.v42 #view .v19Broadcast:has(>.v19Thumb>img):has(.v19CardOdds)>.v19Thumb{grid-column:1!important;grid-row:1/span 2!important}
html.v42 #view .v19Broadcast:has(>.v19Thumb>img):has(.v19CardOdds)>.v19BroadcastText{display:contents!important}
html.v42 #view .v19Broadcast:has(>.v19Thumb>img):has(.v19CardOdds) .v19Board{grid-column:2;grid-row:1}
html.v42 #view .v19Broadcast:has(>.v19Thumb>img):has(.v19CardOdds) :is(.v42PickChip,.v29CardSlot){grid-column:2!important;grid-row:2!important}
html.v42 #view .v19Broadcast:has(>.v19Thumb>img):has(.v19CardOdds) .v29CardSlot:has(.v29Vote.compact:not([data-v29-stage])){display:none!important}
html.v42 #view .v19Broadcast:has(>.v19Thumb>img):has(.v19CardOdds) .v19CardOdds{grid-column:1/-1!important;grid-row:3!important;width:100%!important;margin:0!important}
.v42PickChip{justify-self:end;display:inline-flex;align-items:center;gap:4px;min-height:30px;padding:0 11px;border:1px dashed color-mix(in srgb,var(--v42-accent) 70%,transparent);border-radius:99px;background:none;color:var(--v42-accent);font:inherit;font-size:12.5px;font-weight:800;white-space:nowrap;cursor:pointer}
/* «Трибуна»: «Мой сезон» on a dark poster (both themes), the orange «Играть», the cards of today's games */
html.v42 :is(.v42Season,#v42Deck){position:relative;border:0;border-radius:22px;background:radial-gradient(120% 80% at 100% -8%,rgba(255,90,0,.38),transparent 55%),linear-gradient(165deg,#1f1528,#0c0d14 72%);color:#fff;box-shadow:0 16px 38px rgba(0,0,0,.3)}
html.v42 :is(.v42Season,#v42Deck)::before{content:"";position:absolute;inset:0;border-radius:22px;border:1px solid rgba(255,138,61,.3);pointer-events:none}
.v42Season .v42CardHead b{font-size:19px;color:#fff}
.v42Season .v42CardHead span{color:#c3c6d4}
.v42Nums{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}
.v42Nums div{display:grid;gap:2px;justify-items:center;padding:10px 4px;border-radius:14px;background:rgba(255,255,255,.07);text-align:center}
.v42Nums b{font-size:25px;font-weight:900;line-height:1.05}
.v42Nums div:first-child b{color:#ff9a57}
.v42Nums small{font-size:11px;font-weight:700;line-height:1.2;color:#c3c6d4}
.v42Lvl{height:8px;border-radius:99px;background:rgba(255,90,0,.22);overflow:hidden}
.v42Lvl i{display:block;height:100%;border-radius:99px;background:linear-gradient(90deg,#ff8a3d,#ff5a00)}
.v42Season .v42Note{color:#c3c6d4}
.v42Form{display:flex;align-items:center;gap:4px;flex-wrap:wrap;font-size:12px;font-weight:700;color:#c3c6d4}
.v42Form i{width:9px;height:9px;border-radius:3px;background:rgba(255,255,255,.18)}
.v42Form i.w{background:#ff7a26}
.v42Form span{margin-right:4px}
.v42Play{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:12px;width:100%;padding:15px 16px;border:0;border-radius:18px;background:#ff5a00;color:#fff;font:inherit;text-align:left;cursor:pointer;-webkit-tap-highlight-color:transparent}
.v42Play b{display:block;font-size:17px;font-weight:900}
.v42Play small{display:block;margin-top:2px;font-size:13px;font-weight:700;color:#ffe3d1}
.v42Play em{font-style:normal;font-size:15px;font-weight:900;white-space:nowrap}
.v42Play.done{background:var(--v42-card);border:1px solid var(--v42-line);color:var(--v42-ink)}
.v42Play.done small{color:var(--v42-muted)}
.v42Play.done em{color:var(--v42-accent)}
/* the cards: the page under them is hidden, one game takes the screen */
html.v42Root.v42DeckOpen[data-v42-tab="game"] #view{display:none!important}
#v42Deck{display:grid;gap:16px;padding:16px 14px 18px;touch-action:pan-y}
.v42DeckTop{display:flex;align-items:center;justify-content:space-between;gap:10px}
.v42DeckTop button{min-height:36px;padding:0 4px;border:0;background:none;color:#ff9a57;font:inherit;font-size:15px;font-weight:800;cursor:pointer}
.v42DeckTop span{font-size:13px;font-weight:800;color:#c3c6d4}
.v42Steps{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);gap:5px}
.v42Steps i{height:5px;border-radius:9px;background:rgba(255,255,255,.16)}
.v42Steps i.my{background:#ff5a00}
.v42Steps i.on{background:#fff}
.v42When{text-align:center;font-size:12px;font-weight:900;letter-spacing:1.2px;text-transform:uppercase;color:#ff9a57}
.v42Duel{display:grid;grid-template-columns:minmax(0,1fr) auto minmax(0,1fr);align-items:center;gap:8px;text-align:center}
.v42Duel div{display:grid;justify-items:center;gap:8px;min-width:0}
.v42Duel img{width:78px;height:78px;object-fit:contain;filter:drop-shadow(0 6px 14px rgba(0,0,0,.45))}
.v42Duel b{font-size:15.5px;font-weight:900;line-height:1.2;overflow-wrap:anywhere}
.v42Duel>span{font-size:15px;font-weight:900;color:#9094a8}
#v42Deck .v29Slot{margin:0}
#v42Deck .v29Vote .v29Btns{display:grid!important;grid-template-columns:1fr 1fr!important;gap:10px!important}
#v42Deck .v29Vote .v29Btn{min-height:58px;border:1px solid rgba(255,255,255,.2)!important;border-radius:16px;background:rgba(255,255,255,.07)!important;color:#fff!important;font-size:15px}
#v42Deck .v29Vote .v29Btn img{width:22px;height:22px}
#v42Deck .v29Btn[aria-pressed="true"]{border-color:#ff5a00!important;background:#ff5a00!important}
#v42Deck .v29Vote .v29Line{display:block!important}
#v42Deck :is(.v29Done,.v29DoneT,.v29Fact,.v29Mid,.v29Line,.v29Pc){color:#fff!important}
#v42Deck .v29Done{background:rgba(255,90,0,.14)!important}
#v42Deck .v29Edit{background:rgba(255,255,255,.08)!important;color:#ff9a57!important}
#v42Deck .v29ScOpen{color:#ff9a57!important}
/* the partner's plaque keeps its own light card on the dark cards, as in the lists */
#v42Deck .v29Offer{background:#fff6ef!important;color:#0c0d14!important;border-color:#ffd2b3!important}
.v42DeckNav{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.v42DeckNav button{min-height:46px;border:1px solid rgba(255,255,255,.18);border-radius:14px;background:none;color:#fff;font:inherit;font-size:14.5px;font-weight:800;cursor:pointer}
.v42DeckNav button.go{border-color:#ff5a00;background:#ff5a00}
.v42DeckNav button:disabled{opacity:.35;cursor:default}.v42DeckNav button:empty{visibility:hidden}
#v42Deck .v42Note{color:#a9adbf;text-align:center}
/* «Мой сезон» says the level, the streak and the place: the same lines of the older profile card are not repeated under it */
html.v42Root.v42Season[data-v42-tab="game"] #v29Me .v29Prof>:is(.k,.top,.xp,.v29Bar,.v29Stats,.v29Streak){display:none!important}
.v42Note{margin:0;font-size:12.5px;font-weight:600;line-height:1.4;color:var(--v42-muted)}
.v42Row{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:12px;width:100%;padding:13px 14px;border:1px solid var(--v42-line);border-radius:16px;background:var(--v42-card);color:var(--v42-ink);font:inherit;text-align:left;cursor:pointer}
.v42Row b{display:block;font-size:15px;font-weight:800}
.v42Row small{display:block;margin-top:2px;font-size:12px;font-weight:600;line-height:1.35;color:var(--v42-muted)}
.v42Switch{position:relative;width:46px;height:28px;border-radius:99px;background:var(--v42-chip);border:1px solid var(--v42-line);transition:background .15s}
.v42Switch::after{content:"";position:absolute;left:3px;top:3px;width:20px;height:20px;border-radius:50%;background:#fff;box-shadow:0 1px 4px rgba(0,0,0,.35);transition:transform .15s}
.v42Row[aria-checked="true"] .v42Switch{background:#ff5a00;border-color:#ff5a00}
.v42Row[aria-checked="true"] .v42Switch::after{transform:translateX(18px)}
`;
    document.head.appendChild(style);
  }

  // ---- the frame: the title above the page and the bar below it ---------------------------------------------------------------
  function frame() {
    const view = document.getElementById("view");
    if (view && !document.getElementById("v42Top")) {
      const top = document.createElement("header");
      top.id = "v42Top";
      // «Главное» starts with our logo (the owner, 2026-12-21); the card of the tournament (v44) stands right under it
      top.innerHTML = '<span class="v42Logo" role="img" aria-label="Home of Hockey"></span><div class="v42Head"><small>Home of Hockey</small><b id="v42Title"></b></div><div id="v42Bar"></div>';
      view.before(top);
      top.addEventListener("click", onBar);
    }
    if (document.body && !document.getElementById("v42Nav")) {
      const nav = document.createElement("nav");
      nav.id = "v42Nav";
      nav.setAttribute("aria-label", "Разделы");
      nav.innerHTML = TABS.map((t) => `<button type="button" data-v42-tab="${t.id}"><svg viewBox="0 0 24 24" aria-hidden="true">${ICON[t.id]}</svg><span>${t.label}</span></button>`).join("");
      nav.addEventListener("click", (e) => {
        const b = e.target && e.target.closest ? e.target.closest("[data-v42-tab]") : null;
        if (b) { e.preventDefault(); go(b.dataset.v42Tab); }
      });
      document.body.appendChild(nav);
    }
  }

  // A tab switch (2026-12-14, the owner: "for one frame it shows all the tabs at once, then switches"): the old app first draws
  // its own placeholder («Загрузка…» in the old style), the header strips of the new tab come a moment later, and the page jumped
  // through all of that. Now the state of the new tab is set before the old button is pressed, and the page stays hidden until
  // the new tab has real content (at most GOING_MS), then it fades in at once.
  //
  // v48 («полоска сверху»; 2026-12-28, the owner: «полоса должна заполняться по мере того, как загружается страница», the page changes only
  // after that). The old app draws its «Загрузка…» at once, then the content, and every layer adds its part at its own moment. Now (with
  // window.HOHV48) the old screen stays, the new tab is made out of sight, and HOHV48.load shows it whole when the line is at the end.
  // The old screen is a picture of it (tabStart), or the page of МЧМ itself (v44), which leaves only then.
  const GOING_MS = 1400;
  const LOADING = ".empty,.v15Loading,.loading,.v42Wait";
  function ready(tab) {
    const view = document.getElementById("view");
    if (!view) return true;
    const real = [...view.children].some((c) => !c.matches(LOADING));
    if (!real) return false;
    if (tab === "home") return Boolean(view.querySelector(".v27Home")) && !view.querySelector(".v27Skel");
    // «Загрузка…» of an older layer next to the blocks that are there already
    if ([...view.querySelectorAll(LOADING)].some((x) => /^\s*Загру/.test(x.textContent))) return false;
    if (tab === "matches") return Boolean(view.querySelector(".v19Archive,.v19BroadcastList,.v19Cal"));
    if (tab === "game") {
      if (st.busy && !st.slate) return false; // today's games of the cards
      if (st.meBusy && !st.me) return false; // «Мой сезон»
      const w = window.HOHV37 && window.HOHV37.state;
      if (w && w.busy && !w.d) return false; // the question of the week comes on top
    }
    if (tab === "me" && st.meBusy && !st.me) return false;
    return true;
  }
  // The blocks of the page as they stand: when all of the last time are there again, the tab is whole and need not wait for the answers
  // that only refresh it.
  const seen = {};
  function blocks() {
    const view = document.getElementById("view"), home = view && view.querySelector(":scope>.v27Home");
    const out = new Set([...((home || view) ? (home || view).children : []), ...document.querySelectorAll("#v42Bar>*,#v42Top>[id]")].filter((x) => !x.hidden && !x.matches(LOADING))
      .map((x) => x.id || x.dataset.sec || String(x.className).split(" ")[0] || x.tagName));
    if (view && !view.querySelector(".v29Slot:empty")) out.add("votes");
    return out;
  }
  const known = (key) => { if (!seen[key]) return false; const now = blocks(); return [...seen[key]].every((x) => now.has(x)); };
  const keyOf = (id) => (id === "table" ? st.sub : id);
  // the html marks of the tab (they choose what #view shows): kept as they were while the picture of the old screen is up
  const ghosting = () => Boolean(window.HOHV48 && window.HOHV48.ghosting && window.HOHV48.ghosting());
  function settle() {
    const g = st.going;
    if (!g) return;
    if (g.load) return; // v48 shows it
    if (Date.now() - g.at < GOING_MS && (oldTab() !== g.old || !ready(g.tab))) return;
    st.going = null;
    root.classList.remove("v42Going");
  }
  S.settle = settle;

  function go(id) {
    const t = TABS.find((x) => x.id === id);
    if (!t) return;
    const old = id === "table" ? st.sub : t.old;
    const same = atRoot() && oldTab() === old;
    const M = window.HOHV48, W = window.HOHV44;
    const held = Boolean(W && W.state && W.state.hold); // the page of МЧМ is the old screen, it stays by itself
    const moved = id !== st.tab || held;
    const busy = Boolean(M && M.going());
    const load = Boolean(M && M.load && (moved || !same || busy));
    if (load && !busy && !held) seen[keyOf(st.tab === "table" ? oldTab() : st.tab)] = blocks(); // the page the person leaves is whole
    st.deck = null; // a tap on any tab closes the cards, a tap on «Трибуна» itself leads back to its first screen
    // the picture is taken before the page goes to the top
    if (load && !held) M.tabStart();
    st.tab = id;
    if (!ghosting()) root.dataset.v42Tab = id;
    try { window.scrollTo(0, 0); } catch {}
    if (!same || load) {
      const going = (st.going = { tab: id, old, from: atRoot() ? oldTab() : "", at: Date.now(), load });
      if (load) {
        const mine = () => { if (st.going === going) st.going = null; };
        M.load({
          root: () => document.querySelector(".app") || document.getElementById("view"),
          ready: () => oldTab() === old && ready(id),
          known: () => known(keyOf(id)),
          drop: mine,
          show: () => { mine(); if (W && W.release) W.release(); sync(); },
        });
      } else {
        root.classList.add("v42Going");
        setTimeout(() => sync(), GOING_MS + 20);
      }
      const b = same ? null : oldButton(old);
      if (b) b.click();
    }
    sync();
  }
  S.go = go;

  // the old tab is the truth: older layers and links (startapp, ?go=) press the old buttons themselves
  function derive() {
    const cur = oldTab();
    if (st.going) {
      if (cur === st.going.from && cur !== st.going.old) return; // the switch in progress knows its tab; the old app may not have switched yet
      if (cur !== st.going.old) { // someone else pressed another tab
        const had = st.going.load;
        st.going = null;
        root.classList.remove("v42Going");
        if (had && window.HOHV48) setTimeout(() => { if (!st.going) window.HOHV48.cancel(); }, 0);
      }
      else return;
    }
    if (cur === "games") st.tab = "home";
    else if (cur === "broadcasts") st.tab = "matches";
    else if (cur === "teams" || cur === "players") { st.tab = "table"; st.sub = cur; }
    else if (cur === "follows" && st.tab !== "game" && st.tab !== "me") st.tab = "game";
  }

  // ---- today's games for the predictions --------------------------------------------------------------------------------------
  async function loadSlate() {
    if (st.busy || typeof H.api !== "function") return;
    st.busy = true;
    try {
      await null; // never finish inside the sync() that started the load
      const d = await H.api(SLATE);
      if (d && Array.isArray(d.games)) st.slate = d;
    } catch {} finally {
      st.slateAt = Date.now();
      st.busy = false;
      sync();
    }
  }
  const clock = (iso) => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? "" : `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; };
  const todo = () => (st.slate && st.slate.signed_in ? st.slate.games.filter((g) => g && g.open && !g.my).length : 0);
  function leftText(iso, now) {
    const ms = new Date(iso).getTime() - now;
    if (!(ms > 0) || ms > 24 * 3600000) return "";
    const min = Math.max(1, Math.round(ms / 60000)), h = Math.floor(min / 60), m = min % 60;
    return h ? `через ${h} ч${m ? ` ${m} мин` : ""}` : `через ${m} мин`;
  }
  S.leftText = leftText;

  // ---- «Трибуна» -----------------------------------------------------------------------------------------------------------------
  const slateGames = () => (st.slate ? st.slate.games.filter((g) => g && g.game_pk && g.away && g.home) : []);
  // «Мой сезон»: what the older profile card says in small type, said big — the place of the week, the streak, the accuracy
  function seasonHtml() {
    const me = st.me;
    if (!me || me.guest || !me.level) return "";
    const lv = me.level, wk = me.ranks && me.ranks.week, acc = me.stats && me.stats.accuracy;
    const streak = me.streak ? Number(me.streak.current) || 0 : 0;
    const next = lv.next ? `До уровня ${esc(lv.next.n)}${lv.next.name ? ` · ${esc(lv.next.name)}` : ""}: ${esc(lv.to_next)} XP` : "Высший уровень";
    const recent = Array.isArray(me.recent) ? me.recent.slice(0, 10).reverse() : [];
    const won = recent.filter((r) => r && r.result === "win").length;
    const form = recent.length ? `<div class="v42Form"><span>Последние ${recent.length}: угадано ${won}</span>${recent.map((r) => `<i class="${r && r.result === "win" ? "w" : ""}" title="${esc(`${r.away_tri || ""}–${r.home_tri || ""}`)}"></i>`).join("")}</div>` : "";
    return `<section class="v42Card v42Season"><div class="v42CardHead"><b>Мой сезон</b><span>${esc(`Ур. ${lv.n}${lv.name ? ` · ${lv.name}` : ""}`)}</span></div>`
      + `<div class="v42Nums"><div><b>${wk && wk.rank ? `#${esc(wk.rank)}` : "—"}</b><small>место за неделю</small></div><div><b>${streak}</b><small>серия угаданных</small></div><div><b>${acc == null ? "—" : `${esc(acc)}%`}</b><small>точность</small></div></div>`
      + `<div class="v42Lvl" aria-hidden="true"><i style="width:${Math.round(Math.max(0, Math.min(1, Number(lv.progress) || 0)) * 100)}%"></i></div><p class="v42Note">${next}</p>${form}</section>`;
  }
  // «Прогнозы на сегодня»: one button instead of the second list of today's games
  function playHtml() {
    const sl = st.slate;
    if (!sl) return st.slateAt ? "" : '<p class="v42Note v42Wait">Загружаем матчи…</p>';
    const games = slateGames();
    if (!games.length) return '<section class="v42Card"><div class="v42CardHead"><b>Прогнозы на сегодня</b></div><p class="v42Note">Сегодня матчей нет. Загляните завтра.</p></section>';
    const open = games.filter((g) => g.open), left = todo();
    let sub = `${games.length} ${plural(games.length, "матч", "матча", "матчей")}`;
    if (sl.signed_in && open.length) sub = left ? `Осталось ${left} из ${open.length}` : "Все прогнозы сделаны ✓";
    const first = open.map((g) => leftText(g.start, Date.now())).find(Boolean);
    if (first && (left || !sl.signed_in)) sub += ` · первый ${first}`;
    const done = sl.signed_in && open.length && !left;
    return `<button type="button" class="v42Play${done ? " done" : ""}" data-v42-play><span><b>Прогнозы на сегодня</b><small>${esc(sub)}</small></span><em>${done || !open.length ? "Смотреть ›" : "Играть ›"}</em></button>`;
  }
  // the cards: one game a screen; the vote inside is drawn by the predictions layer in its slot
  function deckHtml() {
    const games = slateGames();
    const i = Math.max(0, Math.min(games.length - 1, st.deck));
    const g = games[i];
    if (!g) return "";
    const steps = games.map((x, k) => `<i class="${k === i ? "on" : x.my ? "my" : ""}"></i>`).join("");
    const started = g.state && g.state !== "FUT" && g.state !== "PRE";
    const when = started ? (g.state === "OFF" || g.state === "FINAL" ? "Матч завершён" : "Матч идёт") : [`Сегодня ${clock(g.start)}`, leftText(g.start, Date.now())].filter(Boolean).join(" · ");
    const team = (t) => `<div><img src="${esc(t.logo || "")}" alt=""><b>${esc(t.name_ru || t.tri || "")}</b></div>`;
    const last = i === games.length - 1;
    return `<section id="v42Deck" data-v42-at="${i}" aria-label="Прогнозы на сегодня"><div class="v42DeckTop"><button type="button" data-v42-deck="close">‹ Трибуна</button><span>Матч ${i + 1} из ${games.length}</span></div>`
      + `<div class="v42Steps" aria-hidden="true">${steps}</div><div class="v42When">${esc(when)}</div><div class="v42Duel">${team(g.away)}<span>vs</span>${team(g.home)}</div>`
      + `<div class="v29Slot v29CardSlot" data-v29-game="${esc(g.game_pk)}"></div>`
      + `<div class="v42DeckNav"><button type="button" data-v42-deck="prev"${i ? "" : " disabled"}>${i ? `‹ Матч ${i}` : ""}</button><button type="button" class="${g.my || !g.open ? "go" : ""}" data-v42-deck="${last ? "close" : "next"}">${last ? "Готово" : "Дальше ›"}</button></div>`
      + '<p class="v42Note">Победа с учётом овертайма и буллитов. Выбор можно менять до начала матча.</p></section>';
  }
  function openDeck(at) {
    const games = slateGames();
    if (!games.length) return;
    st.deck = Math.max(0, Math.min(games.length - 1, at));
    try { window.scrollTo(0, 0); } catch {}
    sync();
  }
  // the first game still to predict, else the first one
  const firstTodo = () => { const games = slateGames(); const k = games.findIndex((g) => g.open && !g.my); return k < 0 ? 0 : k; };
  // the block is rebuilt only when what it shows changes: the vote buttons inside belong to the predictions layer
  const gameKey = () => { const sl = st.slate; return sl ? `${sl.signed_in ? 1 : 0}|${sl.games.map((g) => `${g.game_pk}:${g.open ? 1 : 0}:${g.my ? 1 : 0}:${g.state || ""}`).join(",")}` : `wait${st.slateAt ? 1 : 0}`; };

  // ---- «Профиль» (was «Я» until 2026-12-14: the owner found a lone «Я» on top odd): who I am, my level, the settings ----------
  const ME_V22 = "/api/telegram-center-v22/me", ME_V29 = "/api/telegram-center-v29/me";
  const signedIn = () => { const a = window.HOHAuth; return a && typeof a.signedIn === "function" ? Boolean(a.signedIn()) : Boolean(window.Telegram && window.Telegram.WebApp && window.Telegram.WebApp.initData); };
  async function loadMe() {
    if (st.meBusy || typeof H.api !== "function") return;
    st.meBusy = true;
    try {
      await null;
      if (!signedIn()) { st.me = { guest: true }; return; }
      const [a, b] = await Promise.all([H.api(ME_V22).catch(() => null), H.api(ME_V29).catch(() => null)]);
      st.me = { guest: false, profile: (a && a.profile) || null, user: (a && a.user) || null, level: (b && b.level) || null, streak: (b && b.streak) || null, stats: (b && b.stats) || null, ranks: (b && b.ranks) || null, recent: (b && b.recent) || [] };
    } catch {} finally {
      st.meAt = Date.now();
      st.meBusy = false;
      sync();
    }
  }
  function profileHtml() {
    const me = st.me;
    if (!me) return '<section class="v42Me v42Wait" aria-busy="true"><span class="v42Av"></span><span class="v42MeText"><b>Профиль</b><small>Загружаем…</small></span></section>';
    if (me.guest) {
      const btn = window.HOHAuth && typeof window.HOHAuth.button === "function" ? window.HOHAuth.button("Войти через Telegram") : "";
      return `<section class="v42Me guest"><span class="v42Av" aria-hidden="true">?</span><span class="v42MeText"><b>Гость</b><small>Войдите, чтобы прогнозы, огоньки и уровень сохранялись</small></span>${btn ? `<div class="v42MeLogin">${btn}</div>` : ""}</section>`;
    }
    const tg = (window.HOHAuth && typeof window.HOHAuth.user === "function" && window.HOHAuth.user()) || me.user || {};
    const p = me.profile || {};
    const name = p.display_username || [tg.first_name, tg.last_name].filter(Boolean).join(" ") || tg.username || "Болельщик";
    const photo = p.avatar_url || tg.photo_url || "";
    const av = photo ? `<span class="v42Av"><img src="${esc(photo)}" alt=""></span>` : `<span class="v42Av" aria-hidden="true">${esc(String(name).trim().charAt(0).toUpperCase() || "?")}</span>`;
    const bits = [];
    if (tg.username && tg.username !== name) bits.push(`@${tg.username}`);
    if (me.level && me.level.n) bits.push(/уровень/i.test(me.level.name || "") ? String(me.level.name).toLowerCase() : `уровень ${me.level.n}${me.level.name ? ` · ${me.level.name}` : ""}`);
    const fire = me.streak && Number(me.streak.current) > 0 ? `<em class="v42Streak">🔥 ${Number(me.streak.current)}</em>` : "";
    const fav = p.favorite_team_tri ? `<img class="v42Fav" src="https://assets.nhle.com/logos/nhl/svg/${esc(p.favorite_team_tri)}_light.svg" alt="${esc(p.favorite_team_tri)}">` : "";
    return `<section class="v42Me">${av}<span class="v42MeText"><b>${esc(name)}</b><small>${fav}<span>${esc(bits.join(" · ")) || "Home of Hockey"}</span>${fire}</small></span><button type="button" class="v42MeEdit" data-v42-edit>Настроить</button></section>`;
  }
  const seasonKey = () => { const me = st.me; return me && !me.guest && me.level ? JSON.stringify([me.level.n, me.level.xp, me.streak && me.streak.current, me.ranks && me.ranks.week && me.ranks.week.rank, me.stats && me.stats.accuracy, (me.recent || []).map((r) => r && r.result).join("")]) : me ? "none" : "wait"; };
  const meKey = () => { const me = st.me; return me ? JSON.stringify([me.guest, me.profile && [me.profile.display_username, me.profile.avatar_url, me.profile.favorite_team_tri], me.level && me.level.n, me.streak && me.streak.current]) : "wait"; };

  const noSpoilers = () => root.classList.contains("hohNoSpoilers") || Boolean(document.querySelector("#v21SpoilerToggle.on"));
  function meHtml() {
    const on = noSpoilers();
    return `<button type="button" class="v42Row" role="switch" aria-checked="${on ? "true" : "false"}" data-v42-spoilers><span><b>Режим без спойлеров</b><small>Счёт и результаты скрыты, пока вы не посмотрели матч</small></span><span class="v42Switch" aria-hidden="true"></span></button>`;
  }

  const WD = ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"];
  const CAL = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/></svg>';
  function weekHtml() {
    const days = [...document.querySelectorAll("#view .v19Cal .v19Day[data-v19-date]")];
    if (!days.length) return "";
    const pick = days.find((d) => d.classList.contains("sel")) || days.find((d) => d.classList.contains("today")) || days[0];
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(pick.dataset.v19Date || "");
    if (!m) return "";
    const utc = (x) => Date.UTC(Number(x[1]), Number(x[2]) - 1, Number(x[3]));
    const base = utc(m);
    // around today the strip is "yesterday, today and five days ahead"; any other week starts on its Monday
    const now = days.find((d) => d.classList.contains("today"));
    const tm = now ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(now.dataset.v19Date || "") : null;
    const near = tm ? utc(tm) - 86400000 : NaN;
    const start = base >= near && base <= near + 6 * 86400000 ? near : base - ((new Date(base).getUTCDay() + 6) % 7) * 86400000;
    const byDate = new Map(days.map((d) => [d.dataset.v19Date, d]));
    let out = "";
    for (let i = 0; i < 7; i += 1) {
      const at = new Date(start + i * 86400000);
      const iso = at.toISOString().slice(0, 10);
      const d = byDate.get(iso);
      const count = d ? (d.querySelector(".v19Count") || {}).textContent || "" : "";
      const cls = [d && d.classList.contains("sel") ? "sel" : "", d && d.classList.contains("today") ? "today" : ""].filter(Boolean).join(" ");
      out += `<button type="button" class="${cls}" data-v42-date="${iso}"${d ? "" : " disabled"}${cls.includes("sel") ? ' aria-pressed="true"' : ""}><small>${WD[(at.getUTCDay() + 6) % 7]}</small><b>${Number(iso.slice(8))}</b><em>${esc(count.trim() || "·")}</em></button>`;
    }
    return `<div class="v42Week" id="v42Week">${out}<button type="button" class="v42Month${st.cal ? " on" : ""}" data-v42-month aria-expanded="${st.cal ? "true" : "false"}" aria-label="Календарь месяца">${CAL}<small>месяц</small></button></div>`;
  }

  function onBar(e) {
    const t = e.target && e.target.closest ? e.target : null;
    if (!t) return;
    const seg = t.closest("[data-v42-sub]");
    if (seg) { st.sub = seg.dataset.v42Sub; go("table"); return; }
    const day = t.closest("[data-v42-date]");
    if (day) {
      const d = document.querySelector(`#view .v19Cal .v19Day[data-v19-date="${day.dataset.v42Date}"]`);
      st.cal = false;
      if (d) d.click();
      sync();
      return;
    }
    if (t.closest("[data-v42-edit]")) {
      const b = document.getElementById("v22OpenProfile");
      if (b) b.click();
      return;
    }
    if (t.closest("[data-v42-month]")) { st.cal = !st.cal; sync(); return; }
    if (t.closest("[data-v42-play]")) { openDeck(firstTodo()); return; }
    const deck = t.closest("[data-v42-deck]");
    if (deck && st.deck != null) {
      const step = deck.dataset.v42Deck;
      if (step === "close") { st.deck = null; try { window.scrollTo(0, 0); } catch {} sync(); }
      else openDeck(st.deck + (step === "prev" ? -1 : 1));
      return;
    }
    if (t.closest("[data-v42-spoilers]")) {
      const b = document.getElementById("v21SpoilerToggle");
      if (b) b.click();
      setTimeout(sync, 30);
    }
  }

  // «Матчи»: a row without my prediction gets «＋ Прогноз», which leads to the game in «Игра» (the buttons themselves live there)
  function paintMarks() {
    if (st.tab !== "matches") return;
    document.querySelectorAll("#view .v19Broadcast[data-v19-game]").forEach((row) => {
      const slot = row.querySelector(".v29CardSlot");
      const want = Boolean(slot && slot.querySelector(".v29Vote:not([data-v29-stage]) .v29Btns"));
      let chip = row.querySelector(".v42PickChip");
      if (want && !chip) {
        chip = document.createElement("button");
        chip.type = "button";
        chip.className = "v42PickChip";
        chip.innerHTML = '<span aria-hidden="true">＋</span> Прогноз';
        slot.after(chip);
      } else if (!want && chip) chip.remove();
      if (chip && want) {
        // a game of today leads to its card in «Трибуна»; a game of another day opens the match, where its vote is
        const today = slateGames().some((g) => String(g.game_pk) === String(row.dataset.v19Game));
        if (today && chip.dataset.v42Pick !== row.dataset.v19Game) chip.dataset.v42Pick = row.dataset.v19Game;
        else if (!today && chip.dataset.v42Pick) delete chip.dataset.v42Pick;
      }
    });
  }
  // «＋ Прогноз» from «Матчи»: the cards open on that very game
  function focusPick() {
    if (!st.focus || st.tab !== "game" || st.going || !st.slate) return;
    const k = slateGames().findIndex((g) => String(g.game_pk) === String(st.focus));
    st.focus = null;
    openDeck(k < 0 ? firstTodo() : k);
  }

  function paintBar(atTop) {
    const bar = document.getElementById("v42Bar");
    if (!bar || !atTop) return;
    if (st.tab === "table") {
      setHtml(bar, `<div class="v42Seg" role="tablist">${[["teams", "Команды"], ["players", "Игроки"]].map(([id, label]) => `<button type="button" role="tab" data-v42-sub="${id}" class="${st.sub === id ? "on" : ""}" aria-selected="${st.sub === id ? "true" : "false"}">${label}</button>`).join("")}</div>`);
    } else if (st.tab === "matches") {
      // today's games tell which «＋ Прогноз» leads to the cards
      if (!st.busy && (!st.slateAt || Date.now() - st.slateAt > FRESH_MS)) loadSlate();
      setHtml(bar, weekHtml());
    } else if (st.tab === "game") {
      if (!st.busy && (!st.slateAt || Date.now() - st.slateAt > FRESH_MS)) loadSlate();
      if (!st.meBusy && (!st.meAt || Date.now() - st.meAt > FRESH_MS)) loadMe();
      if (st.deck != null && !slateGames().length) st.deck = null;
      const key = st.deck != null ? `deck|${st.deck}|${gameKey()}` : `game|${gameKey()}|${seasonKey()}`;
      if (bar.dataset.v42Html !== key) { bar.innerHTML = st.deck != null ? deckHtml() : seasonHtml() + playHtml(); bar.dataset.v42Html = key; }
    } else if (st.tab === "me") {
      if (!st.meBusy && (!st.meAt || Date.now() - st.meAt > FRESH_MS)) loadMe();
      const key = `me|${meKey()}|${noSpoilers() ? 1 : 0}`;
      if (bar.dataset.v42Html !== key) { bar.innerHTML = profileHtml() + meHtml(); bar.dataset.v42Html = key; }
    } else {
      setHtml(bar, "");
    }
  }

  // ---- the match of the day: how long until the puck drops -------------------------------------------------------------------
  function paintHero() {
    const hero = document.querySelector("#view .v27Hero[data-game]");
    if (!hero) return;
    if (!st.slate && !st.busy && !st.slateAt) loadSlate();
    const mid = hero.querySelector(".v27HeroMid");
    if (!mid) return;
    const g = st.slate ? st.slate.games.find((x) => x && Number(x.game_pk) === Number(hero.dataset.game)) : null;
    const text = g && g.state === "FUT" ? leftText(g.start, Date.now()) : "";
    let el = mid.querySelector(".v42Count");
    if (!text) { if (el) el.remove(); return; }
    if (!el) { el = document.createElement("span"); el.className = "v42Count"; mid.appendChild(el); }
    if (el.textContent !== text) el.textContent = text;
  }

  function marks() {
    if (root.dataset.v42Tab !== st.tab) root.dataset.v42Tab = st.tab;
    const calOpen = st.cal && st.tab === "matches";
    if (root.classList.contains("v42CalOpen") !== calOpen) root.classList.toggle("v42CalOpen", calOpen);
    const deckOpen = st.deck != null && st.tab === "game";
    if (root.classList.contains("v42DeckOpen") !== deckOpen) root.classList.toggle("v42DeckOpen", deckOpen);
    const season = st.tab === "game" && Boolean(document.querySelector("#v42Bar .v42Season"));
    if (root.classList.contains("v42Season") !== season) root.classList.toggle("v42Season", season);
  }
  function sync() {
    frame();
    derive();
    const atTop = atRoot();
    if (root.classList.contains("v42Root") !== atTop) root.classList.toggle("v42Root", atTop);
    if (!ghosting()) marks();
    const t = TABS.find((x) => x.id === st.tab) || TABS[0];
    const title = document.getElementById("v42Title");
    if (title && title.textContent !== t.title) title.textContent = t.title;
    const n = todo();
    document.querySelectorAll("#v42Nav [data-v42-tab]").forEach((b) => {
      const on = b.dataset.v42Tab === st.tab;
      if (b.classList.contains("on") !== on) b.classList.toggle("on", on);
      if (on) { if (b.getAttribute("aria-current") !== "page") b.setAttribute("aria-current", "page"); } else if (b.hasAttribute("aria-current")) b.removeAttribute("aria-current");
      if (b.dataset.v42Tab === "game") {
        const badge = b.querySelector("i");
        if (n > 0) { if (!badge) b.insertAdjacentHTML("beforeend", `<i aria-label="прогнозов не сделано: ${n}">${n}</i>`); else if (badge.textContent !== String(n)) badge.textContent = String(n); }
        else if (badge) badge.remove();
      }
    });
    paintBar(atTop);
    if (!ghosting()) marks();
    paintMarks();
    paintHero();
    settle();
    focusPick();
  }
  S.sync = sync;

  css();
  root.classList.add("v42");
  let pending = null;
  const soon = (ms) => { if (pending) return; pending = setTimeout(() => { pending = null; sync(); }, ms); };
  if (typeof MutationObserver === "function" && document.body) new MutationObserver(() => {
    if (st.going) sync(); else soon(80);
  }).observe(document.body, { childList: true, subtree: true });
  // on window: several older layers stop the event on document before it could reach a listener there
  window.addEventListener("click", (e) => {
    const t = e.target && e.target.closest ? e.target : null;
    if (!t) return;
    const chip = t.closest("[data-v42-pick]");
    if (chip) {
      // the row would open the match: the chip is a way to the prediction instead
      e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
      st.focus = chip.dataset.v42Pick;
      go("game");
      return;
    }
    if (t.closest("[data-v29-pick],[data-v29-sc-save],[data-v29-skip]")) setTimeout(() => { st.slateAt = 0; loadSlate(); }, 1500);
    else if (t.closest(".v19Cal [data-v19-date]")) { st.cal = false; setTimeout(sync, 60); }
    else setTimeout(sync, 60);
  }, true);
  // the cards follow a finger: a swipe to the left is the next game, to the right the previous one
  let touch = null;
  document.addEventListener("touchstart", (e) => {
    const p = e.touches && e.touches[0];
    touch = p && e.target && e.target.closest && e.target.closest("#v42Deck") ? { x: p.clientX, y: p.clientY } : null;
  }, { passive: true });
  document.addEventListener("touchend", (e) => {
    const p = e.changedTouches && e.changedTouches[0];
    if (!touch || !p || st.deck == null) { touch = null; return; }
    const dx = p.clientX - touch.x, dy = p.clientY - touch.y;
    touch = null;
    if (Math.abs(dx) < 60 || Math.abs(dx) < 1.5 * Math.abs(dy)) return;
    const next = st.deck + (dx < 0 ? 1 : -1);
    if (next >= 0 && next < slateGames().length) openDeck(next);
  }, { passive: true });
  setInterval(paintHero, 30000);
  sync();
}
