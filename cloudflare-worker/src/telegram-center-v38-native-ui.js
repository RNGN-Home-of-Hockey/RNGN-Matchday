// Live Center v38: the app behaves like a part of Telegram (stage 1 of the 2026-12-10 interface review).
//  - the dark theme is the main one (owner 14.12.2026: also in a light Telegram) until the viewer picks one in the settings;
//  - the system "Back" button of Telegram works on every inner page;
//  - taps answer with a light vibration, a prediction with a stronger one;
//  - a link can open the app on a match, a player, a team, the predictions or a tab (startapp / ?go=).
// The function is served as text (fn.toString()), so it must not use anything from outside itself.
export function nativeApp() {
  const H = window.HOHV15;
  if (!H || window.HOHV38) return;
  const S = (window.HOHV38 = {});
  const tg = window.Telegram && window.Telegram.WebApp ? window.Telegram.WebApp : null;
  const inTelegram = Boolean(tg && tg.initData);
  const store = {
    get(k) { try { return window.localStorage.getItem(k); } catch { return null; } },
    set(k, v) { try { window.localStorage.setItem(k, v); } catch {} },
  };
  const isTheme = (v) => v === "dark" || v === "light";

  // ---- theme ---------------------------------------------------------------------------------------------------------------
  // "hoh-center-theme" is what the core layer paints first on the next start; "…-choice" is the viewer's own pick.
  const THEME = "hoh-center-theme", CHOICE = "hoh-center-theme-choice", MIGRATED = "hoh-center-theme-v38";
  if (!store.get(MIGRATED)) {
    // before v38 everybody was moved to light once, so a stored "dark" can only be the viewer's own pick
    if (store.get(THEME) === "dark" && !isTheme(store.get(CHOICE))) store.set(CHOICE, "dark");
    store.set(MIGRATED, "1");
  }
  let touched = false; // a theme set before the first tap is a default of an older layer, not a pick
  let own = 0; // > 0 while this layer clicks something itself: that is not a tap of the viewer
  // owner 14.12.2026: the dark theme is the main one everywhere, also in a light Telegram; light only on the viewer's own pick
  const systemTheme = () => "dark";
  const currentTheme = () => { const own = store.get(CHOICE); return isTheme(own) ? own : systemTheme(); };
  const paintTheme = () => {
    const theme = currentTheme(), light = theme === "light";
    if (store.get(THEME) !== theme) store.set(THEME, theme);
    document.documentElement.classList.toggle("v15Light", light);
    try {
      if (tg && tg.setHeaderColor) tg.setHeaderColor(light ? "#f5f6fa" : "#07080d");
      if (tg && tg.setBackgroundColor) tg.setBackgroundColor(light ? "#f5f6fa" : "#07080d");
    } catch {}
    document.querySelectorAll("#v15Theme [data-theme]").forEach((b) => b.classList.toggle("on", b.dataset.theme === theme));
  };
  const coreSetTheme = H.setTheme;
  H.theme = currentTheme;
  H.setTheme = (value) => {
    if (touched && isTheme(value)) store.set(CHOICE, value);
    if (typeof coreSetTheme === "function") { try { coreSetTheme(value); } catch {} }
    paintTheme();
  };
  S.theme = currentTheme;
  S.followTelegramTheme = () => { try { window.localStorage.removeItem(CHOICE); } catch {} paintTheme(); };
  try { if (tg && tg.onEvent) tg.onEvent("themeChanged", paintTheme); } catch {}
  try {
    const mq = window.matchMedia && window.matchMedia("(prefers-color-scheme: light)");
    if (mq && mq.addEventListener) mq.addEventListener("change", paintTheme);
  } catch {}
  paintTheme();

  // ---- the "Back" button of Telegram -----------------------------------------------------------------------------------------
  const backButton = tg && tg.BackButton && typeof tg.BackButton.show === "function" ? tg.BackButton : null;
  const pageBack = () => document.querySelector("html.v55Over:not(:has(#v54Page)) #v52Page [data-v52-close]") || (document.querySelector("#v54Page") ? document.querySelector("#v54Page [data-v54-close]") : document.querySelector("#v51Page") ? document.querySelector("#v51Page [data-v51-back]") : document.querySelector("#v46Page") ? document.querySelector("#v46Page [data-v46-close]") : document.querySelector("#v44Page") ? document.querySelector("#v44Page [data-v44-close]") : document.querySelector("#v52Page") ? document.querySelector("#v52Page [data-v52-close]") : document.querySelector("#v15Back") || document.querySelector("#view button#back"));
  let backShown = null;
  const syncBack = () => {
    if (!backButton) return;
    const want = Boolean(pageBack());
    if (want === backShown) return;
    backShown = want;
    try { if (want) backButton.show(); else backButton.hide(); } catch {}
  };
  S.back = () => {
    const el = pageBack();
    if (el) { own += 1; try { el.click(); } finally { own -= 1; } return true; }
    if (H.state && H.state.profile && typeof H.goBack === "function") {
      // the old way back finishes with an error of its own after it has already returned to the tab
      try { H.goBack(); } catch {}
      return true;
    }
    return false;
  };
  if (backButton) {
    try { if (typeof backButton.onClick === "function") backButton.onClick(S.back); else if (tg.onEvent) tg.onEvent("backButtonClicked", S.back); } catch {}
    let timer = null;
    new MutationObserver(() => { clearTimeout(timer); timer = setTimeout(syncBack, 60); })
      .observe(document.documentElement, { subtree: true, childList: true });
    syncBack();
  }

  // ---- vibration -------------------------------------------------------------------------------------------------------------
  const haptic = inTelegram && tg.HapticFeedback ? tg.HapticFeedback : null;
  let lastBuzz = 0;
  const buzz = (kind) => {
    if (!haptic) return;
    const now = Date.now();
    if (now - lastBuzz < 40) return;
    lastBuzz = now;
    try {
      if (kind === "select") haptic.selectionChanged();
      else haptic.impactOccurred(kind);
    } catch {}
  };
  S.buzz = buzz;
  const hapticKind = (target) => {
    if (!target || !target.closest) return "";
    if (target.closest("[data-v29-pick],[data-v29-sc-save]")) return "medium";
    if (target.closest(".tab,[data-v19-date],[data-theme]")) return "select";
    if (target.closest("button,[role=button],[data-v19-game],[data-player],[data-team],.v15Market")) return "light";
    return "";
  };
  // on window: several older layers stop the event on document before it could reach a listener there
  window.addEventListener("click", (e) => {
    if (own) return;
    touched = true;
    const kind = hapticKind(e.target);
    if (kind) buzz(kind);
  }, true);
  window.addEventListener("keydown", () => { touched = true; }, true);

  // ---- links into the app ----------------------------------------------------------------------------------------------------
  // match_2026020511 · goals_2026020511 · player_8478864 · team_NJD · news_123 · predict · me · tab_teams
  const TABS = { home: "games", games: "games", matches: "broadcasts", broadcasts: "broadcasts", teams: "teams", players: "players", me: "follows", follows: "follows" };
  S.parse = (raw) => {
    const text = String(raw == null ? "" : raw).trim();
    if (!text || text.length > 64 || !/^[A-Za-z0-9_-]+$/.test(text)) return null;
    const cut = text.indexOf("_"), kind = (cut < 0 ? text : text.slice(0, cut)).toLowerCase(), rest = cut < 0 ? "" : text.slice(cut + 1);
    if ((kind === "match" || kind === "game" || kind === "goals" || kind === "goal") && /^\d{6,12}$/.test(rest)) return { kind: "match", id: Number(rest) };
    if (kind === "player" && /^\d{4,10}$/.test(rest)) return { kind: "player", id: Number(rest) };
    if (kind === "team" && /^[A-Za-z]{2,4}$/.test(rest)) return { kind: "team", id: rest.toUpperCase() };
    if (kind === "news" && /^\d{1,12}$/.test(rest)) return { kind: "news", id: Number(rest) };
    if ((kind === "bracket" || kind === "wjc") && !rest) return { kind: "bracket", view: kind === "wjc" ? "m" : "b" };
    if ((kind === "host" || kind === "hosts") && !rest) return { kind: "host", view: kind === "hosts" ? "all" : "me" };
    if (kind === "admin" && !rest) return { kind: "admin" };
    if (kind === "talk" && /^[0-9a-f]{16}$/.test(rest)) return { kind: "talk", id: rest };
    if (kind === "predict" || kind === "predictions") return { kind: "tab", id: "broadcasts" };
    if (kind === "tab" && TABS[rest.toLowerCase()]) return { kind: "tab", id: TABS[rest.toLowerCase()] };
    if (!rest && TABS[kind]) return { kind: "tab", id: TABS[kind] };
    return null;
  };
  const clickTab = (name) => {
    const tab = document.querySelector('.tab[data-tab="' + name + '"]');
    if (!tab) return false;
    const tabs = document.getElementById("tabs");
    if (tabs && tabs.style.display === "none") tabs.style.display = "grid";
    if (H.state) H.state.profile = false;
    own += 1;
    try { tab.click(); } finally { own -= 1; }
    return true;
  };
  S.open = (link) => {
    const to = link && link.kind ? link : S.parse(link);
    if (!to) return false;
    try {
      if (to.kind === "tab") return clickTab(to.id);
      if (to.kind === "bracket") return Boolean(window.HOHV44 && window.HOHV44.open(to.view));
      if (to.kind === "host") return Boolean(window.HOHV46 && window.HOHV46.open(to.view));
      if (to.kind === "admin") return Boolean(window.HOHV51 && window.HOHV51.open());
      if (to.kind === "talk") return Boolean(window.HOHV52 && window.HOHV52.open(to.id));
      const ctx = { returnTab: "games" };
      if (to.kind === "match") {
        const open = H.openGameV26 || H.openGameV19 || H.openGame;
        if (typeof open !== "function") return false;
        open(to.id, ctx);
        return true;
      }
      if (to.kind === "player" && typeof H.openPlayer === "function") { H.openPlayer(to.id); return true; }
      if (to.kind === "team" && typeof H.openTeam === "function") { H.openTeam(to.id); return true; }
      if (to.kind === "news" && window.HOHV27 && typeof window.HOHV27.openNews === "function") { window.HOHV27.openNews(to.id); return true; }
    } catch {}
    return false;
  };
  const startParam = () => {
    try { if (tg && tg.initDataUnsafe && tg.initDataUnsafe.start_param) return String(tg.initDataUnsafe.start_param); } catch {}
    try {
      const q = new URLSearchParams(window.location.search);
      const fromQuery = q.get("go") || q.get("startapp") || q.get("tgWebAppStartParam");
      if (fromQuery) return fromQuery;
      const h = new URLSearchParams(String(window.location.hash || "").replace(/^#/, ""));
      return h.get("go") || h.get("tgWebAppStartParam") || "";
    } catch {}
    return "";
  };
  const link = S.parse(startParam());
  S.startLink = link;
  if (link) {
    const started = Date.now();
    // an inner page shows its loader first and its back button once it is drawn
    const landed = () => (link.kind === "bracket" ? Boolean(document.querySelector("#v44Page")) : link.kind === "host" ? Boolean(document.querySelector("#v46Page")) : link.kind === "admin" ? Boolean(document.querySelector("#v51Page")) : link.kind === "talk" ? Boolean(document.querySelector("#v52Page")) : link.kind === "tab"
      ? Boolean(H.currentTab && H.currentTab() === link.id)
      : Boolean(pageBack() || document.querySelector("#view .v15Loading")));
    let tries = 0, steady = 0;
    const watch = () => {
      // a late redraw of the first screen can replace the opened page: open it again, until the viewer taps something
      if (touched || tries >= 3 || Date.now() - started > 15000) return;
      const settled = ["tab", "bracket", "host", "admin", "talk"].includes(link.kind) ? landed() : Boolean(pageBack());
      steady = settled ? steady + 1 : 0;
      if (steady >= 4) return;
      if (!landed()) { tries += 1; S.open(link); }
      setTimeout(watch, 700);
    };
    const go = () => {
      // the home screen is drawn late by several layers; opening earlier would be painted over
      const ready = Boolean(document.querySelector(".v27Home")) || Date.now() - started > 2000;
      if (!ready) { setTimeout(go, 120); return; }
      const ok = S.open(link);
      if (!ok && Date.now() - started < 6000) { setTimeout(go, 250); return; }
      setTimeout(watch, 700);
    };
    setTimeout(go, 0);
  }
}
