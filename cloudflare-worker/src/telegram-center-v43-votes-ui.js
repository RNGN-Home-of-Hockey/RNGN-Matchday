// Live Center v43: «огонёк» под голом — the screen part (see telegram-center-v43-votes.js for the why and the API).
//  - a 🔥 with the number of fans who gave it, on every goal the older layers draw: the tiles of the goals feed (.v27Goal with
//    data-v27-key), the goals of a match (.v26List[data-v26-game] .v26Goal[data-goal]) and of a player (.v26Goal[data-pg-goal]);
//  - a tap puts my 🔥 (a stick hits a puck, the flame flares up), a second tap takes it back; a guest is asked to sign in;
//  - the goals feed of the home screen and the windows with one goal give a place for a big «Топовый гол» button ([data-v43-slot]):
//    the same vote, the same number everywhere;
//  - «Лучшие голы недели» on the home screen, right under the goals feed: the most 🔥 of this week (of the last one on a quiet Monday).
// The function is served as text (fn.toString()), so it must not use anything from outside itself.
export function votesApp() {
  const H = window.HOHV15;
  if (!H || window.HOHV43) return;
  const S = (window.HOHV43 = {});
  const API = "/api/telegram-center-v43";
  const FRESH_MS = 60000;
  const BATCH = 60;
  // key "<game>:<event>" → {n, mine, at}
  const votes = new Map();
  const st = { week: null, weekAt: 0, weekBusy: false, sheet: null };
  S.votes = votes;
  S.state = st;
  const esc = (v) => String(v == null ? "" : v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const signedIn = () => { const a = window.HOHAuth; return a && typeof a.signedIn === "function" ? Boolean(a.signedIn()) : Boolean(window.Telegram && window.Telegram.WebApp && window.Telegram.WebApp.initData); };
  const reduced = () => { try { return Boolean(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches); } catch { return false; } };
  const KEY = /^w?\d{1,12}:\d{1,9}$/; // w = a goal of МЧМ
  const STICK = '<svg class="v43Stick" viewBox="0 0 48 48" aria-hidden="true"><path d="M14 3 27 33h11" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/></svg><i class="v43Puck"></i><b class="v43Flame">🔥</b>';

  function css() {
    if (document.getElementById("v43css")) return;
    const style = document.createElement("style");
    style.id = "v43css";
    style.textContent = `
.v43Fire{position:relative;display:inline-flex;align-items:center;justify-content:center;gap:4px;min-width:46px;height:30px;padding:0 10px;border:1px solid rgba(255,138,61,.45);border-radius:99px;background:rgba(255,90,0,.08);color:#ff7a33;font:inherit;font-size:13px;font-weight:900;line-height:1;white-space:nowrap;cursor:pointer;-webkit-tap-highlight-color:transparent;user-select:none;transition:transform .12s,background .15s,color .15s}
.v43Fire i{font-style:normal}
.v43Fire span{font-variant-numeric:tabular-nums}
.v43Fire:active{transform:scale(.92)}
.v43Fire.on{border-color:transparent;background:linear-gradient(135deg,#ff8a3d,#ff4d00);color:#fff;box-shadow:0 4px 14px rgba(255,77,0,.38)}
.v43Fire.zero span{display:none}
html.v15Light .v43Fire:not(.on){background:#fff3ea;color:#d94a00;border-color:#ffc9a6}
.v43Fire.busy{opacity:.75}
/* on a tile of the feed: a pill on the picture, top left */
.v27Goal{position:relative}
.v27Goal>.v43Fire{position:absolute;left:8px;top:8px;z-index:2;height:28px;min-width:42px;padding:0 9px;border-color:rgba(255,255,255,.28);background:rgba(10,11,16,.62);color:#fff;-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px)}
html.v15Light .v27Goal>.v43Fire:not(.on){background:rgba(10,11,16,.62);color:#fff;border-color:rgba(255,255,255,.28)}
.v27Goal>.v43Fire.on{background:linear-gradient(135deg,#ff8a3d,#ff4d00)}
/* the big one: a goal feed card, the window of a goal */
.v43Fire.big{width:100%;height:50px;gap:8px;border-radius:14px;font-size:16px}
.v43Fire.big i{font-size:22px}
.v43Fire.big b{font-weight:900}
.v43Fire.big span{min-width:20px;padding:4px 8px;border-radius:99px;background:rgba(255,122,51,.18);font-size:14px;text-align:center}
.v43Fire.big.on span{background:rgba(255,255,255,.24)}
.v43Fire.big:active{transform:scale(.97)}
html.v15Light :is(.v27Ov,.v43Player) .v43Fire.big:not(.on){background:rgba(255,90,0,.12);color:#ff8a4d;border-color:rgba(255,138,61,.45)}
/* the page of МЧМ is dark in both themes and has colours of its own for buttons */
#v44Page .v43Fire.big:not(.on){background:rgba(255,90,0,.12);color:#ff8a4d;border-color:rgba(255,138,61,.45)}
#v44Page .v43Fire.big{font-size:16px;font-weight:900}
.v26Right{display:flex;flex-direction:column;align-items:flex-end}
.v26Right .v43Fire{margin-top:6px}
/* the tap: the stick hits the puck, the flame flares up */
.v43Burst{position:absolute;left:50%;top:50%;width:64px;height:64px;margin:-32px 0 0 -32px;pointer-events:none;z-index:3;color:#ff6a1a}
.v43Stick{position:absolute;left:4px;top:2px;width:40px;height:40px;transform-origin:14px 3px;animation:v43Swing .42s cubic-bezier(.3,1.4,.6,1) both}
.v43Puck{position:absolute;left:30px;top:33px;width:11px;height:6px;border-radius:50%;background:#14151c;box-shadow:0 0 0 1.5px #ff8a3d;animation:v43Shot .62s .18s ease-out both}
.v43Flame{position:absolute;left:21px;top:14px;font-size:22px;line-height:1;animation:v43Pop .7s .12s ease-out both}
@keyframes v43Swing{0%{transform:rotate(-38deg);opacity:0}25%{opacity:1}70%{transform:rotate(22deg)}100%{transform:rotate(14deg);opacity:0}}
@keyframes v43Shot{0%{transform:translate(0,0);opacity:1}100%{transform:translate(34px,-30px) scale(.7);opacity:0}}
@keyframes v43Pop{0%{transform:scale(.2);opacity:0}35%{transform:scale(1.6) translateY(-8px);opacity:1}100%{transform:scale(1) translateY(-26px);opacity:0}}
@media (prefers-reduced-motion:reduce){.v43Burst{display:none}}
/* a guest: one line and the button to sign in */
.v43Sheet{position:fixed;left:12px;right:12px;bottom:calc(86px + env(safe-area-inset-bottom,0px));z-index:10000;display:grid;gap:10px;padding:14px;border:1px solid rgba(255,138,61,.35);border-radius:18px;background:rgba(16,17,24,.96);color:#f4f5f9;box-shadow:0 18px 40px rgba(0,0,0,.45);animation:v43Up .18s ease-out}
/* over the window of a goal (.v27Ov is 9999) */
html.v15Light .v43Sheet{background:#fff;color:#10121c;border-color:#ffc9a6;box-shadow:0 18px 40px rgba(20,24,40,.18)}
.v43Sheet p{margin:0;font-size:14px;font-weight:700;line-height:1.35}
.v43Sheet .hohNeedLogin{margin:0;padding:0;border:0;background:none}
.v43Sheet .hohLoginBtn{width:100%}
@keyframes v43Up{from{transform:translateY(12px);opacity:0}}
/* «Лучшие голы недели» */
#v43Best{display:grid;gap:10px;min-width:0}
.v43BestHead{display:flex;align-items:baseline;justify-content:space-between;gap:10px}
.v43BestHead b{font-size:18px;font-weight:900;color:var(--v42-ink,#f7f7fb)}
.v43BestHead small{font-size:12px;font-weight:700;color:var(--v42-muted,#9094a8);white-space:nowrap}
/* a ribbon to the edge of the screen (the owner, 2026-12-28); the dates in the head say which week it is */
.v43List{display:flex;gap:10px;overflow-x:auto;scroll-snap-type:x proximity;margin-right:calc(-1*var(--v27-pad,0px));padding-right:var(--v27-pad,0px);scroll-padding-right:var(--v27-pad,0px);scrollbar-width:none;-webkit-overflow-scrolling:touch}
.v43List::-webkit-scrollbar{display:none}
.v43Row{position:relative;flex:0 0 min(236px,72vw);scroll-snap-align:start;display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:0 8px;overflow:hidden;border:1px solid var(--v42-line,#282b38);border-radius:16px;background:var(--v42-card,rgba(18,20,29,.84));color:var(--v42-ink,#f7f7fb);min-width:0}
.v43Row.top{border-color:rgba(255,106,26,.55)}
.v43Rank{position:absolute;left:8px;top:8px;z-index:1;display:grid;place-items:center;width:28px;height:28px;border-radius:9px;background:rgba(11,13,20,.8);color:#fff;font-size:15px;font-weight:900;pointer-events:none}
.v43Row.top .v43Rank{background:#d04600}
.v43Thumb{grid-column:1/-1;position:relative;display:block;width:100%;aspect-ratio:16/9;padding:0;border:0;overflow:hidden;background:#0c0e14;cursor:pointer}
.v43Thumb img{width:100%;height:100%;object-fit:cover;display:block}
.v43Thumb::before{content:"";position:absolute;left:50%;top:50%;width:44px;height:44px;margin:-22px;border-radius:50%;background:#ff5a00}
.v43Thumb::after{content:"";position:absolute;left:50%;top:50%;margin:-8px 0 0 -5px;border-style:solid;border-width:8px 0 8px 13px;border-color:transparent transparent transparent #fff}
.v43Thumb.none::before,.v43Thumb.none::after{display:none}
.v43Row>.v43Who{padding:9px 0 10px 10px}.v43Row>.v43Fire{margin-right:10px}
.v43Who{display:grid;gap:2px;min-width:0}
.v43Who b{font-size:14.5px;font-weight:800;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.v43Who small{font-size:12px;font-weight:700;color:var(--v42-muted,#9094a8);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.v43Empty{margin:0;padding:12px 14px;border:1px dashed rgba(255,138,61,.45);border-radius:16px;font-size:13px;font-weight:700;line-height:1.4;color:var(--v42-muted,#9094a8)}
.v43Player{position:fixed;inset:0;z-index:90;display:grid;place-content:center;grid-template-columns:minmax(0,520px);gap:12px;padding:16px;background:rgba(0,0,0,.97)}
.v43Player video{width:100%;max-width:720px;max-height:80vh;border-radius:14px;background:#000}
.v43Player [data-v43-close]{position:absolute;top:calc(14px + env(safe-area-inset-top,0px));right:14px;width:40px;height:40px;border:0;border-radius:50%;background:rgba(255,255,255,.14);color:#fff;font-size:22px;cursor:pointer}
`;
    document.head.appendChild(style);
  }

  // ---- the goals on the screen -------------------------------------------------------------------------------------------------------
  // a layer that gives [data-v43-slot] gets the big button there
  const withSlot = (el, key) => { const slot = el.querySelector("[data-v43-slot]"); return { key, host: el, slot: slot || el, big: Boolean(slot) }; };
  function spots() {
    const out = [];
    document.querySelectorAll(".v27Goal[data-v27-key]").forEach((el) => out.push(withSlot(el, el.dataset.v27Key)));
    document.querySelectorAll(".v27OvBox[data-v27-key],.v43Player[data-v27-key]").forEach((el) => out.push(withSlot(el, el.dataset.v27Key)));
    document.querySelectorAll(".v26List[data-v26-game] .v26Goal[data-goal]").forEach((el) => {
      const list = el.closest(".v26List");
      out.push({ key: `${list.dataset.v26Game}:${el.dataset.goal}`, host: el, slot: el.querySelector(".v26Right") || el });
    });
    document.querySelectorAll(".v26Goal[data-pg-goal]").forEach((el) => out.push({ key: el.dataset.pgGoal, host: el, slot: el.querySelector(".v26Right") || el }));
    return out.filter((s) => KEY.test(s.key || ""));
  }

  function paintButton(b, key) {
    const v = votes.get(key);
    const n = v ? v.n : 0, mine = Boolean(v && v.mine);
    const label = mine ? `Ваш огонёк. Всего огоньков: ${n}. Нажмите, чтобы снять` : `Поставить огонёк голу. Сейчас огоньков: ${n}`;
    const cls = `v43Fire${b.dataset.v43Big ? " big" : ""}${mine ? " on" : ""}${n ? "" : " zero"}${v && v.busy ? " busy" : ""}`;
    if (b.className !== cls) b.className = cls;
    if (b.getAttribute("aria-pressed") !== String(mine)) b.setAttribute("aria-pressed", String(mine));
    if (b.getAttribute("aria-label") !== label) b.setAttribute("aria-label", label);
    const num = b.querySelector("span");
    if (num && num.textContent !== String(n)) num.textContent = String(n);
  }

  function paint() {
    css();
    const want = [];
    for (const s of spots()) {
      // a tile of the feed is a <button> itself: the fire inside it is a span with the role of a button
      let b = s.host.querySelector(`.v43Fire[data-v43-key="${s.key}"]`);
      if (!b) {
        s.host.querySelectorAll(".v43Fire").forEach((x) => x.remove());
        b = document.createElement(s.host.tagName === "BUTTON" ? "span" : "button");
        if (b.tagName === "BUTTON") b.type = "button"; else { b.setAttribute("role", "button"); b.tabIndex = 0; }
        b.dataset.v43Key = s.key;
        if (s.big) b.dataset.v43Big = "1";
        b.innerHTML = `<i aria-hidden="true">🔥</i>${s.big ? "<b>Топовый гол</b>" : ""}<span>0</span>`;
        s.slot.appendChild(b);
      }
      paintButton(b, s.key);
      const v = votes.get(s.key);
      if (!v || (!v.busy && Date.now() - v.at > FRESH_MS)) want.push(s.key);
    }
    if (want.length) load([...new Set(want)]);
    paintBest();
  }
  S.paint = paint;

  const asking = new Set();
  async function load(keys) {
    const fresh = keys.filter((k) => !asking.has(k));
    if (!fresh.length || typeof H.api !== "function") return;
    fresh.forEach((k) => asking.add(k));
    await null; // never inside the paint() that asked
    for (let i = 0; i < fresh.length; i += BATCH) {
      const part = fresh.slice(i, i + BATCH);
      try {
        const d = await H.api(`${API}/votes?goals=${encodeURIComponent(part.join(","))}`);
        const at = Date.now();
        for (const k of part) {
          const x = d && d.votes && d.votes[k];
          const old = votes.get(k);
          if (old && old.busy) continue;
          votes.set(k, { n: x ? Number(x.n) || 0 : 0, mine: Boolean(x && x.mine), at });
        }
      } catch {
        const at = Date.now();
        for (const k of part) if (!votes.has(k)) votes.set(k, { n: 0, mine: false, at });
      } finally {
        part.forEach((k) => asking.delete(k));
      }
    }
    paintAll();
  }

  function paintAll() {
    document.querySelectorAll(".v43Fire[data-v43-key]").forEach((b) => paintButton(b, b.dataset.v43Key));
  }

  // ---- a tap ------------------------------------------------------------------------------------------------------------------------
  function burst(b) {
    if (reduced()) return;
    const x = document.createElement("span");
    x.className = "v43Burst";
    x.innerHTML = STICK;
    b.appendChild(x);
    setTimeout(() => x.remove(), 950);
    try { const hf = window.Telegram && window.Telegram.WebApp && window.Telegram.WebApp.HapticFeedback; if (hf) hf.impactOccurred("medium"); } catch {}
  }

  function closeSheet() { if (st.sheet) { st.sheet.remove(); st.sheet = null; } }
  function askLogin() {
    closeSheet();
    const a = window.HOHAuth;
    const text = "Войдите, чтобы ставить огонёк лучшим голам. Один болельщик — один огонёк за гол.";
    const sheet = document.createElement("div");
    sheet.className = "v43Sheet";
    sheet.setAttribute("role", "dialog");
    sheet.innerHTML = a && typeof a.needLogin === "function" ? a.needLogin(text) : `<p>${esc(text)}</p>`;
    document.body.appendChild(sheet);
    st.sheet = sheet;
    setTimeout(() => { if (st.sheet === sheet) closeSheet(); }, 7000);
  }
  S.askLogin = askLogin;

  async function vote(key, b) {
    if (!signedIn()) { askLogin(); return; }
    const old = votes.get(key) || { n: 0, mine: false, at: 0 };
    if (old.busy) return;
    const on = !old.mine;
    votes.set(key, { n: Math.max(0, old.n + (on ? 1 : -1)), mine: on, at: Date.now(), busy: true });
    paintAll();
    if (on && b) burst(b);
    const [game_pk, event_id] = key.split(":").map(Number);
    try {
      const d = await H.api(`${API}/vote`, { method: "POST", body: JSON.stringify(key[0] === "w" ? { goal: key, on } : { game_pk, event_id, on }) });
      votes.set(key, { n: Number(d && d.n) || 0, mine: Boolean(d && d.mine), at: Date.now() });
      st.weekAt = 0;
    } catch (e) {
      votes.set(key, { n: old.n, mine: old.mine, at: Date.now() });
      if (/missing_telegram_init_data|401|need_login/.test(String(e && e.message))) askLogin();
    }
    paintAll();
    paintBest();
  }
  S.vote = vote;

  // ---- «Лучшие голы недели» ----------------------------------------------------------------------------------------------------------
  const MONTHS = ["янв", "фев", "мар", "апр", "мая", "июн", "июл", "авг", "сен", "окт", "ноя", "дек"];
  const day = (iso) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || ""); return m ? `${Number(m[3])} ${MONTHS[Number(m[2]) - 1]}` : ""; };
  async function loadWeek() {
    if (st.weekBusy || typeof H.api !== "function") return;
    st.weekBusy = true;
    const asked = Date.now();
    try {
      await null;
      const d = await H.api(`${API}/week`);
      if (d && d.week) { st.week = d; st.weekAsked = asked; }
    } catch {} finally {
      st.weekAt = Date.now();
      st.weekBusy = false;
      paintBest();
    }
  }
  function bestHtml() {
    const d = st.week;
    if (!d) return "";
    const use = d.week && d.week.goals.length ? { w: d.week, title: "Лучшие голы недели" } : d.previous && d.previous.goals.length ? { w: d.previous, title: "Лучшие голы недели" } : null;
    if (!use) return '<div class="v43BestHead"><b>🔥 Лучшие голы недели</b></div><p class="v43Empty">Ставьте огонёк голам, которые понравились: один болельщик — один огонёк за гол. Самые «горячие» голы недели соберутся здесь.</p>';
    const rows = use.w.goals.slice(0, 3).map((g, i) => { // three best goals, no more (owner 2026-12-14)
      const name = g.scorer_ru || g.scorer_en || "Гол";
      const score = g.away_score != null && g.home_score != null ? `${esc(g.away_tri || "")} ${Number(g.away_score)}:${Number(g.home_score)} ${esc(g.home_tri || "")}` : `${esc(g.away_tri || "")} — ${esc(g.home_tri || "")}`;
      const when = [g.period, g.time].filter(Boolean).join(" ");
      const thumb = g.clip_url
        ? `<button type="button" class="v43Thumb" data-v43-play="${esc(g.key)}" aria-label="Смотреть гол: ${esc(name)}">${g.poster_url ? `<img src="${esc(g.poster_url)}" alt="" loading="lazy">` : ""}</button>`
        : '<span class="v43Thumb none"></span>';
      return `<div class="v43Row${i === 0 ? " top" : ""}"><span class="v43Rank">${i + 1}</span>${thumb}<span class="v43Who"><b>${g.scorer_id && H.keep ? `<button type="button" class="v27Who" data-v43-who="${Number(g.scorer_id)}">${esc(name)}</button>` : esc(name)}</b><small>${score}${when ? ` · ${esc(when)}` : ""}</small></span><button type="button" data-v43-key="${esc(g.key)}" class="v43Fire"><i aria-hidden="true">🔥</i><span>${Number(g.votes) || 0}</span></button></div>`;
    }).join("");
    return `<div class="v43BestHead"><b>🔥 ${use.title}</b><small>${esc(day(use.w.first_day))} – ${esc(day(use.w.last_day))}</small></div><div class="v43List">${rows}</div>`;
  }
  function paintBest() {
    const home = document.querySelector("#view .v27Home");
    if (!home) return;
    if (!st.weekBusy && (!st.weekAt || Date.now() - st.weekAt > FRESH_MS)) loadWeek();
    let box = home.querySelector("#v43Best");
    const html = bestHtml();
    if (!html) { if (box) box.remove(); return; }
    if (!box) {
      box = document.createElement("section");
      box.id = "v43Best";
      box.className = "v27Sec";
      box.dataset.sec = "best";
      const goals = home.querySelector('.v27Sec[data-sec="goals"]');
      if (goals) { box.style.order = goals.style.order || ""; goals.after(box); } else home.appendChild(box);
    }
    if (box.dataset.v43Html !== html) {
      const left = (box.querySelector(".v43List") || {}).scrollLeft || 0; // a new number does not throw the ribbon back
      box.innerHTML = html;
      box.dataset.v43Html = html;
      if (left && box.querySelector(".v43List")) box.querySelector(".v43List").scrollLeft = left;
      // the week list knows the numbers: they go to the same memory as the buttons of the feed
      for (const w of [st.week.week, st.week.previous]) for (const g of (w && w.goals) || []) { const v = votes.get(g.key); if (!v || (!v.busy && v.at <= st.weekAsked)) votes.set(g.key, { n: Number(g.votes) || 0, mine: Boolean(g.mine), at: Date.now() }); }
    }
    paintAll(); // the same goal may be in the feed and in the window: one number everywhere
  }

  function play(key) {
    const all = st.week ? [...((st.week.week && st.week.week.goals) || []), ...((st.week.previous && st.week.previous.goals) || [])] : [];
    const g = all.find((x) => x.key === key);
    if (!g || !g.clip_url) return;
    document.querySelectorAll("video").forEach((v) => v.pause()); // a clip of the feed does not play under this one
    const box = document.createElement("div");
    box.className = "v43Player";
    box.dataset.v27Key = g.key;
    box.innerHTML = `<video src="${esc(g.clip_url)}"${g.poster_url ? ` poster="${esc(g.poster_url)}"` : ""} controls autoplay playsinline></video><div class="v27FireSlot" data-v43-slot></div><button type="button" aria-label="Закрыть" data-v43-close>×</button>`;
    document.body.appendChild(box);
  }

  // on window and in capture: several older layers stop the event on document, and a tile of the feed would open its video
  window.addEventListener("click", (e) => {
    const t = e.target && e.target.closest ? e.target : null;
    if (!t) return;
    const fire = t.closest(".v43Fire[data-v43-key]");
    if (fire) { e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation(); vote(fire.dataset.v43Key, fire); return; }
    const who = t.closest("[data-v43-who]");
    if (who) { e.preventDefault(); e.stopPropagation(); H.keep(); H.openPlayer(Number(who.dataset.v43Who)); return; }
    const p = t.closest("[data-v43-play]");
    if (p) { e.preventDefault(); e.stopPropagation(); play(p.dataset.v43Play); return; }
    const player = t.closest(".v43Player");
    if (player && (t.closest("[data-v43-close]") || t === player)) { player.remove(); return; }
    if (st.sheet && !t.closest(".v43Sheet")) closeSheet();
  }, true);
  window.addEventListener("keydown", (e) => {
    const t = e.target;
    if ((e.key === "Enter" || e.key === " ") && t && t.matches && t.matches("span.v43Fire[data-v43-key]")) { e.preventDefault(); e.stopPropagation(); vote(t.dataset.v43Key, t); }
  }, true);

  let pending = null;
  const soon = () => { if (pending) return; pending = setTimeout(() => { pending = null; paint(); }, 120); };
  if (typeof MutationObserver === "function" && document.body) new MutationObserver(soon).observe(document.body, { childList: true, subtree: true });
  paint();
}
