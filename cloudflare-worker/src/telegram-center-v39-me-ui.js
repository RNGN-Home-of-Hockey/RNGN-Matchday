// Live Center v39: the personal strip on the home screen (stage 1 of the 2026-12-10 interface review).
// The game of the app (levels, streaks, predictions) lived behind the gear; the strip puts it on the first screen:
//   the level with its progress · the streak of right predictions · how many matches of the next game day have no prediction yet.
// A tap on the level or the streak opens the profile, a tap on the predictions opens the matches. A guest of the web version sees
// what the strip is for and one sign-in button. Nothing is shown when the data did not come.
// The function is served as text (fn.toString()), so it must not use anything from outside itself.
export function meStripApp() {
  const H = window.HOHV15;
  if (!H || window.HOHV39) return;
  const S = (window.HOHV39 = {});
  const API = "/api/telegram-center-v29";
  const FRESH_MS = 60000;
  // me: null — not known yet · { guest: true } · the answer of /me;  open: matches still open for a prediction, todo: of them without mine
  const st = { me: null, open: null, todo: null, date: "", at: 0, busy: false, stale: false };
  S.state = st;
  const esc = (v) => String(v == null ? "" : v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const inTelegram = () => Boolean(window.Telegram && window.Telegram.WebApp && window.Telegram.WebApp.initData);
  const signedIn = () => inTelegram() || Boolean(window.HOHAuth && window.HOHAuth.signedIn());
  const webGuest = () => !signedIn() && Boolean(window.HOHAuth);
  const onHome = () => !(H.state && H.state.profile) && (H.currentTab ? H.currentTab() : "") === "games";
  const plural = (n, one, few, many) => { const x = Math.abs(n) % 100, y = x % 10; return x > 10 && x < 20 ? many : y === 1 ? one : y >= 2 && y <= 4 ? few : many; };
  const fmt = (n) => String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  const dayText = (iso) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || "")); return m ? `${Number(m[3])}.${m[2]}` : ""; };

  function css() {
    if (document.getElementById("v39css")) return;
    const style = document.createElement("style");
    style.id = "v39css";
    style.textContent = `
.v39Me{display:grid;grid-template-columns:minmax(0,1.35fr) minmax(0,.6fr) minmax(0,1.25fr);gap:8px;min-width:0}
.v39Me.two{grid-template-columns:minmax(0,1.6fr) minmax(0,1fr)}
.v39Cell{display:grid;align-content:center;gap:3px;min-width:0;min-height:58px;padding:9px 11px;border:1px solid #282b38;border-radius:16px;background:rgba(16,18,26,.8);color:#f7f7fb;font:inherit;text-align:left;cursor:pointer;-webkit-tap-highlight-color:transparent}
html.v15Light .v39Cell{border-color:#e3dcf3;background:rgba(255,255,255,.86);color:#1d1b2b}
.v39Cell b{font-size:15px;font-weight:900;line-height:1.15;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.v39Cell small{font-size:11px;font-weight:700;line-height:1.2;color:#9094a8;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
html.v15Light .v39Cell small{color:#6b6880}
.v39Bar{display:block;height:5px;border-radius:99px;background:rgba(122,61,240,.2);overflow:hidden}
.v39Bar span{display:block;height:100%;border-radius:99px;background:linear-gradient(90deg,#7a3df0,#ff5a00)}
.v39Todo.need{border-color:#ff5a00;background:linear-gradient(150deg,rgba(255,90,0,.2),rgba(122,61,240,.16))}
html.v15Light .v39Todo.need{background:linear-gradient(150deg,#fff1e8,#f4eefe)}
.v39Todo.need b{color:#ff7a33}
html.v15Light .v39Todo.need b{color:#d94a00}
.v39Todo.done b{color:#62e6ae}
html.v15Light .v39Todo.done b{color:#127a52}
.v39Me.guest{grid-template-columns:minmax(0,1fr) auto;align-items:center;padding:10px 12px;border:1px solid #282b38;border-radius:16px;background:rgba(16,18,26,.8);color:#f7f7fb}
html.v15Light .v39Me.guest{border-color:#e3dcf3;background:rgba(255,255,255,.86);color:#1d1b2b}
.v39GuestT{display:grid;gap:3px;min-width:0}
.v39GuestT b{font-size:14.5px;font-weight:900;line-height:1.2}
.v39GuestT small{font-size:11.5px;font-weight:700;line-height:1.3;color:#9094a8}
html.v15Light .v39GuestT small{color:#6b6880}
.v39Login{min-height:40px;padding:0 16px;border:0;border-radius:12px;background:#2aabee;color:#fff;font:inherit;font-size:14px;font-weight:900;cursor:pointer;white-space:nowrap}
`;
    document.head.appendChild(style);
  }

  function stripHtml() {
    const m = st.me;
    if (!m) return "";
    if (m.guest) {
      // inside Telegram everybody is signed in: no data there means a failure, and a failure shows nothing
      if (!webGuest()) return "";
      return '<section class="v39Me guest" id="v39Me"><div class="v39GuestT"><b>Угадывайте победителей матчей</b><small>Уровень, серия и место в рейтинге болельщиков — после входа</small></div><button type="button" class="v39Login" data-hoh-login>Войти</button></section>';
    }
    const lv = m.level || {};
    const progress = Math.max(0, Math.min(100, Math.round((Number(lv.progress) || 0) * 100)));
    const next = lv.next ? `до ур. ${esc(lv.next.n || "")}: ${fmt(lv.to_next)} XP` : "высший уровень";
    const level = `<button type="button" class="v39Cell v39Lvl" data-v39-go="follows" aria-label="Мой профиль и рейтинг"><b>${lv.n ? `Ур. ${esc(lv.n)} · ` : ""}${esc(lv.name || "Болельщик")}</b><i class="v39Bar"><span style="width:${progress}%"></span></i><small>${next}</small></button>`;
    const sk = m.streak || {};
    const current = Number(sk.current) || 0, best = Number(sk.best) || 0;
    const streak = `<button type="button" class="v39Cell v39Streak" data-v39-go="follows" aria-label="Серия угаданных прогнозов"><b>${current > 0 ? "🔥 " : ""}${current}</b><small>${current > 0 ? "подряд" : best > 0 ? `рекорд ${best}` : "серия"}</small></button>`;
    let todo = "";
    if (st.open != null && st.open > 0) {
      const day = dayText(st.date);
      todo = st.todo > 0
        ? `<button type="button" class="v39Cell v39Todo need" data-v39-go="broadcasts"><b>${st.todo} ${plural(st.todo, "прогноз", "прогноза", "прогнозов")}</b><small>${plural(st.todo, "не сделан", "не сделаны", "не сделано")}${day ? ` · ${day}` : ""}</small></button>`
        : `<button type="button" class="v39Cell v39Todo done" data-v39-go="broadcasts"><b>✓ Готово</b><small>прогнозы${day ? ` на ${day}` : ""} сделаны</small></button>`;
    }
    return `<section class="v39Me${todo ? "" : " two"}" id="v39Me">${level}${streak}${todo}</section>`;
  }

  async function load() {
    if (st.busy) return;
    st.busy = true;
    st.stale = false;
    try {
      // never finish inside the paint() that started the load: it would draw the strip a second time
      await null;
      if (!signedIn()) {
        st.me = { guest: true };
      } else {
        const [me, slate] = await Promise.allSettled([H.api(`${API}/me`), H.api(`${API}/slate`)]);
        st.me = me.status === "fulfilled" && me.value && me.value.ok !== false && me.value.level ? me.value : { guest: true };
        if (slate.status === "fulfilled" && slate.value && Array.isArray(slate.value.games)) {
          const open = slate.value.games.filter((g) => g && g.open);
          st.open = open.length;
          st.todo = open.filter((g) => !g.my).length;
          st.date = String(slate.value.date || "");
        } else {
          st.open = null;
          st.todo = null;
        }
      }
    } catch {
      st.me = { guest: true };
    } finally {
      st.at = Date.now();
      st.busy = false;
      paint();
    }
  }
  S.refresh = () => { st.stale = true; paint(); };

  function go(name) {
    const tab = document.querySelector(name === "follows" ? '.tab[data-tab="follows"],.tab[data-tab="mine"]' : `.tab[data-tab="${name}"]`);
    if (tab) tab.click();
  }

  function paint() {
    const old = document.getElementById("v39Me");
    const home = onHome() ? document.querySelector("#view > .v27Home") : null;
    if (!home) { if (old) old.remove(); return; }
    if (!st.busy && (!st.me || st.stale || Date.now() - st.at > FRESH_MS)) load();
    const html = stripHtml();
    if (!html) { if (old) old.remove(); return; }
    // a child of the home grid, right under the days: the same order as the days, later in the page
    const days = home.querySelector(':scope > .v27Sec[data-sec="days"]');
    const placed = old && old.parentNode === home && (days ? old.previousElementSibling === days : home.firstElementChild === old);
    // the home screen sets the order of its blocks a moment after it is built: follow the days
    const order = days && days.style.order ? days.style.order : "0";
    if (old && old.dataset.v39Html === html && placed) { if (old.style.order !== order) old.style.order = order; return; }
    const box = document.createElement("div");
    box.innerHTML = html;
    const next = box.firstElementChild;
    next.dataset.v39Html = html;
    next.style.order = order;
    next.addEventListener("click", (e) => {
      const cell = e.target && e.target.closest ? e.target.closest("[data-v39-go]") : null;
      if (cell) { e.preventDefault(); go(cell.dataset.v39Go); }
    });
    document.querySelectorAll("#v39Me").forEach((x) => x.remove());
    if (days) days.after(next); else home.prepend(next);
  }
  S.paint = paint;

  // a prediction just made changes the count: ask again on the next look at the home screen
  window.addEventListener("click", (e) => {
    const t = e.target && e.target.closest ? e.target : null;
    if (t && t.closest("[data-v29-pick],[data-v29-sc-save],[data-v29-skip]")) setTimeout(() => { st.stale = true; paint(); }, 1500);
    // a tab can change without the page being rebuilt: the strip must not stay on another tab
    else if (t && t.closest(".tab")) setTimeout(paint, 60);
  }, true);

  css();
  let pending = null;
  if (typeof MutationObserver === "function" && document.body) {
    new MutationObserver(() => {
      if (pending) return;
      pending = setTimeout(() => { pending = null; paint(); }, 150);
    }).observe(document.body, { childList: true, subtree: true });
  }
  paint();
}
