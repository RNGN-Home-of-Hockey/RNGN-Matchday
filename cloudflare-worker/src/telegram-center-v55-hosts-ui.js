// Live Center v55 on the screen: «Комментирует …» on the cards of the games. The other layers leave an empty <div data-v55="nhl:…">, this one
// fills it; a game without a commentator keeps it empty, and an empty one takes no place. The function is served as text (toString).
export function commentatorsApp() {
  const H = window.HOHV15;
  if (!H || window.HOHV55) return;
  const S = (window.HOHV55 = {});
  const root = document.documentElement;
  const st = { games: {}, at: 0, busy: false };
  S.state = st;
  const esc = (v) => String(v == null ? "" : v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const MIC = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3"/></svg>';
  const style = document.createElement("style");
  style.id = "v55css";
  style.textContent = `
.v55{display:flex;align-items:center;gap:7px;min-width:0;font-size:14px;font-weight:700;line-height:1.3;text-align:left;color:var(--v42-ink,#f7f7fb)}.v55:empty{display:none!important}
.v55 svg{flex:none;width:17px;height:17px;fill:none;stroke:var(--v42-muted,#9094a8);stroke-width:2;stroke-linecap:round}
.v55>span{min-width:0;overflow-wrap:anywhere}
.v55 button{display:inline;margin:-12px 0;padding:12px 0;border:0;background:none;color:inherit;font:inherit;text-align:left;text-decoration:underline;text-decoration-color:var(--v42-muted,#9094a8);text-underline-offset:3px;cursor:pointer}
/* these two cards are dark in both themes */
:is(.v44G,.v27Hero) .v55{color:#f7f7fb}:is(.v44G,.v27Hero) .v55 svg{stroke:#9094a8}.v44G .v55{margin:2px 0 8px}
.v26Head .v55{justify-content:center}
html #view .v19Broadcast>.v55{grid-column:1/-1;font-size:13px}`;
  document.head.appendChild(style);

  const html = (list, links, word) => !list || !list.length ? "" : `${MIC}<span>${word ? (list.length > 1 ? "Комментаторы: " : "Комментатор: ") : ""}${list.map((c) => (links && c.host && window.HOHV52 ? `<button type="button" data-v55-host="${esc(c.host)}" aria-label="Комментатор ${esc(c.name)}, открыть профиль">${esc(c.name)}</button>` : esc(c.name))).join(", ")}</span>`;
  function paint() {
    // the cards of «Матчи» are drawn by an old layer: the line is put there from here. The whole card opens the game, so no link inside
    for (const card of document.querySelectorAll("#view .v19Broadcast[data-v19-game]")) {
      if (card.querySelector(":scope>.v55")) continue;
      const el = document.createElement("div");
      el.className = "v55"; el.dataset.v55 = `nhl:${card.dataset.v19Game}`; el.dataset.plain = "1";
      card.appendChild(el);
    }
    for (const el of document.querySelectorAll("[data-v55]")) {
      const list = st.games[el.dataset.v55], want = html(list, !el.dataset.plain, el.dataset.word);
      if ((el.v55Html || "") === want) continue;
      el.innerHTML = want;
      el.v55Html = want;
      if (want) el.setAttribute("aria-label", `${list.length > 1 ? "Комментируют" : "Комментирует"}: ${list.map((c) => c.name).join(", ")}`); else el.removeAttribute("aria-label");
    }
    if (root.classList.contains("v55Over") && !document.getElementById("v52Page")) root.classList.remove("v55Over");
  }
  S.paint = paint;
  async function load() {
    if (st.busy) return;
    st.busy = true;
    try {
      const d = await H.api("/api/telegram-center-v55/commentators");
      if (d && d.ok && d.games) { st.games = d.games; paint(); }
    } catch { /* the names stay as they were */ } finally { st.at = Date.now(); st.busy = false; }
  }
  S.load = load;

  // on window: several older layers stop the event on document before it could reach a listener there
  window.addEventListener("click", (e) => {
    const t = e.target && e.target.closest ? e.target.closest("[data-v55-host],[data-v52-bracket]") : null;
    if (!t) return;
    // a bracket opened from the profile lies over it again (v52)
    if (!t.dataset.v55Host) { root.classList.remove("v55Over"); return; }
    e.preventDefault();
    e.stopImmediatePropagation();
    // the profile opens over the page of МЧМ, «Назад» comes back to it
    if (t.closest("#v44Page")) root.classList.add("v55Over");
    window.HOHV52.open(t.dataset.v55Host);
  }, true);
  let waits = false;
  new MutationObserver(() => { if (waits) return; waits = true; queueMicrotask(() => { waits = false; paint(); }); }).observe(document.body, { childList: true, subtree: true });
  setInterval(() => { if (!document.hidden && Date.now() - st.at > 5 * 60000) load(); }, 30000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden && Date.now() - st.at > 60000) load(); });
  load();
}
