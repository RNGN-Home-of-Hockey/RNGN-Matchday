// Live Center v48 on the screen: the three motions the owner chose on 2026-12-22 (the prototype «как оживить голосование»):
//   1. «кнопки-шкалы»: after one's own vote the buttons stay where they are and fill with colour to their share (mine orange, the
//      other blue, half see-through, about a second), the percentages count up from 0, the circles of who voted come in one by one;
//   2. the thick orange ring of the commentators lives in the circles themselves (telegram-center-v47-voters-ui.js);
//   3. «полоска сверху»: a tab switch keeps the old screen in place, a thin orange line runs along the top, and the new tab is shown
//      only whole, coming in from the side of the tapped tab (about 30px and a fade, 0.3 s).
// With prefers-reduced-motion nothing moves: everything is in place at once.
// Other layers ask window.HOHV48:
//   HOHV48.begin(key)            the vote of key was just given: its bars fill from now on (once, for RUN ms)
//   HOHV48.since(key)            ms since begin(key) while the fill runs, else -1
//   HOHV48.fill(key, pct, mine)  the colour of a bar: '<span class="v48Fill">' (pct null: no colour, too few votes)
//   HOHV48.num(key, pct)         the percentage, counting up from 0 while the fill runs
//   HOHV48.rise(key)             the style attribute of a box of circles that come in one by one (none: they are simply there)
//   HOHV48.tabStart()            a tab switch begins: a picture of the old screen stays on top, the line runs
//   HOHV48.tabEnd(dir)           the new tab is ready: the picture goes, the new tab comes in from the side (dir 1: from the right)
//   HOHV48.slide(dir)            the new tab is there at once (Трибуна ↔ Профиль): it only comes in from the side
// The function is served as text (fn.toString()), so it must not use anything from outside itself.
export function motionApp() {
  if (window.HOHV48) return;
  const M = (window.HOHV48 = {});
  const reduced = () => { try { return Boolean(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches); } catch { return false; } };
  M.reduced = reduced;
  const RUN = 1600; // the fill (1 s), the circles after it, the numbers: all of it inside this
  const FILL_MS = 1000;

  function css() {
    if (document.getElementById("v48css")) return;
    const style = document.createElement("style");
    style.id = "v48css";
    style.textContent = `
.v48Fill,.v29Btn>.v48Fill,.v37Pick>.v48Fill{position:absolute;z-index:0;left:0;top:0;bottom:0;margin:0;padding:0;pointer-events:none;background:rgba(63,123,255,.26);transform-origin:left center}
.v48Fill.me{background:rgba(255,106,26,.30)}
html.v15Light .v48Fill{background:rgba(63,123,255,.17)}
html.v15Light .v48Fill.me{background:rgba(255,106,26,.22)}
.v48Fill.go{animation:v48Grow ${FILL_MS}ms cubic-bezier(.22,1,.36,1) backwards}
@keyframes v48Grow{from{transform:scaleX(0)}to{transform:scaleX(1)}}
.v48N{font-variant-numeric:tabular-nums}
.v48Rise[style] .v47Av,.v48Rise[style] .v47More{animation:v48Pop .45s cubic-bezier(.2,1.5,.4,1) backwards;animation-delay:calc(var(--v48d,0ms) + 550ms)}
.v48Rise[style] .v47Av:nth-child(2){animation-delay:calc(var(--v48d,0ms) + 640ms)}
.v48Rise[style] .v47Av:nth-child(3){animation-delay:calc(var(--v48d,0ms) + 730ms)}
.v48Rise[style] .v47More{animation-delay:calc(var(--v48d,0ms) + 820ms)}
@keyframes v48Pop{from{opacity:0;transform:translateY(8px) scale(.5)}to{opacity:1;transform:none}}
#v48Bar{position:fixed;left:0;top:0;z-index:100001;height:3px;width:0;border-radius:0 2px 2px 0;background:#ff6a1a;box-shadow:0 0 8px rgba(255,106,26,.55);opacity:0;pointer-events:none}
#v48Ghost{position:absolute;z-index:40;overflow:hidden;pointer-events:none}
html.v48Going #view,html.v48Going #v42Top{visibility:hidden!important}
html.v48InR #view,html.v48InR #v42Top{animation:v48InR .3s cubic-bezier(.22,1,.36,1)}
html.v48InL #view,html.v48InL #v42Top{animation:v48InL .3s cubic-bezier(.22,1,.36,1)}
@keyframes v48InR{from{opacity:0;transform:translateX(30px)}to{opacity:1;transform:none}}
@keyframes v48InL{from{opacity:0;transform:translateX(-30px)}to{opacity:1;transform:none}}
@media (prefers-reduced-motion:reduce){.v48Fill.go,.v48Rise[style] .v47Av,.v48Rise[style] .v47More,html.v48InR #view,html.v48InL #view,html.v48InR #v42Top,html.v48InL #v42Top{animation:none!important}#v48Bar{display:none!important}}
`;
    document.head.appendChild(style);
  }

  // ---- 1. the buttons as bars ------------------------------------------------------------------------------------------------
  const starts = new Map();
  M.begin = (key) => { if (!reduced()) starts.set(String(key), Date.now()); };
  M.since = (key) => {
    const t = starts.get(String(key));
    if (t == null) return -1;
    const d = Date.now() - t;
    if (d >= RUN) { starts.delete(String(key)); return -1; }
    return d;
  };
  const clamp = (p) => Math.max(0, Math.min(100, Math.round(Number(p) || 0)));
  // a repaint in the middle does not start it again: the negative delay goes on from where it was
  M.fill = (key, pct, mine) => {
    css();
    if (pct == null) return "";
    const d = M.since(key);
    return `<span class="v48Fill${mine ? " me" : ""}${d >= 0 ? " go" : ""}" style="width:${clamp(pct)}%${d >= 0 ? `;animation-delay:-${d}ms` : ""}" aria-hidden="true"></span>`;
  };
  M.num = (key, pct) => {
    const p = clamp(pct);
    return M.since(key) >= 0 ? `<span class="v48N" data-v48-n="${p}" data-v48-t0="${starts.get(String(key))}">${p}%</span>` : `${p}%`;
  };
  M.rise = (key) => {
    const d = M.since(key);
    return d >= 0 ? ` style="--v48d:-${d}ms"` : "";
  };
  // the numbers count up: any new [data-v48-n] in the page, wherever a layer put it
  const counting = new Set();
  const next = (fn) => (typeof requestAnimationFrame === "function" ? requestAnimationFrame(fn) : setTimeout(fn, 16));
  function tickNums() {
    const now = Date.now();
    for (const el of [...counting]) {
      if (!el.isConnected) { counting.delete(el); continue; }
      const to = Number(el.dataset.v48N) || 0, t0 = Number(el.dataset.v48T0) || now;
      const k = Math.max(0, Math.min(1, (now - t0) / (FILL_MS - 100)));
      el.textContent = `${Math.round(to * (1 - (1 - k) ** 3))}%`;
      if (k >= 1) counting.delete(el);
    }
    if (counting.size) next(tickNums);
  }
  function catchNums(node) {
    if (!node || !node.querySelectorAll) return;
    const found = node.matches && node.matches("[data-v48-n]") ? [node] : [...node.querySelectorAll("[data-v48-n]")];
    if (!found.length) return;
    const was = counting.size;
    for (const el of found) if (!reduced()) counting.add(el);
    if (!was && counting.size) tickNums();
  }
  if (typeof MutationObserver === "function" && document.documentElement) {
    new MutationObserver((list) => { for (const m of list) for (const n of m.addedNodes) if (n.nodeType === 1) catchNums(n); })
      .observe(document.documentElement, { childList: true, subtree: true });
  }

  // ---- 3. the tab switch -----------------------------------------------------------------------------------------------------
  // The picture of the old screen is a copy of #v42Top and #view. The copy must not be found by the layers (they look elements up
  // by id), so every id in it gets a prefix, and the rules of the page that name those ids get a copy with the prefix too.
  const root = document.documentElement;
  const PFX = "v48g-";
  let cssKey = "";
  function ghostCss(ids) {
    let rules = 0;
    for (const sh of document.styleSheets) { try { rules += sh.cssRules.length; } catch {} }
    const key = `${document.styleSheets.length}:${rules}:${[...ids].sort().join(",")}`;
    const el = document.getElementById("v48GhostCss");
    if (el && cssKey === key) return;
    const re = /#([A-Za-z_][\w-]*)/g;
    const walk = (list) => {
      let out = "";
      for (const r of list) {
        if (r.selectorText != null && r.style) {
          if (!r.selectorText.includes("#")) continue;
          let hit = false;
          const sel = r.selectorText.replace(re, (m, id) => (ids.has(id) ? ((hit = true), `#${PFX}${id}`) : m));
          if (hit) out += `${sel}{${r.style.cssText}}\n`;
        } else if (r.cssRules && r.media) {
          const inner = walk(r.cssRules);
          if (inner) out += `@media ${r.media.mediaText}{${inner}}\n`;
        } else if (r.cssRules && r.conditionText != null) {
          const inner = walk(r.cssRules);
          if (inner) out += `@supports ${r.conditionText}{${inner}}\n`;
        }
      }
      return out;
    };
    let text = "";
    for (const sh of document.styleSheets) {
      if (sh.ownerNode && (sh.ownerNode.id === "v48GhostCss" || sh.ownerNode.id === "v48css")) continue; // not the rule that hides the page
      try { text += walk(sh.cssRules); } catch {}
    }
    const style = el || document.createElement("style");
    style.id = "v48GhostCss";
    style.textContent = text;
    if (!el) document.head.appendChild(style);
    // counted again with the new sheet in, so the next switch with the same page finds the key the same
    rules = 0;
    for (const sh of document.styleSheets) { try { rules += sh.cssRules.length; } catch {} }
    cssKey = `${document.styleSheets.length}:${rules}:${[...ids].sort().join(",")}`;
  }
  let ghost = null, bar = null, barTimer = 0;
  function runBar() {
    if (reduced() || !document.body) return;
    if (!bar) { bar = document.createElement("div"); bar.id = "v48Bar"; document.body.appendChild(bar); }
    clearTimeout(barTimer);
    bar.style.transition = "none";
    bar.style.width = "0";
    bar.style.opacity = "1";
    void bar.offsetWidth;
    bar.style.transition = "width 2.2s cubic-bezier(.1,.6,.3,1),opacity .3s";
    bar.style.width = "82%";
  }
  function endBar() {
    if (!bar) return;
    bar.style.transition = "width .2s ease-out,opacity .3s ease .2s";
    bar.style.width = "100%";
    bar.style.opacity = "0";
    barTimer = setTimeout(() => { if (bar) { bar.style.transition = "none"; bar.style.width = "0"; } }, 600);
  }
  function dropGhost() {
    if (ghost) ghost.remove();
    ghost = null;
    root.classList.remove("v48Going");
  }
  // called before the page goes to the top: the copy stands exactly where the old screen stood
  M.tabStart = () => {
    css();
    dropGhost();
    const view = document.getElementById("view");
    if (!view || !document.body) return false;
    const top = document.getElementById("v42Top");
    const parts = [top, view].filter((n) => n && getComputedStyle(n).display !== "none");
    if (!parts.length) return false;
    const r = parts[0].getBoundingClientRect();
    const sx = window.scrollX || 0, sy = window.scrollY || 0;
    const box = document.createElement("div");
    box.id = "v48Ghost";
    box.setAttribute("aria-hidden", "true");
    const ids = new Set();
    const wrap = document.createElement("div");
    for (const src of parts) {
      const c = src.cloneNode(true);
      [c, ...c.querySelectorAll("[id]")].forEach((n) => { if (n.id) { ids.add(n.id); n.id = PFX + n.id; } });
      // the layers paint their slots and buttons by these marks: the copy stays as it was
      c.querySelectorAll("[data-v29-game],[data-v47-hold]").forEach((n) => { n.removeAttribute("data-v29-game"); n.removeAttribute("data-v47-hold"); });
      c.querySelectorAll("textarea,input,button,a").forEach((n) => { n.removeAttribute("name"); n.tabIndex = -1; });
      wrap.appendChild(c);
    }
    ghostCss(ids);
    const pageTop = r.top + sy; // where the old screen begins on the page
    // once the page is at the top the box begins where the old screen begins; what was scrolled away stays above, cut off
    box.style.cssText = `left:${r.left + sx}px;top:${pageTop}px;width:${r.width}px;height:${Math.max(0, window.innerHeight - pageTop)}px`;
    wrap.style.cssText = `display:flow-root;transform:translateY(${-sy}px)`;
    box.appendChild(wrap);
    document.body.appendChild(box);
    // the body of the app may be the box the copy is placed against (position:relative, a margin): measured, then put right
    const b = box.getBoundingClientRect();
    if (Math.abs(b.top - r.top) > 0.5 || Math.abs(b.left - r.left) > 0.5) {
      box.style.top = `${pageTop + (r.top - b.top)}px`;
      box.style.left = `${r.left + sx + (r.left - b.left)}px`;
    }
    ghost = box;
    clearTimeout(inTimer);
    root.classList.remove("v48InR", "v48InL");
    root.classList.add("v48Going");
    runBar();
    return true;
  };
  let inTimer = 0;
  M.slide = (dir) => {
    css();
    root.classList.remove("v48InR", "v48InL");
    if (reduced()) return;
    void root.offsetWidth;
    root.classList.add(dir < 0 ? "v48InL" : "v48InR");
    clearTimeout(inTimer);
    inTimer = setTimeout(() => root.classList.remove("v48InR", "v48InL"), 380);
  };
  M.tabEnd = (dir) => {
    const had = Boolean(ghost);
    dropGhost();
    endBar();
    if (had) M.slide(dir);
  };
  M.going = () => Boolean(ghost);
  css();
}
