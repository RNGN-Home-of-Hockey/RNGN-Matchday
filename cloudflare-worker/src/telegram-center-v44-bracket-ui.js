// Live Center v44 on the screen: the tab «МЧМ» of its own in the bar below (the owner, 2026-12-21) and a card on «Главное».
//   Матчи    the stars and their next games (telegram-center-v44-stars.js), the goals of the last game day (the feed of «Главное», v27) and who wins: one tap on a team saves it, the exact score is asked after it and may be skipped, as on the match of the day
//            (the owner, 2026-12-21). May be changed until the game starts
//   Сетка    one bracket for the whole tournament, final once saved; the picture for a story
//   Рейтинг  the fans against the commentators · Сборные  the rosters and the players (data: telegram-center-v45)
// The page lies over the app and under the bar, so the older layers know nothing about it.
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
  // view: m | b | t | s · step of the bracket: grp | po | pic · b: the bracket on the screen · d: the answer of the server
  // stars: the strip of the players · goals: the goals of the last game day · g: the games · gSkew: the clock of the server minus the one of the phone · gStep: the open step of a game, no → pick | score
  // sc: the scores typed but not saved · gSaving: the guesses on their way, gRev grows with each · gLogin: the guess that waits for the sign-in
  //  other: the bracket of another person · data: the answers of v45
  // wait: the page is made out of sight, the old tab is still on the screen · hold: another tab is on its way, the page stays until it is whole
  const st = { open: false, past: false, wait: false, hold: false, view: "m", step: "grp", b: null, d: null, at: 0, busy: false, stars: null, starsAt: 0, goals: null, goalsAt: 0, g: null, gAt: 0, gBusy: false, gSkew: null, gRev: 0, gStep: {}, sc: {}, gLogin: null, gNote: {}, gSaving: {},
    board: null, boardAt: 0, boardBusy: false, other: null, team: null, player: null, data: {}, manGoals: {}, teamTop: 0, note: "", login: false, ask: false };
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
  S.flags = uri; // «Админка» (v51) draws them too
  const flag = (k) => `<img class="v44F" src="${uri[k]}" alt="">`;

  function css() {
    if (document.getElementById("v44css")) return;
    const L = T.look, fade = `linear-gradient(120deg,${L.fade[0]} 0%,${L.fade[1]} 58%,${L.fade[2]} 100%)`, style = document.createElement("style");
    style.id = "v44css";
    style.textContent = `
#v44Card,#v44Page,#v44Nav{--m:${L.main};--b:${L.bright};--s:${L.soft};--p:${L.picked};--ice:${L.ice};--iceInk:${L.ice_ink};--go:${L.button};--fade:${fade};--card:#151823;--line:#2a2e3d;--mut:#a3a8ba}
#v42Nav.v44Six{grid-template-columns:repeat(6,minmax(0,1fr))}
#v42Nav #v44Nav{gap:1px;color:var(--b);font-weight:900}
html.v15Light #v42Nav #v44Nav{color:var(--m)}
html.v42.v44Open body #v42Nav{display:grid}
#v44Nav img{display:block;height:36px;width:auto}
html.v44Tab #v42Nav #v44Nav{background:linear-gradient(var(--m),${L.fade[1]});border-radius:14px;color:#fff}
html.v44Tab #v42Nav [data-v42-tab].on{color:#8a8fa3}html.v44Tab #v42Nav [data-v42-tab].on svg{filter:none}
@media (max-width:340px){#v42Nav.v44Six button{font-size:9.5px}}
#v44Card{display:block}
.v44H{display:flex;gap:12px;align-items:center}.v44H .v44Logo{height:66px;width:auto;flex:none;display:block}
#v44Card button{display:flex;align-items:center;justify-content:space-between;gap:12px;width:100%;min-height:50px;padding:0 14px;border:1px solid #1f5b55;border-radius:16px;background:#0f2325;color:#f7f7fb;font:inherit;font-size:16px;font-weight:800;text-align:left;cursor:pointer}#v44Card i{font-style:normal;color:#4fe0bd;white-space:nowrap}html.v15Light #v44Card button{border-color:#bfe5dc;background:#eefaf6;color:#0c0d14}html.v15Light #v44Card i{color:#0b6f5a}
#v44Page{position:fixed;inset:0;z-index:55;overflow-y:auto;overscroll-behavior:contain;background:#0b0d14 linear-gradient(170deg,#1d1533 0,#0f0f1a 340px,#0b0d14 700px) no-repeat;color:#f7f7fb;font-size:16px;line-height:1.45;-webkit-text-size-adjust:100%}
#v44Page *{box-sizing:border-box;min-width:0}
#v44Page button{font:inherit;color:inherit;cursor:pointer;-webkit-tap-highlight-color:transparent}
#v44Page button:focus-visible,#v44Card button:focus-visible{outline:3px solid #ff8a45;outline-offset:2px}
.v44In{max-width:560px;margin:auto;min-height:100%}
.v44Top{padding:calc(12px + max(env(safe-area-inset-top,0px),var(--tg-safe-area-inset-top,0px)) + var(--tg-content-safe-area-inset-top,0px)) 14px 14px;background:var(--fade)}
.v44Top button{min-height:44px;border:0;background:none;padding:0 12px 0 0;font-weight:800!important}
.v44Top h2{margin:0;font-size:26px;line-height:1.1;font-weight:900;color:#fff;overflow-wrap:anywhere}.v44Top p{margin:4px 0 0;font-size:14px;font-weight:700;color:var(--b)}
.v44Tabs{display:grid;gap:4px;margin:0 0 12px;padding:4px;background:#10131c;border:1px solid var(--line);border-radius:14px}
.v44Tabs button{min-height:44px;border:0;border-radius:10px;background:none;padding:0;font-size:14px!important;font-weight:800!important;color:var(--mut)!important}
.v44Tabs button.on{color:#fff!important;background:var(--m)}
.v44Tabs.st{background:none;border:0;padding:0;gap:6px}.v44Tabs.st button{border:1px solid var(--line)}.v44Tabs.st button.on{background:var(--p);border-color:var(--b)}
.v44Body{padding:12px 12px calc(86px + env(safe-area-inset-bottom,0px))}
#v44Page h3{margin:18px 2px 8px;font-size:18px;line-height:1.25;font-weight:900;color:#f7f7fb}#v44Page h3:first-child{margin-top:2px}
.v44N{margin:0 2px 10px;color:var(--mut);font-size:14px}
.v44G{background:var(--card);border:1px solid var(--line);border-radius:18px;padding:10px 12px;margin-bottom:10px}
.v44GH{min-height:44px;display:flex;justify-content:space-between;align-items:center}.v44GH h3{margin:0!important}
.v44GH button{border:0;background:none;color:var(--s)!important;font-weight:800!important;min-height:44px;padding:0 4px}
.v44R{display:grid;grid-template-columns:32px 34px minmax(0,1fr) auto;gap:10px;align-items:center;width:100%;min-height:48px;border:0;border-top:1px solid var(--line);background:none;text-align:left;font-weight:700!important;padding:0}
.v44R i{font-style:normal;width:30px;height:30px;border-radius:50%;display:grid;place-items:center;border:2px dashed #59607a;font-weight:900;font-size:15px}
.v44R.on i{border:0;background:var(--m)}.v44R.last i{background:#4a5066}
.v44R small{color:var(--mut);font-size:13px;font-weight:700}
.v44F{width:34px;height:23px;border-radius:4px;display:block;flex:none}
.v44M{display:flex;justify-content:space-between;gap:8px;font-size:13px;font-weight:700;color:var(--mut);margin-bottom:4px}
.v44Sc{display:grid;grid-template-columns:34px minmax(0,1fr) auto;gap:8px;align-items:center;min-height:36px;font-weight:800}.v44Sc b{font-size:22px;font-weight:900}
.v44W{display:grid;grid-template-columns:minmax(0,1fr) auto minmax(0,1fr);gap:8px;align-items:center;margin-top:8px}.v44W>span{font-size:13px;font-weight:800;line-height:1.15;text-align:center}
.v44W button{display:grid;justify-items:center;align-content:center;gap:6px;min-height:72px;padding:8px 4px;border:1px solid rgba(255,255,255,.24);border-radius:14px;background:rgba(255,255,255,.09);font-size:15px!important;font-weight:800!important;line-height:1.15}
.v44W button:active{transform:scale(.97)}.v44W button[aria-pressed="true"]{border-color:var(--go);background:var(--go);color:#fff!important}.v44W button[disabled]{cursor:default}
.v44X{display:grid;gap:10px;margin-top:8px;text-align:center}.v44X>b{font-size:16px;font-weight:900}.v44X p{margin:0;font-size:14px;font-weight:700;color:var(--mut)}.v44X p i{font-style:normal;color:#6fe3a1}.v44X p.bad{color:#ff9a57}
.v44XR{display:grid;grid-template:"h . a" auto "x c y" auto/minmax(0,1fr) auto minmax(0,1fr);gap:5px 10px;align-items:center;font-size:14px;font-weight:800}.v44XR>i{grid-area:c;font-style:normal;font-size:24px;font-weight:900}
.v44XS{display:grid;grid-template-columns:minmax(44px,1fr) auto minmax(44px,1fr);align-items:center;border:1px solid rgba(255,255,255,.24);border-radius:14px;background:rgba(255,255,255,.09);overflow:hidden}.v44XS.mine{border-color:var(--go);background:var(--go)}
.v44XS button{height:48px;padding:0;border:0;background:none;font-size:22px!important;font-weight:900!important}.v44XS output{min-width:28px;font-size:24px;font-weight:900}
.v44XA{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.6fr);gap:8px}.v44XA .v44Go{margin:0;min-height:48px;padding:0 6px}
.v44Lnk{justify-self:center;min-height:44px;margin:-8px 0;padding:0 14px;border:0;background:none;color:var(--mut)!important;font-size:14px!important;font-weight:700!important;text-decoration:underline}
.v44D{display:grid;grid-template-columns:auto minmax(0,1fr) auto;gap:10px;align-items:center;margin-top:8px;padding:8px 10px;border:1px solid color-mix(in srgb,var(--go) 75%,#fff 10%);border-radius:14px;background:rgba(255,90,0,.13);font-size:15px;font-weight:700}
.v44D small{display:block;font-size:13px;font-weight:700;color:var(--mut)}.v44D b{font-weight:900}.v44Nb{white-space:nowrap}
.v44D button,.v44Add{min-height:44px;padding:0 12px;border:1px solid rgba(255,255,255,.24);border-radius:12px;background:rgba(255,255,255,.09);color:#ff9a57!important;font-size:14px!important;font-weight:800!important}
.v44Add{display:block;width:100%;margin-top:8px;border-style:dashed;border-color:color-mix(in srgb,#ff9a57 70%,transparent);background:none}
.v44Pl{display:grid;grid-template-columns:26px minmax(0,1fr) auto minmax(0,1fr) 26px;gap:7px;align-items:center;min-height:38px;font-size:13.5px;font-weight:800}.v44Pl .v44F{width:26px;height:17px}.v44Pl span{overflow-wrap:anywhere;line-height:1.15}.v44Pl span:nth-of-type(2){text-align:right}.v44Pl b{font-size:17px;font-weight:900;white-space:nowrap}
.v44All{display:block;width:100%;min-height:44px;margin:0 0 18px;border:1px solid var(--line);border-radius:14px;background:none;color:inherit;font-size:14px;font-weight:800!important}
.v44Ok{margin:6px 0 0;font-size:14px;font-weight:800;color:#6fe3a1}
.v44P{display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-bottom:8px}
.v44P>*{display:flex;align-items:center;gap:8px;min-height:52px;border-radius:14px;border:2px solid var(--line);background:var(--card);padding:6px 10px;font-weight:800!important;font-size:15px!important;text-align:left;color:#f7f7fb}
.v44P>span.q{color:#8a90a5;border-style:dashed}.v44P>.on{border-color:var(--b);background:var(--p)}.v44P>.off{opacity:.55}
.v44Hit{color:#6fe3a1!important}.v44Miss{color:#ff9d92!important}
.v44P em{margin-left:auto;font-style:normal;font-size:13px}
.v44C{display:grid;justify-items:center;gap:6px;background:var(--fade);color:#fff;border-radius:18px;padding:16px;margin:10px 0;font-weight:900;font-size:22px}
.v44C img{width:96px;height:64px;border-radius:8px}
.v44Go{display:block;width:100%;min-height:52px;border:0;border-radius:16px;background:var(--go);font-weight:900!important;margin-top:8px;color:#fff!important}
.v44Go[disabled]{background:#333848;color:#c3c7d6!important;cursor:default}.v44Go.alt{background:#262b3a}
.v44Msg{margin:10px 0;padding:12px 14px;border-radius:14px;background:#262b3a;font-size:14px;font-weight:700}
#v44Page canvas{width:100%;height:auto;display:block;border-radius:18px}
.v44V{display:grid;grid-template-columns:1fr 1fr;border-radius:18px;overflow:hidden;margin-bottom:12px;font-weight:700;font-size:14px}
.v44V div{padding:14px;background:var(--m)}.v44V div+div{background:var(--ice);color:var(--iceInk)}.v44V b{display:block;font-size:38px;line-height:1.15;font-weight:900}
.v44L{display:grid;grid-template-columns:26px minmax(0,1fr) 34px 40px;gap:8px;align-items:center;width:100%;min-height:52px;border:0;border-top:1px solid var(--line);background:none;text-align:left;font-weight:700!important;font-size:15px!important;padding:4px 0}
.v44Pre .v44L{grid-template-columns:minmax(0,1fr) 34px 20px}.v44L>span{overflow-wrap:anywhere}.v44L small{display:block;font-size:13px;color:var(--mut)}.v44L b{text-align:right;font-size:18px;font-weight:900}.v44L.me{background:var(--p);border-radius:10px;padding:4px 6px}
.v44L mark{background:var(--ice);color:var(--iceInk);border-radius:6px;padding:2px 6px;font-size:12px;font-weight:800}
.v44S{display:grid;gap:2px;background:var(--card);border:1px solid var(--line);border-radius:18px;padding:12px 14px;margin-bottom:12px}
.v44S div{display:flex;justify-content:space-between;gap:10px;font-size:15px;font-weight:700}.v44S div:first-child{font-size:22px;font-weight:900;margin-bottom:4px}
.v44S div>span:last-child{text-align:right}.v44S div>span:first-child::first-letter{text-transform:uppercase}.v44S div>span{display:block}
.v44Body>p:not([class]){margin:0 2px 8px}
.v44K{display:flex;gap:10px;align-items:center;width:100%;min-height:58px;margin-bottom:8px;padding:6px 12px;border:1px solid var(--line);border-radius:14px;background:var(--card);text-align:left;font-weight:800!important;font-size:15px!important}
.v44K>span{flex:1;overflow-wrap:anywhere}.v44K small{display:block;color:var(--mut);font-size:13px;font-weight:700}.v44K>i{font-style:normal;width:34px;text-align:center;font-size:18px;font-weight:900;color:var(--b)}
.v44T{border:2px dashed #ffd24a;border-radius:14px;padding:10px 12px;margin-bottom:12px;font-size:14px;font-weight:700}
.v44T button{min-height:44px;border:0;border-radius:10px;background:#ffd24a;color:#171100!important;font-weight:800!important;padding:0 12px;margin:8px 6px 0 0}
#v44Goals{margin:2px 0 18px}#v44Goals .v27Head b{font-size:18px;font-weight:900}#v44Goals .v27Head small{font-size:14px;font-weight:700}#v44Goals>.v44N{margin-top:10px}
.v44StarsH{display:flex;align-items:baseline;justify-content:space-between;gap:10px}.v44StarsH small{font-size:13px;font-weight:700;color:var(--mut)}
.v44Stars{display:flex;gap:8px;margin:0 -12px 18px;padding:0 12px;overflow-x:auto;scroll-snap-type:x proximity;scroll-padding:12px;scrollbar-width:none;-webkit-overflow-scrolling:touch}.v44Stars::-webkit-scrollbar{display:none}
.v44Star{flex:0 0 140px;scroll-snap-align:start;display:grid;align-content:start;justify-items:center;padding:12px 6px 10px;border:1px solid var(--line);border-radius:18px;background:var(--card);text-align:center}
.v44Star .ph{position:relative;width:68px;height:68px;margin-bottom:8px}.v44Star .ph>span{position:absolute;inset:0;display:grid;place-items:center;border-radius:50%;overflow:hidden;background:radial-gradient(circle at 50% 35%,#3a2a68,#151823 85%);font-size:22px;font-weight:900;color:#d9d3ee}
.v44Star .ph>span img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:top}.v44Star .ph .v44F{position:absolute;right:-5px;bottom:0;width:27px;height:18px;border-radius:4px;box-shadow:0 0 0 2px var(--card)}
.v44Star i,.v44Star b,.v44Star small{max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.v44Star i{font-style:normal;font-size:13px;font-weight:600;color:#d5d8e4;line-height:1.25}.v44Star b{font-size:15px;font-weight:900;line-height:1.25}
.v44Star small{font-size:13px;font-weight:700;color:var(--mut);line-height:1.35}.v44Star small.why{white-space:normal;min-height:2.7em;margin-top:2px;color:#d5d8e4;font-weight:600}.v44Star strong{margin-top:4px;font-size:13px;font-weight:900}.v44Star .nx{margin-top:7px;padding-top:7px;border-top:1px solid var(--line);width:100%;font-size:13px;font-weight:700;line-height:1.35}.v44Star .nx em{display:block;font-style:normal;color:var(--b);font-weight:800}
.v44Man{display:flex;align-items:center;gap:14px;margin:0 0 12px}.v44Man .ph{position:relative;flex:none;width:92px;height:92px;border-radius:50%;overflow:hidden;background:radial-gradient(circle at 50% 35%,#3a2a68,#151823 85%)}.v44Man .ph img{width:100%;height:100%;object-fit:cover;object-position:top;display:block}
.v44Say{display:inline-flex;align-items:center;gap:8px;min-height:44px;padding:0 16px;border:1px solid var(--line);border-radius:22px;background:var(--card);font-size:15px!important;font-weight:800!important}.v44Say svg{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}.v44Say.on{border-color:var(--go);background:var(--go);color:#fff!important}
.v44MG{display:grid;grid-template-columns:112px minmax(0,1fr);gap:12px;align-items:center;width:100%;min-height:72px;margin-bottom:8px;padding:6px;border:1px solid var(--line);border-radius:14px;background:var(--card);text-align:left}.v44MG .pic{position:relative;display:grid;place-items:center;height:63px;border-radius:10px;overflow:hidden;background:#151823}.v44MG .pic>img:not(.v44F){position:absolute;inset:0;width:100%;height:100%;object-fit:cover}.v44MG .pic i{position:relative;display:grid;place-items:center;width:32px;height:32px;border-radius:50%;background:rgba(0,0,0,.62)}.v44MG .pic svg{width:16px;height:16px;fill:#fff;margin-left:2px}
.v44MG b{display:block;font-size:15px;font-weight:900;line-height:1.3}.v44MG small{display:block;color:var(--mut);font-size:13px;font-weight:700;line-height:1.35}
.v44Sp{display:flex;gap:10px;align-items:center;justify-content:center;margin-top:16px;color:var(--mut);font-size:13px}.v44Sp img{max-height:28px}
.v44Ask{position:fixed;inset:0;z-index:2;display:flex;align-items:flex-end;justify-content:center;background:rgba(4,6,12,.74)}
.v44Ask>div{width:100%;max-width:560px;padding:20px 16px calc(78px + env(safe-area-inset-bottom,0px));border-radius:24px 24px 0 0;background:#1a1d2b}
.v44Ask h3{margin:0 0 8px!important;font-size:22px!important}.v44Ask p{margin:0 0 8px}
html.v44Open,html.v44Open body{overflow:hidden!important}
/* made out of sight while the line on top fills (v48) */
#v44Page.v44Wait{visibility:hidden!important;pointer-events:none}#v44Page.v44Hold{pointer-events:none}
/* the tab under the page that stays: not seen and not to be tapped until it is whole (as under the picture of the old screen in v48) */
html.v44Held .app>*,html.v44Held #view,html.v44Held #v42Top{visibility:hidden!important}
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
    if (d.my) { st.b = { ...empty(), ...d.my.bracket }; store.set(DRAFT, null); } else if (!d.fill) st.b = empty(); else if (st.b) st.b = RULES.withFacts(st.b, d.fill.facts);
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
  async function loadGames() {
    if (st.gBusy) return;
    st.gBusy = true;
    const rev = st.gRev;
    // a list asked before a guess was saved does not know it: the list on the screen is newer then
    try { const d = await api("/games"); if (rev === st.gRev) st.g = d.games; if (d.now) st.gSkew = Date.parse(d.now) - Date.now(); } catch {} finally { st.gAt = Date.now(); st.gBusy = false; paint(); }
  }
  async function loadStars() {
    if (Date.now() - st.starsAt < FRESH_MS) return;
    st.starsAt = Date.now();
    try { st.stars = await api("/stars"); paint(); } catch { st.starsAt = 0; }
  }
  async function loadGoals() {
    if (Date.now() - st.goalsAt < FRESH_MS) return;
    st.goalsAt = Date.now();
    try { st.goals = await api("/goals"); paint(); } catch { st.goalsAt = 0; }
  }
  const ERRORS = {
    bracket_closed: "Финал уже начался, новую сетку не собрать.", bracket_moved: "Пока вы заполняли сетку, турнир ушёл дальше. Проверьте её и сохраните ещё раз.", invalid_bracket: "Сетка заполнена не до конца. Проверьте группы и плей-офф.",
    bracket_saved: "У вас уже есть сохранённая сетка, изменить её нельзя.", game_started: "Матч уже начался, прогноз не принят.",
    invalid_winner: "Пара этого матча изменилась. Выберите команду ещё раз.",
  };
  const LOST = "Не получилось сохранить. Проверьте связь и попробуйте ещё раз.", OLD_LOGIN = "Вход устарел. Закройте приложение и откройте его снова.";
  // a sign-in the server does not accept any more must not start the saving again and again
  const errorText = (code) => ERRORS[code] || (/telegram|guest|HTTP 401/.test(code) ? OLD_LOGIN : LOST);
  async function save() {
    if (st.saving) return;
    st.ask = false;
    if (!signedIn()) { st.login = true; paint(); return; }
    st.saving = true;
    st.note = "";
    paint();
    try {
      const d = await api("/bracket", { method: "POST", body: JSON.stringify({ bracket: st.b, scored: st.d && st.d.fill ? st.d.fill.scored : undefined }) });
      take(d);
      st.boardAt = 0;
      st.step = "pic";
      toTop();
    } catch (error) {
      const code = String((error && error.message) || "");
      st.note = errorText(code);
      if (/^bracket_(closed|saved|moved)$/.test(code)) load();
    } finally { st.saving = false; paint(); }
  }
  // what goes to the server: { winner } or { winner, home_score, away_score }; the scores are null to take the saved score off
  async function savePick(no, guess) {
    if (st.gSaving[no]) return;
    delete st.gNote[no];
    if (!signedIn()) { st.gLogin = { no, guess }; paint(); return; }
    st.gLogin = null;
    st.gSaving[no] = guess;
    st.gRev += 1;
    paint();
    try {
      const d = await api("/games", { method: "POST", body: JSON.stringify({ no, ...guess }) });
      const g = gameOf(no);
      if (g) g.my = d.my;
      delete st.sc[no];
      // a new winner: the exact score is asked in the place of the teams; with the score the guess is complete
      if ("home_score" in guess) delete st.gStep[no]; else st.gStep[no] = "score";
      st.boardAt = 0;
    } catch (error) {
      const code = String((error && error.message) || "");
      st.gNote[no] = errorText(code);
      if (code === "game_started" || code === "invalid_winner") { delete st.sc[no]; delete st.gStep[no]; st.gAt = 0; }
    } finally { delete st.gSaving[no]; st.gRev += 1; if (!st.gAt) loadGames(); paint(); }
  }
  const gameOf = (no) => (st.g || []).find((x) => x.no === no);
  const hasScore = (my) => Boolean(my) && my.home_score != null;
  const scoreOf = (g) => st.sc[g.no] || (hasScore(g.my) ? [g.my.home_score, g.my.away_score] : g.my.winner === g.home ? [3, 2] : [2, 3]);
  const fits = (g, s) => s[0] !== s[1] && (s[0] > s[1] ? g.home : g.away) === g.my.winner;
  // a tap on a team: another one is saved at once, the same one goes on to the score
  function pickTeam(no, team) {
    const g = gameOf(no);
    if (!g || !g.open || st.gSaving[no]) return;
    delete st.sc[no];
    if (g.my && g.my.winner === team) { st.gStep[no] = "score"; paint(); } else savePick(no, { winner: team });
  }
  function saveScore(no) {
    const g = gameOf(no);
    if (!g || !g.open || !g.my) return;
    const s = scoreOf(g);
    if (!fits(g, s)) return;
    if (hasScore(g.my) && g.my.home_score === s[0] && g.my.away_score === s[1]) { delete st.sc[no]; delete st.gStep[no]; paint(); } // nothing new to send
    else savePick(no, { winner: g.my.winner, home_score: s[0], away_score: s[1] });
  }
  function noScore(no) {
    const g = gameOf(no);
    if (!g || !g.my) return;
    if (hasScore(g.my)) { savePick(no, { winner: g.my.winner, home_score: null, away_score: null }); return; }
    delete st.sc[no];
    delete st.gStep[no];
    paint();
  }
  // the game starts while the page is open: its card closes by the clock of the server
  function closeStarted() {
    if (st.gSkew === null) return;
    const begun = (st.g || []).filter((g) => g.open && Date.now() + st.gSkew >= Date.parse(g.start));
    if (!begun.length) return;
    for (const g of begun) { g.open = false; delete st.sc[g.no]; delete st.gStep[g.no]; if (st.gLogin && st.gLogin.no === g.no) st.gLogin = null; }
    paint();
  }

  // ---- the time of a game, in Moscow ---------------------------------------------------------------------------------------------
  const MONTH = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];
  function msk(iso) {
    const d = new Date(Date.parse(iso) + 3 * 3600000), two = (n) => String(n).padStart(2, "0");
    return { day: `${d.getUTCDate()} ${MONTH[d.getUTCMonth()]}`, time: `${two(d.getUTCHours())}:${two(d.getUTCMinutes())}` };
  }
  const STAGE = { RG: "Матч за место в элите", QF: "Четвертьфинал", SF: "Полуфинал", BR: "Матч за 3-е место", FN: "Финал" };
  const stageOf = (g) => (g.stage === "GR" ? `Группа ${T.teams[g.home].group}` : STAGE[g.stage]);
  const ENDING = { REG: "", OT: " (ОТ)", SO: " (буллиты)" };
  const loginHtml = (text) => `<div class="v44Msg">${window.HOHAuth ? window.HOHAuth.needLogin(text) : "Откройте приложение в Telegram, чтобы сохранить прогноз."}</div>`;

  // ---- the guesses of single games -----------------------------------------------------------------------------------------------
  // the steps of the match of the day: the teams → «принято», the exact score in their place → the guess with «Изменить»
  const guessText = (my) => `<b>${esc(nm(my.winner))}</b>${hasScore(my) ? ` · <b class="v44Nb">${my.home_score}:${my.away_score}</b>` : ""}`;
  function teamsRow(g, picked, line) {
    const busy = st.gSaving[g.no] ? " disabled" : "";
    const side = (k) => `<button type="button" data-v44-win="${g.no}" data-t="${k}" aria-pressed="${picked === k}" aria-label="${esc(`Победит ${nm(k)}`)}"${busy}>${flag(k)}<span>${esc(nm(k))}${picked === k ? " ✓" : ""}</span></button>`;
    return `<div class="v44W">${side(g.home)}<span>Кто<br>победит?</span>${side(g.away)}</div>${line ? `<p class="v44N" style="margin:8px 0 0;text-align:center">${line}</p>` : ""}`;
  }
  function exactHtml(g) {
    const s = scoreOf(g), ok = fits(g, s), busy = st.gSaving[g.no], team = esc(nm(g.my.winner)), kept = hasScore(g.my);
    const step = (k, i, area) => `<div class="v44XS${g.my.winner === k ? " mine" : ""}" style="grid-area:${area}"><button type="button" data-v44-sc="${g.no},${i},-1" aria-label="${esc(nm(k))}: меньше">−</button><output>${s[i]}</output><button type="button" data-v44-sc="${g.no},${i},1" aria-label="${esc(nm(k))}: больше">+</button></div>`;
    return `<div class="v44X"><b>Угадаете точный счёт?</b><p>Ваш выбор принят: ${team} <i aria-hidden="true">✓</i></p>`
      + `<div class="v44XR"><span style="grid-area:h">${esc(nm(g.home))}</span><span style="grid-area:a">${esc(nm(g.away))}</span>${step(g.home, 0, "x")}<i>:</i>${step(g.away, 1, "y")}</div>`
      + `${ok ? "" : `<p class="bad">Вы выбрали: ${team}. Счёт должен быть в пользу этой команды</p>`}`
      + `<div class="v44XA"><button type="button" class="v44Go alt" data-v44-change="${g.no}">← Назад</button><button type="button" class="v44Go" data-v44-pickgo="${g.no}"${ok && !busy ? "" : " disabled"}>${busy ? "Сохраняем…" : "Сохранить счёт"}</button></div>`
      + `<button type="button" class="v44Lnk" data-v44-noscore="${g.no}"${busy ? " disabled" : ""}>${kept ? "Убрать счёт" : "Без счёта"}</button></div>`;
  }
  const doneHtml = (g) => `<div class="v44D">${flag(g.my.winner)}<span><small>Ваш прогноз</small>${guessText(g.my)}</span><button type="button" data-v44-change="${g.no}">Изменить</button></div>`
    + `${hasScore(g.my) ? "" : `<button type="button" class="v44Add" data-v44-addscore="${g.no}">🎯 Угадать точный счёт</button>`}`;
  function gameHtml(g) {
    const w = msk(g.start), my = g.my;
    const head = `<div class="v44M"><span>${w.time} МСК</span><span>${stageOf(g)}</span></div><div class="v55" data-v55="wjc:${g.no}"></div>`;
    const note = st.gNote[g.no] ? `<div class="v44Msg" role="alert">${esc(st.gNote[g.no])}</div>` : "";
    if (!g.open) {
      const r = g.result;
      const row = (k, n) => `<div class="v44Sc">${flag(k)}<span>${esc(nm(k))}</span><b>${r ? n : ""}</b></div>`;
      const text = r
        ? `<p class="${my && my.points > T.pick.vote ? "v44Ok" : "v44N"}" style="margin:6px 0 0">Итог ${r.home_score}:${r.away_score}${ENDING[r.ending]}${my ? ` · ваш прогноз: ${guessText(my)} · +${my.points}` : " · прогноза не было"}</p>`
        : `<p class="v44N" style="margin:6px 0 0">Матч начался, прогнозы закрыты${my ? `. Ваш прогноз: ${guessText(my)}` : ""}</p>`;
      return `<div class="v44G">${head}${row(g.home, r && r.home_score)}${row(g.away, r && r.away_score)}${text}${r ? "" : note}</div>`;
    }
    const going = st.gSaving[g.no], waits = st.gLogin && st.gLogin.no === g.no ? st.gLogin.guess : null, step = st.gStep[g.no];
    let body;
    if (going && !("home_score" in going)) body = teamsRow(g, going.winner, "Сохраняем…");
    else if (!my) body = teamsRow(g, waits && waits.winner, "");
    else if (step === "pick") body = teamsRow(g, my.winner, hasScore(my) ? `Выберете другую команду — счёт ${my.home_score}:${my.away_score} сбросится` : "Выберите команду");
    else body = step === "score" ? exactHtml(g) : doneHtml(g);
    return `<div class="v44G" data-no="${g.no}">${head}${body}${waits ? loginHtml("Войдите через Telegram, чтобы сохранить прогноз.") : ""}${note}</div>`;
  }
  // the stars: who they are and when each plays next, in the time of Moscow
  const VS = { SWE: "со Швецией", FIN: "с Финляндией", USA: "с США", SVK: "со Словакией", GER: "с Германией", CZE: "с Чехией", CAN: "с Канадой", SUI: "со Швейцарией", LAT: "с Латвией", NOR: "с Норвегией" };
  function nextHtml(n, now) {
    const vs = VS[n.opp] || "";
    if (n.state === "live") return `<em>Играет сейчас</em>${vs}`;
    if (n.state === "wait") return "<em>Плей-офф</em>соперник позже";
    if (n.state !== "next") return "Матчей<br>больше нет";
    const day = (ms) => Math.floor((ms + 3 * 3600000) / 86400000), at = Date.parse(n.start), left = day(at) - day(now), w = msk(n.start);
    return `<em>${left === 0 ? "Сегодня" : left === 1 ? "Завтра" : w.day.replace(/^(\d+ .{3}).*/, "$1")}, ${w.time}</em>${vs}`;
  }
  function starsHtml() {
    const d = st.stars, items = (d && d.items) || [];
    if (!items.length) return "";
    const hide = window.HOHV27 && window.HOHV27.hidden && window.HOHV27.hidden(), line = (p) => { const n = p.goals + p.assists; return `${p.games} ${word(p.games, "матч", "матча", "матчей")}, ${n} ${word(n, "очко", "очка", "очков")}`; };
    const one = (p) => {
      const words = nameOf(p).split(" "), last = words.length > 1 ? words.pop() : words[0], first = words[0] === last ? "" : words.join(" ");
      return `<button type="button" class="v44Star" data-v44-star="${esc(p.id)}" data-t="${p.team}"><span class="ph"><span>${esc(first.charAt(0) + last.charAt(0))}${p.photo ? `<img loading="lazy" decoding="async" src="${esc(p.photo)}" alt="" onerror="this.remove()">` : ""}</span>${flag(p.team)}</span>`
        + `<i>${esc(first)}</i><b>${esc(last)}</b><small>${esc(nm(p.team))}</small><small class="why">${esc(p.why)}</small>${p.games && !hide ? `<strong>${line(p)}</strong>` : ""}<span class="nx">${nextHtml(p.next, Date.parse(d.now))}</span></button>`;
    };
    return `<div class="v44StarsH"><h3>Звёзды МЧМ</h3><small>за кем следить</small></div><div class="v44Stars">${items.map(one).join("")}</div>`;
  }
  // the page of a player over the games: «‹» leads back to the same place
  function openMan(id, team) { st.player = id; st.starTeam = team; const page = document.getElementById("v44Page"); st.backTop = page ? page.scrollTop : 0; loadData(id, `/players/${encodeURIComponent(id)}`); loadMan(id); toTop(); paint(); }
  // the feed is one element for the whole life of the page: a guess saved below must not throw the fan back to the first goal
  let feed = null;
  function goalTiles() {
    const side = (k) => ({ tri: k, name: nm(k), logo: uri[k] });
    return ((st.goals && st.goals.items) || []).map((g) => ({ ...g, open: () => openMan(g.scorer_id, g.team), away: side(g.left), home: side(g.right), away_score: g.left_score, home_score: g.right_score }));
  }
  function goalsHtml() {
    const d = st.goals, items = (d && d.items) || [];
    if (!items.length || !window.HOHV27 || !window.HOHV27.reel) return "";
    const head = `<div class="v27Head"><b>${esc(d.title)}</b>`;
    if (window.HOHV27.hidden()) return `${head}</div><div class="v27Note">Включён режим «без спойлеров»: голы и счёт скрыты.<button type="button" data-v44-reveal="1">Показать голы</button></div>`;
    const tiles = goalTiles();
    const wait = d.waiting.length ? `<p class="v44N">${d.waiting.map(([a, b]) => `${esc(nm(a))} — ${esc(nm(b))}`).join(", ")}: голы появятся позже.</p>` : "";
    return `${head}<small>${items.length} ${word(items.length, "гол", "гола", "голов")}</small></div>${window.HOHV27.reel(tiles, d.title)}${wait}`;
  }
  function placeGoals() {
    const at = document.getElementById("v44GoalsAt"), html = at ? goalsHtml() : "";
    if (!html) return;
    if (!feed) { feed = document.createElement("section"); feed.id = "v44Goals"; feed.className = "v27Away"; feed.addEventListener("scroll", (e) => { feed.v44Left = e.target.scrollLeft; if (window.HOHV27.scrolled) window.HOHV27.scrolled(e); }, { capture: true, passive: true }); }
    if (feed.v44Html !== html) { feed.innerHTML = html; feed.v44Html = html; feed.v44Left = 0; }
    const left = feed.v44Left || 0;
    at.replaceWith(feed);
    const reel = feed.querySelector(".v27Reel");
    if (left && reel) reel.scrollLeft = left;
  }
  const placeAgain = () => { const at = document.createElement("div"); at.id = "v44GoalsAt"; feed.replaceWith(at); placeGoals(); };
  function matchesHtml() {
    if (!st.g) return `<p class="v44N">${st.gAt ? "Матчи не загрузились. Проверьте связь." : "Загружаем матчи…"}</p>${st.gAt ? '<button type="button" class="v44Go" data-v44-retry>Повторить</button>' : ""}`;
    const unknown = (g) => `<div class="v44G"><div class="v44M" style="margin:0"><span>${msk(g.start).time} МСК</span><span>${STAGE[g.stage]}</span></div><p class="v44N" style="margin:4px 0 0">Прогноз откроется, когда станет известна пара</p></div>`;
    const byDay = (list) => { let day = ""; return list.map((g) => { const w = msk(g.start), h = w.day !== day ? `<h3>${w.day}</h3>` : ""; day = w.day; return h + (g.home ? gameHtml(g) : unknown(g)); }).join(""); };
    const done = st.g.filter((g) => g.result), next = st.g.filter((g) => !g.result), P = T.pick;
    return `${starsHtml()}<div id="v44GoalsAt"></div>${playedHtml(done, byDay)}<p class="v44N">Нажмите на команду, которая победит: +${points(P.vote + P.winner)}. Точный счёт по желанию, ещё +${P.exact}. Овертайм и буллиты считаются.</p>${byDay(next)}`;
  }
  // the games played, above the games to come: the scores of the last game day in a line each, all the cards on a tap
  function playedHtml(done, byDay) {
    if (!done.length) return "";
    const hide = window.HOHV27 && window.HOHV27.hidden && window.HOHV27.hidden();
    const dayOf = (g) => new Date(Date.parse(g.start) - 8 * 3600000).toISOString().slice(0, 10); // a night is one game day
    const last = done.map(dayOf).sort().pop(), rows = done.filter((g) => dayOf(g) === last);
    const line = (g) => `<div class="v44Pl">${flag(g.home)}<span>${esc(nm(g.home))}</span><b>${g.result.home_score}:${g.result.away_score}${{ OT: " ОТ", SO: " Б" }[g.result.ending] || ""}</b><span>${esc(nm(g.away))}</span>${flag(g.away)}</div>`;
    const more = `<button type="button" class="v44All" data-v44-past aria-expanded="${st.past}">${st.past ? "Свернуть" : `Все сыгранные матчи · ${done.length}`}</button>`;
    return `<h3>Сыгранные матчи</h3>${st.past ? byDay([...done].reverse()) : hide ? "" : `<div class="v44G v44Past">${rows.map(line).join("")}</div>`}${more}`;
  }

  // ---- the bracket on the screen ------------------------------------------------------------------------------------------------
  const locked = () => Boolean(st.d && st.d.locked);
  const saved = () => Boolean(st.d && st.d.my);
  const shown = () => (st.other ? st.other.bracket : st.b) || empty();
  const truth = () => (st.other ? st.other.truth : st.d && st.d.truth) || null;
  const fill = () => (!st.other && !saved() && st.d && st.d.fill) || null; // what I may still fill in, null when it is too late
  const readOnly = () => Boolean(st.other) || !fill();
  const facts = () => (fill() && fill().facts) || null;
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
      const f = facts(), won = f && picks[i] && (kind === "q" ? f.q : kind === "s" ? f.s : kind === "t" ? [f.t] : []).includes(picks[i]);
      const inner = `${flag(k)}<span>${esc(nm(k))}</span>${on ? (won ? "<em>сыграно</em>" : mark(k, right, count)) : ""}`;
      return readOnly() || won ? `<span class="${cls}">${inner}</span>` : `<button type="button" data-v44-pick="${kind}" data-i="${i}" data-t="${k}" aria-pressed="${on}" class="${cls}">${inner}</button>`;
    }).join("")}</div>`).join("");
  }
  function group(g) {
    const order = shown()[g], t = truth(), off = isOff("place"), played = Boolean(facts() && facts()[g]), fixed = readOnly() || played, real = !off && t && t.places[g];
    const rows = [...order, ...RULES.groupOf(T.teams, g).filter((k) => !order.includes(k))];
    return `<div class="v44G"><div class="v44GH"><h3>Группа ${g}</h3>${played ? "<small>сыграна</small>" : fixed || !order.length ? "" : `<button type="button" data-v44-reset="${g}">Сбросить</button>`}</div>${rows.map((k) => {
      const i = order.indexOf(k);
      const note = i < 0 ? "" : real ? (real[i] === k ? '<small class="v44Hit">✓ угадано</small>' : `<small>на деле ${real.indexOf(k) + 1}-е</small>`) : `<small>${i < 4 ? "в плей-офф" : "5-е место"}</small>`;
      const inner = `<i>${i < 0 ? "" : i + 1}</i>${flag(k)}<span>${esc(nm(k))}</span>${note}`;
      const cls = `v44R${i < 0 ? "" : i < 4 ? " on" : " on last"}`;
      return fixed ? `<div class="${cls}">${inner}</div>` : `<button type="button" class="${cls}" data-v44-g="${g}" data-t="${k}">${inner}</button>`;
    }).join("")}</div>`;
  }
  function scoreHtml(s) {
    if (!s || !truth() || !truth().played) return "";
    return `<div class="v44S"><div><span>Очки за сетку</span><span>${s.total} из ${s.max}</span></div>${s.parts.map((p) => `<div><span>${esc(p.label)}${p.off ? "" : `: ${p.hits} из ${p.of}`}</span><span>${p.off ? "без очков" : `+${p.points}`}</span></div>`).join("")}</div>`;
  }
  const score = () => (st.other ? st.other.score : saved() ? st.d.my.score : null);
  // a bracket filled in after the start: which parts give no points
  const isOff = (key) => { const s = score(), f = fill(); return s ? s.parts.some((p) => p.key === key && p.off) : Boolean(f) && !f.scored.includes(key); };
  const OFF = { place: "места в группах", semi: "полуфиналистов", final: "финалистов", third: "3-е место" };
  function lateHtml() {
    const at = st.other ? st.other.late : saved() ? st.d.my.late : null, f = fill();
    if (at) return `<p class="v44N">Заполнена ${msk(at).day}, после старта</p>`;
    const off = f ? Object.keys(OFF).filter((k) => !f.scored.includes(k)) : [];
    return off.length ? `<div class="v44Msg">Турнир уже идёт, поэтому за ${off.map((k) => OFF[k]).join(", ").replace(/, ([^,]*)$/, " и $1")} очков не будет. Можно набрать до ${f.max}.</div>` : "";
  }
  const lockHtml = () => (saved() && !st.other && !locked() ? '<div class="v44Msg">🔒 Сетка сохранена, изменить её уже нельзя. Счёт отдельных матчей можно угадывать дальше.</div>' : "");
  function groupsHtml(v) {
    return `${readOnly() || (facts().A && facts().B) ? "" : `<p class="v44N">Одна сетка на весь турнир. Нажимайте сборные в том порядке, как они займут места.</p>`}${group("A")}${group("B")}`
      + `<button type="button" class="v44Go" data-v44-step="po"${v.full ? "" : " disabled"}>${v.full ? "К плей-офф" : "Расставьте все места"}</button>`;
  }
  function playoffHtml(v) {
    const t = truth();
    if (!v.full) return '<p class="v44N">Сначала расставьте места в обеих группах: из них соберутся пары.</p><button type="button" class="v44Go" data-v44-step="grp">К группам</button>';
    const one = (x) => (t && x ? [x] : t ? [] : null);
    let html = `<h3>Четвертьфиналы</h3><p class="v44N">${readOnly() ? "Кто выходит в полуфинал" : "Выберите, кто пройдёт дальше"}</p>${pairs(v.qf, v.qw, "q", !isOff("semi") && t && t.semis, 4)}`
      + `<h3>Полуфиналы</h3><p class="v44N">Лучшая по местам в группах сборная играет с худшей, так решает ИИХФ</p>${pairs(v.sf, v.sw, "s", !isOff("final") && t && t.finalists, 2)}`
      + `<h3>Матч за 3-е место</h3>${pairs([v.bronze], [v.third], "t", !isOff("third") && one(t && t.third), 1)}<h3>Финал</h3><p class="v44N">${esc(T.final_ru)}</p>${pairs([v.final], [v.champion], "c", one(t && t.champion), 1)}`;
    if (v.champion) html += `<div class="v44C"><img src="${uri[v.champion]}" alt=""><span>${esc(nm(v.champion))} — чемпион</span></div>`;
    if (readOnly()) return html;
    if (st.login) html += loginHtml("Сетка готова. Войдите через Telegram, чтобы сохранить её и попасть в рейтинг.");
    if (st.note) html += `<div class="v44Msg" role="alert">${esc(st.note)}</div>`;
    const ready = v.done === v.total;
    return `${html}<button type="button" class="v44Go" data-v44-ask${ready && !st.saving ? "" : " disabled"}>${st.saving ? "Сохраняем…" : ready ? "Сохранить сетку" : `Осталось выбрать: ${v.total - v.done}`}</button>`;
  }
  function askHtml() {
    return `<div class="v44Ask"><div role="dialog" aria-modal="true" aria-labelledby="v44AskH"><h3 id="v44AskH">Сохранить сетку навсегда?</h3><p>Ваш чемпион: <b>${esc(nm(st.b.c))}</b>. После сохранения изменить сетку будет нельзя${locked() ? "" : ", даже до начала турнира"}.</p><button type="button" class="v44Go" data-v44-save>Да, сохранить</button><button type="button" class="v44Go alt" data-v44-close>Ещё подумаю</button></div></div>`;
  }
  function pictureHtml() {
    if (!saved()) return `<p class="v44N">Заполните и сохраните сетку, и здесь появится картинка для сторис.</p><button type="button" class="v44Go" data-v44-step="grp">Заполнить</button>`;
    const story = tg() && typeof tg().shareToStory === "function" && inTelegram();
    return `<canvas id="v44Pic" width="1080" height="1920" aria-label="Картинка с моей сеткой"></canvas>${st.note ? `<div class="v44Msg" role="status">${esc(st.note)}</div>` : ""}`
      + `${story ? '<button type="button" class="v44Go" data-v44-share="story">В сторис</button>' : ""}<button type="button" class="v44Go${story ? " alt" : ""}" data-v44-share="file">${story ? "Сохранить картинку" : "Поделиться картинкой"}</button>`;
  }
  const seg = (list, on, key, cls = "") => `<div class="v44Tabs ${cls}" style="grid-template-columns:repeat(${list.length},1fr)">${list.map(([k, l]) => `<button type="button" data-v44-${key}="${k}" class="${on === k ? "on" : ""}"${on === k ? ' aria-current="page"' : ""}>${l}</button>`).join("")}</div>`;
  function bracketHtml() {
    if (!st.d) return `<p class="v44N">${st.at ? "Не получилось загрузить сетку. Проверьте связь." : "Загружаем…"}</p>${st.at ? '<button type="button" class="v44Go" data-v44-retry>Повторить</button>' : ""}`;
    const v = RULES.view(shown(), T.teams), steps = [["grp", "Группы"], ["po", "Плей-офф"], ["pic", "Картинка"]];
    const nav = seg(st.other ? steps.slice(0, 2) : steps, st.step, "step", "st");
    if (!st.other && !saved() && !fill()) return '<p class="v44N">Финал уже начался, новую сетку не собрать.</p><button type="button" class="v44Go" data-v44-view="m">К матчам</button>';
    if (st.step === "pic" && !st.other) return nav + pictureHtml();
    return nav + lockHtml() + lateHtml() + scoreHtml(score()) + (st.step === "grp" ? groupsHtml(v) : playoffHtml(v));
  }

  // ---- the table -----------------------------------------------------------------------------------------------------------------
  function boardHtml() {
    const b = st.board;
    if (!b) return `<p class="v44N">${st.boardAt ? "Рейтинг не загрузился. Откройте его ещё раз чуть позже." : "Загружаем рейтинг…"}</p>`;
    const side = (s, name) => `<div>${name}<b>${b.started ? (s.average == null ? "—" : dec(s.average)) : s.players}</b>${b.started ? "очков в среднем" : word(s.players, "участник", "участника", "участников")}</div>`;
    const line = (r) => {
      const inner = `${b.started ? `<span>${r.rank || ""}</span>` : ""}<span>${esc(r.name)}${r.verified ? window.HOHCHECK || "" : ""}${r.me ? " (вы)" : ""}${r.host && b.started ? " <mark>HOH</mark>" : ""}${b.started ? `<small>${r.late ? `сетка с ${msk(r.late).day}: ` : "сетка "}${r.bracket} · матчи ${r.picks}</small>` : ""}</span>${r.champion ? flag(r.champion) : "<span></span>"}<b>${b.started ? r.score : r.id ? "›" : ""}</b>`;
      return r.id ? `<button type="button" class="v44L${r.me ? " me" : ""}" data-v44-one="${esc(r.id)}">${inner}</button>` : `<div class="v44L${r.me ? " me" : ""}">${inner}</div>`;
    };
    let html = `${b.test && !(st.d && st.d.test) ? '<div class="v44T">Результаты выдуманные: это проверка подсчёта.</div>' : ""}<div class="v44V">${side(b.fans, "Болельщики")}${side(b.hosts_side, "Комментаторы")}</div>`;
    if (!b.started) {
      html += `<h3>Сетки комментаторов</h3>${b.hosts.length ? `<p class="v44N">Флаг показывает, кого выбрали чемпионом. Нажмите, чтобы увидеть всю сетку.</p><div class="v44Pre">${b.hosts.map(line).join("")}</div>` : '<p class="v44N">Комментаторы ещё заполняют свои сетки. Загляните позже.</p>'}`;
      return `${html}<p class="v44N" style="margin-top:14px">Сетки болельщиков откроются с первым матчем, ${esc(T.start_ru)}.</p>`;
    }
    html += `<p class="v44N">Сыграно матчей: ${b.played} из ${b.total}${b.my_rank ? ` · ваше место: ${b.my_rank}` : ""}. Флаг показывает, кого выбрали чемпионом.</p>`;
    return html + (b.rows.length ? b.rows.map(line).join("") : '<p class="v44N">Участников пока нет.</p>');
  }
  function testHtml() {
    if (!st.d || !st.d.test || st.other || st.view !== "t") return "";
    return `<div class="v44T">Тестовая версия: результаты матчей здесь выдуманные. Нажмите, чтобы проверить подсчёт.<br>${[["groups", "Сыграть группы"], ["all", "Сыграть всё"], ["clear", "Стереть результаты"], ["reset", "Удалить мою сетку"], ["host", "Я комментатор: вкл/выкл"]].map(([k, l]) => `<button type="button" data-v44-test="${k}">${l}</button>`).join("")}</div>`;
  }

  // ---- the teams and the players (telegram-center-v45, the data of another layer; without it only the names of the teams) ---------------
  const DATA = "/api/telegram-center-v45";
  const fact = (label, v) => (v == null || v === "" ? "" : `<div><span>${label}</span><span>${esc(v)}</span></div>`);
  const date = (s) => { const m = /^(\d{4})-(\d\d)-(\d\d)/.exec(String(s || "")); return m ? `${Number(m[3])} ${MONTH[Number(m[2]) - 1]} ${m[1]}` : null; };
  const web = (u) => (/^https:\/\//.test(String(u || "")) ? String(u) : "");
  const file = (u) => (/^\/(player-audio|wjc-photos)\/[\w/-]+\.\w+$/.test(String(u || "")) ? String(u) : web(u)); // ours, or a whole address
  const nameOf = (p) => p.name_ru || p.name_en;
  const POS = { G: ["Вратари", "вратарь"], D: ["Защитники", "защитник"], F: ["Нападающие", "нападающий"] };
  async function loadData(key, path) {
    if (st.data[key] && !st.data[key].failed) return;
    st.data[key] = { busy: true };
    try { st.data[key] = await H.api(DATA + path); } catch { st.data[key] = { failed: true }; }
    paint();
  }
  const waitHtml = (d, text) => (!d || d.busy ? '<p class="v44N">Загружаем…</p>' : `<p class="v44N">${text}</p>`);
  const statusOf = (t) => t.status_ru || (t.status === "final" ? "окончательный состав" : t.status === "preliminary" ? "предварительный состав" : "");
  const rosterNote = (t) => [statusOf(t), date(t.announced_on)].filter(Boolean).join(", ");
  function teamsHtml() {
    const d = st.data.teams, known = (d && d.teams) || [];
    return ["A", "B"].map((g) => `<h3>Группа ${g}</h3>${RULES.groupOf(T.teams, g).map((k) => {
      const t = known.find((x) => x.code === k), n = t ? Number(t.players) || 0 : 0;
      const small = n ? `${n} ${word(n, "игрок", "игрока", "игроков")}${statusOf(t) ? ` · ${esc(statusOf(t))}` : ""}` : d && !d.busy ? "состав появится позже" : "";
      const inner = `${flag(k)}<span>${esc(nm(k))}<small>${small}</small></span>`;
      return n ? `<button type="button" class="v44K" data-v44-team="${k}">${inner}›</button>` : `<div class="v44K">${inner}</div>`;
    }).join("")}`).join("");
  }
  function teamHtml(code) {
    const d = st.data[code];
    if (!d || !d.players) return waitHtml(d, "Состав не загрузился. Попробуйте позже.");
    const t = d.team || {}, src = web(t.source_url);
    const row = (p) => `<button type="button" class="v44K" data-v44-player="${esc(p.id)}"><i>${p.number == null ? "" : esc(p.number)}</i><span>${esc(nameOf(p))}<small>${esc([p.club, p.draft && p.draft.team ? `драфт ${p.draft.team}` : ""].filter(Boolean).join(" · "))}</small></span>›</button>`;
    return `<p class="v44N">${esc([rosterNote(t), t.head_coach ? `тренер ${t.head_coach}` : ""].filter(Boolean).join(" · "))}${t.status_note_ru ? `<br>${esc(t.status_note_ru)}` : ""}</p>${["G", "D", "F"].map((pos) => {
      const list = d.players.filter((p) => p.position === pos);
      return list.length ? `<h3>${POS[pos][0]}</h3>${list.map(row).join("")}` : "";
    }).join("")}${src ? `<p class="v44N">Источник: <a href="${esc(src)}" target="_blank" rel="noopener" style="color:inherit">${esc(t.source_name || "состав сборной")}</a></p>` : ""}`;
  }
  // the goals of the player at the tournament: asked at every visit, the last answer stays on the screen meanwhile
  async function loadMan(id) {
    try { const d = await api(`/players/${encodeURIComponent(id)}/goals`); st.manGoals[id] = d.items || []; } catch { return; }
    if (st.player === id) paint();
  }
  const manTiles = () => { const side = (k) => ({ tri: k, name: nm(k), logo: uri[k] }); return (st.manGoals[st.player] || []).map((g) => ({ ...g, scorer_id: null, away: side(g.left), home: side(g.right), away_score: g.left_score, home_score: g.right_score })); };
  function manGoalsHtml(id) {
    const items = st.manGoals[id] || [], quiet = window.HOHV27 && window.HOHV27.hidden && window.HOHV27.hidden();
    if (!items.length) return "";
    if (quiet) return '<h3>Голы на турнире</h3><p class="v44N">Включён режим «без спойлеров»: голы скрыты.</p>';
    const none = items.filter((g) => !g.clip_url).length, can = Boolean(window.HOHV27 && window.HOHV27.full);
    const row = (g, i) => {
      const opp = g.left === g.team ? g.right : g.left, play = g.clip_url && can;
      const inner = `<span class="pic">${play && g.poster_url ? `<img loading="lazy" decoding="async" src="${esc(g.poster_url)}" alt="">` : play ? "" : flag(opp)}${play ? '<i><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15l13-7.5z"/></svg></i>' : ""}</span>`
        + `<span><b>${esc(nm(g.left))} — ${esc(nm(g.right))}</b><small>счёт стал ${g.left_score}:${g.right_score}, ${esc(msk(g.start).day)}</small><small>${esc(g.period_short)} ${esc(g.time)}${g.tag_ru ? `, ${esc(g.tag_ru)}` : ""}${play ? "" : " · без видео"}</small></span>`;
      return play ? `<button type="button" class="v44MG" data-v27-full="${i}" aria-label="Смотреть гол">${inner}</button>` : `<div class="v44MG">${inner}</div>`;
    };
    return `<h3>Голы на турнире: ${items.length}</h3>${items.map(row).join("")}${none && none < items.length ? `<p class="v44N">Видео есть не для всех голов: ${items.length - none} из ${items.length}.</p>` : ""}`;
  }
  let voice = null;
  function say(el) {
    if (voice) voice.pause();
    const a = (voice = new Audio(el.dataset.v44Say)), lit = (on) => document.querySelectorAll(".v44Say").forEach((b) => b.classList.toggle("on", on));
    a.onended = a.onpause = () => { if (voice === a) lit(false); };
    lit(true);
    const p = a.play();
    if (p && p.catch) p.catch(() => { if (voice === a) lit(false); });
  }
  // «Фото: author, licence, кадрировано»: a free licence asks for it
  function creditHtml(c) {
    if (!c) return "";
    const link = (u, text) => (web(u) ? `<a href="${esc(u)}" target="_blank" rel="noopener" style="color:inherit">${esc(text)}</a>` : esc(text));
    return `<p class="v44N v44Cr">Фото: ${link(c.source_url, `${c.author}, Wikimedia Commons`)}, ${link(c.licence_url, c.licence)}, кадрировано</p>`;
  }
  function playerHtml(id) {
    const d = st.data[id], p = d && d.player;
    if (!p) return waitHtml(d, "Профиль не загрузился. Попробуйте позже.");
    const dr = p.draft, SIDE = { L: "левый", R: "правый" }, audio = p.pronunciation && file(p.pronunciation.audio_url), photo = file(p.photo);
    const season = (p.season || []).map((s) => {
      const line = p.position === "G" ? [["Матчи", s.gp], ["Пропускает за матч", s.gaa], ["Доля отражённых", s.sv_pct]] : [["Матчи", s.gp], ["Голы", s.g], ["Передачи", s.a], ["Очки", s.p], ["Плюс-минус", s.plus_minus], ["Штраф", s.pim]];
      return `<div class="v44S"><div style="font-size:16px"><span>${esc([s.team, s.league].filter(Boolean).join(", "))}</span></div>${line.map(([l, v]) => fact(l, typeof v === "number" ? dec(v) : v)).join("")}</div>`;
    }).join("");
    const draft = dr ? fact(`Драфт НХЛ ${dr.year || ""}`, [dr.round ? `${dr.round}-й раунд` : "", dr.overall ? `№ ${dr.overall}` : "", dr.team].filter(Boolean).join(", ")) : fact("Драфт НХЛ", p.draft_eligible ? `доступен в ${p.draft_eligible}` : null);
    const own = !st.team && st.starTeam ? `<button type="button" class="v44K" data-v44-team="${esc(st.starTeam)}">${flag(st.starTeam)}<span>${esc(nm(st.starTeam))}<small>Состав сборной</small></span>›</button>` : "";
    const sayHtml = audio ? `<button type="button" class="v44Say" data-v44-say="${esc(audio)}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" fill="currentColor"/><path d="M15.5 9a4.2 4.2 0 0 1 0 6M18.3 6.3a8 8 0 0 1 0 11.4"/></svg>Как произносится</button>` : "";
    const top = photo || audio ? `<div class="v44Man">${photo ? `<span class="ph"><img src="${esc(photo)}" alt="${esc(nameOf(p))}" onerror="this.parentNode.remove()"></span>` : ""}${sayHtml}</div>${photo ? creditHtml(p.photo_credit) : ""}` : "";
    return `${top}${manGoalsHtml(id)}${own}<div class="v44S"><div style="font-size:18px"><span>${esc(p.position_ru || (POS[p.position] || [])[1] || "")}</span><span>${p.number == null ? "" : `№ ${esc(p.number)}`}</span></div>${fact("Латиницей", p.name_ru ? p.name_en : null)}${fact("Клуб", [p.club, p.league].filter(Boolean).join(", "))}${fact("Дата рождения", date(p.birth_date))}${fact("Место рождения", p.birth_city)}${fact("Рост", p.height_cm ? `${p.height_cm} см` : null)}${fact("Вес", p.weight_kg ? `${p.weight_kg} кг` : null)}${fact("Хват", SIDE[p.shoots])}${draft}${fact("Права в НХЛ", p.nhl_rights && p.nhl_rights !== (dr && dr.team) ? p.nhl_rights : null)}</div>`
      + (!audio && p.pronunciation && p.pronunciation.text ? `<h3>Как произносится</h3><p>${esc(p.pronunciation.text)}</p><p class="v44N">Запись английскими буквами${p.pronunciation.source_url && web(p.pronunciation.source_url) ? `, <a href="${esc(p.pronunciation.source_url)}" target="_blank" rel="noopener" style="color:inherit">источник</a>` : ""}</p>` : "")
      + (season ? `<h3>Сезон 2026/27</h3>${season}` : "")
      + (p.summary_ru ? `<h3>Об игроке</h3><p>${esc(p.summary_ru)}</p>${p.summary_source_name ? `<p class="v44N">Источник: ${esc(p.summary_source_name)}</p>` : ""}` : "");
  }

  // ---- the whole page --------------------------------------------------------------------------------------------------------------
  const logoHtml = () => (T.look.logo ? `<img class="v44Logo" src="${esc(T.look.logo)}" alt="">` : "");
  function pageHtml() {
    let title = T.short, line = "26 декабря — 6 января", body = "", back = "", sign = logoHtml();
    if (st.other) { title = st.other.name; line = st.other.host ? "Комментатор Home of Hockey" : "Сетка болельщика"; back = st.direct ? "Назад" : "К рейтингу"; body = bracketHtml(); }
    else if (st.player) { const d = st.data[st.player], p = d && d.player; title = p ? nameOf(p) : "Игрок"; line = nm(st.team || st.starTeam); back = st.team ? nm(st.team) : "К матчам"; body = playerHtml(st.player); }
    else if (st.team) { title = nm(st.team); line = `Группа ${T.teams[st.team].group}`; back = st.fromMan ? "К игроку" : "К сборным"; body = teamHtml(st.team); }
    else {
      const me = st.d && st.d.me;
      if (locked() && me) line = `${points(me.points)} · место ${me.rank}`;
      body = seg([["m", "Матчи"], ["b", "Сетка"], ["t", "Рейтинг"], ["s", "Сборные"]], st.view, "view") + testHtml() + { m: matchesHtml, b: bracketHtml, t: boardHtml, s: teamsHtml }[st.view]();
    }
    const its = st.team || (st.player && st.starTeam);
    if (its && !st.other) sign = `<img class="v44F" style="width:60px;height:40px" src="${uri[its]}" alt="">`;
    const sp = T.look.sponsor;
    return `${st.ask ? askHtml() : ""}<div class="v44In"><div class="v44Top">${back ? `<button type="button" data-v44-close>‹ ${esc(back)}</button>` : ""}<div class="v44H">${sign}<div><h2>${esc(title)}</h2><p>${esc(line)}</p></div></div></div>`
      + `<div class="v44Body">${body}${sp ? `<div class="v44Sp">${sp.logo ? `<img src="${esc(sp.logo)}" alt="">` : ""}<span>${esc(sp.label)}</span></div>` : ""}</div></div>`;
  }

  // ---- the picture ----------------------------------------------------------------------------------------------------------------
  const pictures = () => Promise.all(Object.keys(uri).map((k) => (img[k] ? null : new Promise((done) => {
    const x = new Image();
    x.onload = () => { img[k] = x; done(); };
    x.onerror = () => done();
    x.src = uri[k];
  }))));
  function draw(canvas, bracket, total, max = 100, late = null) {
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
    const top = x.createLinearGradient(0, 0, W, 700); L.fade.forEach((c, i) => top.addColorStop(i / 2, c));
    x.fillStyle = top; x.fillRect(0, 0, W, 700);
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
    f(900, 50); t(total == null ? "Обыграй меня в приложении HOH" : `У меня ${points(total)} из ${max}`, mid, 1820, L.ice_ink, "center");
    f(700, 36); t(`${late ? `Заполнена ${msk(late).day} · ` : ""}Приложение Home of Hockey`, mid, 1876, L.ice_ink, "center");
    return true;
  }
  S.draw = draw;
  async function drawPicture() {
    const canvas = document.getElementById("v44Pic"), my = st.d && st.d.my;
    if (!canvas || !my) return;
    await pictures();
    try { if (document.fonts && document.fonts.load) await document.fonts.load('900 50px Inter', "Мой чемпион"); } catch {}
    draw(canvas, my.bracket, my.score.total || null, my.score.max, my.late);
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

  // ---- the tab, the page and the card on «Главное» ------------------------------------------------------------------------------------
  function toTop() { const page = document.getElementById("v44Page"); if (page) page.scrollTop = 0; }
  function go(view) {
    st.view = view;
    st.note = "";
    st.ask = false;
    toTop();
    if (view === "t" && Date.now() - st.boardAt > 15000) loadBoard();
    if (view === "m") { loadStars(); loadGoals(); if (Date.now() - st.gAt > 15000) loadGames(); }
    if (view === "s") loadData("teams", "/teams");
  }
  function open(view) {
    st.open = true;
    st.wait = st.hold = false;
    st.other = st.team = st.player = null;
    st.direct = false;
    if (!st.b) {
      let draft = null;
      try { draft = JSON.parse(store.get(DRAFT) || "null"); } catch {}
      const known = (list) => (Array.isArray(list) ? list.filter((k) => T.teams[k]) : []);
      st.b = draft ? { A: known(draft.A), B: known(draft.B), q: known(draft.q), s: known(draft.s), c: draft.c || null, t: draft.t || null } : empty();
    }
    if (st.d) st.b = st.d.my ? { ...empty(), ...st.d.my.bracket } : st.d.fill ? RULES.withFacts(st.b, st.d.fill.facts) : empty();
    if (!st.busy && Date.now() - st.at > 15000) load();
    if (view === "b") st.step = "grp";
    go(["m", "b", "t", "s"].includes(view) ? view : st.view);
    paint();
    return true;
  }
  // the tab is tapped: the line on top fills and the page is shown whole (v48); a link to the page (open) shows it at once
  function enter(view) {
    const M = window.HOHV48, there = (st.open && !st.wait) || st.hold;
    if (!M || !M.load || there) { if (M && M.going && M.going()) { open(view); M.cancel(); return true; } return open(view); }
    const all = () => Boolean(st.d && (st.view !== "m" || (st.g && st.stars && st.goals)));
    const had = all();
    // before open(): the line counts what is asked from here on
    M.load({
      root: () => document.getElementById("v44Page"),
      ready: () => !st.busy && (st.view === "m" ? !st.gBusy && Boolean(st.g || st.gAt) && !(st.starsAt && !st.stars) && !(st.goalsAt && !st.goals) : st.view === "t" ? !st.boardBusy : st.view === "s" ? Boolean(st.data.teams) : true),
      known: () => had && all(),
      drop: () => { if (st.wait) { st.open = st.wait = false; paint(); } },
      show: () => { st.wait = false; paint(); },
    });
    open(view);
    st.wait = true;
    paint();
    return true;
  }
  S.tab = enter;
  S.release = () => { if (st.hold) { st.hold = false; paint(); } };
  // one step back; on the first screen of the tab there is nothing to go back to
  function close() {
    if (st.ask) st.ask = false;
    else if (st.other && st.direct) { st.other = null; st.direct = false; st.open = false; }
    else if (st.other) { st.other = null; go("t"); }
    else if (st.player) { const at = st.team ? "teamTop" : "backTop", top = st[at] || 0; st.player = null; toTop(); if (top) { st[at] = 0; paint(); document.getElementById("v44Page").scrollTop = top; } }
    else if (st.team) { st.team = null; if (st.fromMan) { st.player = st.fromMan.id; st.starTeam = st.fromMan.team; st.fromMan = null; } toTop(); }
    else st.open = false;
    paint();
  }
  S.open = open;
  // one bracket opened from outside (the profile of a commentator, v52): «Назад» closes the page
  S.openOne = (id) => api(`/brackets/${encodeURIComponent(id)}`).then((r) => { open("t"); st.other = r; st.direct = true; st.step = "po"; toTop(); paint(); });
  S.close = close;
  S.nm = nm; // «Главное» (v56) names the teams on its tile
  const alive = () => Date.now() < SHOW_UNTIL;
  function paintTab() {
    const nav = document.getElementById("v42Nav");
    if (!nav) return;
    let b = document.getElementById("v44Nav");
    if (!alive()) { if (b) { b.remove(); nav.classList.remove("v44Six"); } return; }
    if (!b) {
      b = document.createElement("button");
      b.type = "button";
      b.id = "v44Nav";
      b.innerHTML = `${T.look.logo ? `<img src="${esc(T.look.logo)}" alt="">` : ""}<span>МЧМ</span>`;
      nav.insertBefore(b, nav.children[2] || null);
      nav.classList.add("v44Six");
    }
    if (st.open) { if (b.getAttribute("aria-current") !== "page") b.setAttribute("aria-current", "page"); } else if (b.hasAttribute("aria-current")) b.removeAttribute("aria-current");
  }
  // one thin line, and only while this person can still fill in the bracket; the tournament has its own tab (the owner, 2026-12-28)
  function cardHtml() {
    const d = st.d;
    if (!d || d.my || (d.locked && !d.fill)) return "";
    return '<button type="button" data-v44-open="b"><span>Сетка МЧМ</span><i>Заполнить сетку ›</i></button>';
  }
  // one element for the whole life of the page: «Главное» is put aside while a player is open (V15.keep), and a second card would come back with it
  let onlyCard = null;
  function paintCard() {
    const bar = document.getElementById("v42Bar"), tab = (window.HOHV42 && window.HOHV42.state.tab) || document.documentElement.dataset.v42Tab;
    let card = document.getElementById("v44Card");
    if (!bar || !alive() || tab !== "home") { if (card) card.remove(); return; }
    if (!st.open) {
      if (!st.busy && Date.now() - st.at > FRESH_MS) load();
    }
    const html = cardHtml();
    if (!html) { if (card) card.remove(); return; }
    if (!card) {
      card = onlyCard;
      if (!card) {
        card = onlyCard = document.createElement("section");
        card.id = "v44Card";
        card.setAttribute("aria-label", T.short);
      }
      bar.before(card);
    }
    if (card.v44Html !== html) { card.innerHTML = html; card.v44Html = html; }
  }
  function paint() {
    paintTab();
    paintCard();
    let page = document.getElementById("v44Page");
    const rootCls = document.documentElement.classList, shown = (st.open && !st.wait) || st.hold;
    if (!st.open && st.wait) { st.wait = false; if (window.HOHV48) window.HOHV48.cancel(); } // «Назад» while it was on its way
    rootCls.toggle("v44Tab", st.open);
    rootCls.toggle("v44Open", shown);
    rootCls.toggle("v44Held", Boolean(st.hold && page));
    // a clip goes only while its feed is on the screen
    if ((!st.open || st.view !== "m" || st.player || st.team || st.other) && feed && feed.querySelector("video") && window.HOHV27.stop) window.HOHV27.stop();
    if (st.hold && page) { page.classList.add("v44Hold"); return; }
    if (!st.open) { if (page) page.remove(); return; }
    if (!page) {
      page = document.createElement("main");
      page.id = "v44Page";
      page.setAttribute("aria-label", T.short);
      document.body.appendChild(page);
    }
    page.classList.toggle("v44Wait", st.wait);
    page.classList.remove("v44Hold");
    const html = pageHtml();
    if (page.v44Html === html) { if (feed && feed.isConnected && feed.v44Html !== goalsHtml()) placeAgain(); else placeGoals(); return; }
    const top = page.scrollTop, strip = page.querySelector(".v44Stars"), left = strip ? strip.scrollLeft : st.starLeft || 0;
    page.innerHTML = html;
    page.v44Html = html;
    placeGoals();
    const again = page.querySelector(".v44Stars");
    if (again && left) again.scrollLeft = left;
    if (strip) st.starLeft = left;
    page.scrollTop = top;
    if (st.view === "b" && st.step === "pic" && !st.other) drawPicture();
  }
  S.paint = paint;
  function edited() {
    st.note = "";
    store.set(DRAFT, JSON.stringify(st.b));
    paint();
  }
  // on window: several older layers stop the event on document before it could reach a listener there
  window.addEventListener("click", (e) => {
    const t = e.target && e.target.closest ? e.target : null;
    if (!t) return;
    // another tab of the app: the page goes away and the tap does its own work
    if (st.open && t.closest("#v42Nav [data-v42-tab]")) {
      // before v42 takes the tap: with the line on top the page stays until the other tab is whole
      const M = window.HOHV48;
      if (!st.wait) st.hold = Boolean(M && M.load && window.HOHV42);
      st.open = st.wait = st.ask = false;
      paint();
      return;
    }
    const el = t.closest("#v44Nav,#v44Card button,#v44Page button");
    if (!el || el.disabled) return;
    const d = el.dataset;
    if (d.hohLogin !== undefined) return; // the sign-in button belongs to the login layer
    e.preventDefault();
    e.stopPropagation();
    if (d.v27Step) { window.HOHV27.step(el); return; }
    if (d.v27Who !== undefined) { window.HOHV27.who(el, goalTiles()); return; }
    if (d.v27Play !== undefined) { window.HOHV27.play(el, goalTiles()); return; }
    if (d.v27Full !== undefined) { window.HOHV27.full(el, st.player ? manTiles() : goalTiles()); return; }
    if (d.v44Say) { say(el); return; }
    if (d.v44Reveal) { window.HOHV27.reveal(); placeAgain(); paint(); return; }
    if (el.id === "v44Nav") { enter(st.open ? "m" : undefined); return; }
    if (d.v44Open) { enter(d.v44Open); return; }
    if (d.v44Close !== undefined) close();
    else if (d.v44View) { go(d.v44View); paint(); }
    else if (d.v44Step) { st.step = d.v44Step; st.note = ""; toTop(); paint(); }
    else if (d.v44Past !== undefined) { st.past = !st.past; paint(); }
    else if (d.v44Retry !== undefined) { load(); loadGames(); }
    else if (d.v44Save !== undefined) save();
    else if (d.v44Share) share(d.v44Share);
    else if (d.v44Team) { st.fromMan = st.player ? { id: st.player, team: st.starTeam } : null; st.player = null; st.team = d.v44Team; loadData(d.v44Team, `/teams/${d.v44Team}`); toTop(); paint(); }
    else if (d.v44Star) openMan(d.v44Star, d.t);
    else if (d.v44Player) { st.teamTop = document.getElementById("v44Page").scrollTop; st.player = d.v44Player; loadMan(d.v44Player); loadData(d.v44Player, `/players/${encodeURIComponent(d.v44Player)}`); toTop(); paint(); }
    else if (d.v44Sc) {
      const [no, i, step] = d.v44Sc.split(",").map(Number), g = gameOf(no);
      if (!g || !g.open || !g.my || st.gSaving[no]) return;
      st.sc[no] = scoreOf(g).map((n, k) => (k === i ? Math.max(0, Math.min(T.pick.max, n + step)) : n));
      delete st.gNote[no];
      paint();
    } else if (d.v44Win) pickTeam(Number(d.v44Win), d.t);
    else if (d.v44Pickgo) saveScore(Number(d.v44Pickgo));
    else if (d.v44Noscore) noScore(Number(d.v44Noscore));
    else if (d.v44Change || d.v44Addscore) {
      const no = Number(d.v44Change || d.v44Addscore);
      if (st.gSaving[no]) return;
      delete st.sc[no];
      delete st.gNote[no];
      st.gStep[no] = d.v44Change ? "pick" : "score";
      paint();
    }
    else if (d.v44One) {
      api(`/brackets/${encodeURIComponent(d.v44One)}`).then((r) => { st.other = r; st.step = "po"; toTop(); paint(); }).catch(() => { st.boardAt = 0; loadBoard(); });
    } else if (d.v44Test) {
      api("/test", { method: "POST", body: JSON.stringify({ action: d.v44Test }) }).then((r) => { if (d.v44Test === "reset") st.b = empty(); take(r); loadBoard(); loadGames(); paint(); }).catch(() => {});
    } else if (readOnly()) return;
    else if (d.v44Ask !== undefined) { st.ask = true; paint(); }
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
    new MutationObserver(() => { if (!pending) pending = setTimeout(() => { pending = null; paintTab(); paintCard(); }, 120); }).observe(document.body, { childList: true, subtree: true });
  }
  // signed in while the page waits for it: what the person has already confirmed is saved by itself
  setInterval(() => {
    closeStarted();
    if (!st.open || !signedIn()) return;
    if (st.login) { st.login = false; save(); }
    if (st.gLogin) savePick(st.gLogin.no, st.gLogin.guess);
  }, 1500);
  paint();
}
