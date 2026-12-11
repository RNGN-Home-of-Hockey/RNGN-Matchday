// Live Center v41: small fixes of the first screen (stage 1 of the 2026-12-10 interface review).
//  - the photos of the players and the previews of the clips came late (letters in circles and black cards first): the first
//    pictures of every block of the home screen load at once, and the connection to the picture servers opens before the data;
//  - the round arrow at the bottom covered the text and the odds: it is gone;
//  - the button «КХЛ · скоро» promised what does not exist: the league switch is hidden until there is a second league.
// The older layers are not changed: their elements stay in the page and are hidden or adjusted from here.
// The function is served as text (fn.toString()), so it must not use anything from outside itself.
export function firstScreenApp() {
  const H = window.HOHV15;
  if (!H || window.HOHV41) return;
  const S = (window.HOHV41 = {});
  const EAGER = 8; // pictures per block that load at once; the rest of a long shelf still waits for the scroll
  const HOSTS = "hoh-img-hosts-v41";
  const store = {
    get(k) { try { return window.localStorage.getItem(k); } catch { return null; } },
    set(k, v) { try { window.localStorage.setItem(k, v); } catch {} },
  };

  if (!document.getElementById("v41css")) {
    const style = document.createElement("style");
    style.id = "v41css";
    style.textContent = "#v27More{display:none!important}.v19League{display:none!important}";
    document.head.appendChild(style);
  }

  // ---- the connection to the picture servers opens before the first data arrives ---------------------------------------------
  const known = new Set();
  const connect = (origin) => {
    if (!/^https:\/\/[a-z0-9.-]+$/i.test(origin) || origin === window.location.origin || known.has(origin) || known.size >= 4) return;
    known.add(origin);
    const link = document.createElement("link");
    link.rel = "preconnect";
    link.href = origin;
    link.dataset.v41 = "1";
    document.head.appendChild(link);
  };
  let remembered = [];
  try { const saved = JSON.parse(store.get(HOSTS) || "[]"); if (Array.isArray(saved)) remembered = saved.filter((x) => typeof x === "string").slice(0, 4); } catch {}
  ["https://assets.nhle.com"].concat(remembered).forEach(connect);

  // ---- the first pictures of every block of the home screen do not wait --------------------------------------------------------
  function speed() {
    const home = document.querySelector("#view > .v27Home");
    if (!home) return 0;
    let changed = 0;
    const seen = [];
    home.querySelectorAll(":scope > .v27Sec").forEach((sec) => {
      const imgs = sec.querySelectorAll("img");
      for (let i = 0; i < imgs.length && i < EAGER; i += 1) {
        const img = imgs[i];
        if (img.getAttribute("loading") === "lazy") { img.setAttribute("loading", "eager"); changed += 1; }
        try { const origin = new URL(img.currentSrc || img.src, window.location.href).origin; if (!seen.includes(origin)) seen.push(origin); } catch {}
      }
    });
    const outside = seen.filter((o) => /^https:/.test(o) && o !== window.location.origin).slice(0, 4);
    if (outside.length && JSON.stringify(outside) !== JSON.stringify(remembered)) { remembered = outside; store.set(HOSTS, JSON.stringify(outside)); }
    return changed;
  }
  S.speed = speed;

  let pending = null;
  if (typeof MutationObserver === "function" && document.body) {
    new MutationObserver(() => {
      if (pending) return;
      pending = setTimeout(() => { pending = null; speed(); }, 60);
    }).observe(document.body, { childList: true, subtree: true });
  }
  speed();
}
