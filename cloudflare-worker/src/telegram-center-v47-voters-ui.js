// Live Center v47 on the screen: the circles of who voted (see telegram-center-v47-voters.js for the rules and the data) and the
// round chart of the split. Other layers ask window.HOHV47 for the markup:
//   HOHV47.who(side)        side = {n, rest, circles:[{photo_url, initials, host, me}]} → '<span class="v47Who">…</span>' or ""
//   HOHV47.pie(a, b)        two shares → a small donut chart (a: orange, b: blue)
//   HOHV47.held(el)         true right after a long press on el: that press only showed the circles, it must not vote
// A button that holds circles gets data-v47-hold: held down, the circles under the finger run apart; let go, they come back.
// The function is served as text (fn.toString()), so it must not use anything from outside itself.
export function votersApp() {
  if (window.HOHV47) return;
  const V = (window.HOHV47 = {});
  const esc = (v) => String(v == null ? "" : v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const reduced = () => { try { return Boolean(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches); } catch { return false; } };
  const HOLD_MS = 220;

  function css() {
    if (document.getElementById("v47css")) return;
    const style = document.createElement("style");
    style.id = "v47css";
    style.textContent = `
.v47Who{display:inline-flex;align-items:center;justify-content:center;height:26px;padding:0 3px;pointer-events:none;vertical-align:middle}
.v47Av{position:relative;display:grid;place-items:center;flex:none;width:24px;height:24px;margin-left:-7px;border-radius:50%;overflow:hidden;box-shadow:0 0 0 2px var(--v47-ring,#14161f);background:#3a2a22;color:#ffb48a;font-size:9.5px;font-weight:900;line-height:1;letter-spacing:-.2px;transition:transform .5s cubic-bezier(.34,1.56,.64,1);will-change:transform}
.v47Av:first-child{margin-left:0}
.v47Av img{width:100%;height:100%;object-fit:cover;display:block}
/* a commentator of HOH (app_hosts): a thick orange ring, the circle itself the size of the fans' (the owner, 2026-12-22, v48) */
.v47Av.host{box-shadow:0 0 0 1.5px var(--v47-ring,#14161f),0 0 0 4.5px #ff6a1a}
.v47Av.host+.v47Av{margin-left:-2px}
.v47Av+.v47Av.host{margin-left:-1px}
.v47Av.me:not(.pic){background:#ff6a1a;color:#fff}
html.v15Light .v47Av{background:#ffe7d8;color:#c2490a;box-shadow:0 0 0 2px var(--v47-ring,#fff)}
html.v15Light .v47Av.host{box-shadow:0 0 0 1.5px var(--v47-ring,#fff),0 0 0 4.5px #ff6a1a}
html.v15Light .v47Av.me:not(.pic){background:#ff6a1a;color:#fff}
.v47More{margin-left:4px;padding:2px 6px;border-radius:99px;background:rgba(127,127,140,.18);color:inherit;opacity:.85;font-size:11px;font-weight:900;font-variant-numeric:tabular-nums;transition:transform .5s cubic-bezier(.34,1.56,.64,1)}
[data-v47-hold]{-webkit-touch-callout:none;-webkit-user-select:none;user-select:none}
.v47Hold .v47Av,.v47Hold .v47More{transition:transform .16s ease-out}
.v47Pie{display:block;flex:none;width:44px;height:44px}
@media (prefers-reduced-motion:reduce){.v47Av,.v47More{transition:none}}
`;
    document.head.appendChild(style);
  }

  V.who = (side) => {
    css();
    if (!side || !Array.isArray(side.circles) || (!side.circles.length && !side.rest)) return "";
    const av = side.circles.map((c) => {
      const cls = `v47Av${c.host ? " host" : ""}${c.me ? " me" : ""}${c.photo_url ? " pic" : ""}`;
      // a photo that does not load gives way to a plain circle
      return c.photo_url
        ? `<span class="${cls}"><img src="${esc(c.photo_url)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.parentNode.classList.remove('pic');this.parentNode.textContent='•'"></span>`
        : `<span class="${cls}">${esc(c.initials || "•")}</span>`;
    }).join("");
    const more = side.rest > 0 ? `<span class="v47More">+${esc(side.rest)}</span>` : "";
    return `<span class="v47Who" aria-hidden="true">${av}${more}</span>`;
  };

  V.pie = (a, b) => {
    css();
    const A = Math.max(0, Number(a) || 0), B = Math.max(0, Number(b) || 0);
    const da = (100 * A) / (A + B || 1);
    const r = 15.9155; // a circle 100 units around
    return `<svg class="v47Pie" viewBox="0 0 42 42" aria-hidden="true"><circle cx="21" cy="21" r="${r}" fill="none" stroke="#3f7bff" stroke-width="7"/>`
      + (da > 0 ? `<circle cx="21" cy="21" r="${r}" fill="none" stroke="#ff6a1a" stroke-width="7" stroke-dasharray="${da.toFixed(2)} ${(100 - da).toFixed(2)}" stroke-dashoffset="25"/>` : "")
      + "</svg>";
  };

  // ---- press and hold -------------------------------------------------------------------------------------------------------
  let press = null;
  const heldAt = new WeakMap();
  V.held = (el) => { const t = el && heldAt.get(el); return Boolean(t && Date.now() - t < 600); };
  function spread(btn, x, y) {
    const items = [...btn.querySelectorAll(".v47Av,.v47More")];
    const n = items.length;
    items.forEach((el, i) => {
      const prev = el.style.transform;
      el.style.transition = "none";
      el.style.transform = "";
      const r = el.getBoundingClientRect();
      el.style.transform = prev;
      void el.offsetWidth;
      el.style.transition = "";
      const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      let dx = cx - x;
      if (Math.abs(dx) < 3) dx = (i - (n - 1) / 2) || 1;
      const side = Math.sign(dx);
      // each circle runs to its own side, away from the finger, and jumps up a little: the nearer, the higher
      const near = Math.max(0, 1 - Math.abs(dx) / 70);
      const tx = dx * 0.9 + side * 22, ty = -6 - 16 * near - Math.max(0, (cy - y) * 0.2);
      el.style.transform = `translate(${tx.toFixed(1)}px,${ty.toFixed(1)}px) rotate(${(tx / 3).toFixed(1)}deg) scale(1.08)`;
    });
  }
  function settle(btn) {
    btn.classList.remove("v47Hold");
    btn.querySelectorAll(".v47Av,.v47More").forEach((el) => { el.style.transform = ""; });
  }
  document.addEventListener("pointerdown", (e) => {
    const btn = e.target && e.target.closest ? e.target.closest("[data-v47-hold]") : null;
    if (!btn || !btn.querySelector(".v47Av,.v47More") || reduced()) return;
    press = { btn, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, held: false, id: e.pointerId };
    press.timer = setTimeout(() => {
      if (!press || press.btn !== btn) return;
      press.held = true;
      btn.classList.add("v47Hold");
      try { const hf = window.Telegram && window.Telegram.WebApp && window.Telegram.WebApp.HapticFeedback; if (hf) hf.impactOccurred("light"); } catch {}
      spread(btn, press.x, press.y);
    }, HOLD_MS);
  }, true);
  document.addEventListener("pointermove", (e) => {
    if (!press || e.pointerId !== press.id) return;
    press.x = e.clientX; press.y = e.clientY;
    if (press.held) spread(press.btn, press.x, press.y);
    else if (Math.hypot(e.clientX - press.x0, e.clientY - press.y0) > 12) { clearTimeout(press.timer); press = null; } // a scroll
  }, true);
  const end = () => {
    if (!press) return;
    clearTimeout(press.timer);
    const p = press;
    press = null;
    if (p.held) { heldAt.set(p.btn, Date.now()); settle(p.btn); }
  };
  document.addEventListener("pointerup", end, true);
  document.addEventListener("pointercancel", end, true);
  document.addEventListener("contextmenu", (e) => { if (e.target && e.target.closest && e.target.closest("[data-v47-hold]")) e.preventDefault(); }, true);
  // a long press shows, it never votes (the layers that vote also ask HOHV47.held, whichever click listener runs first)
  window.addEventListener("click", (e) => {
    const btn = e.target && e.target.closest ? e.target.closest("[data-v47-hold]") : null;
    if (btn && V.held(btn)) { e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation(); }
  }, true);
  css();
}
