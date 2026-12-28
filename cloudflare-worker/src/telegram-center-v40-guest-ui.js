// Live Center v40: a guest of the web version and the nickname (stage 1 of the 2026-12-10 interface review).
//  - «Мои» without a sign-in was three identical blue buttons and empty blocks: now one card on top shows what a fan gets
//    (an example of the profile), has the only sign-in button of the screen and leads to the real leaderboard under it;
//  - on «Матчи» the big card «Войдите через Telegram» becomes one line with a small button;
//  - the nickname for comments is asked in a sheet of the app, not in the system box of the browser (window.prompt).
// The older layers keep drawing their blocks; the extra ones are hidden with CSS, so their redraws change nothing.
// The function is served as text (fn.toString()), so it must not use anything from outside itself.
export function guestApp() {
  const H = window.HOHV15;
  if (!H || window.HOHV40) return;
  const S = (window.HOHV40 = {});
  const PROFILE_API = "/api/telegram-center-v22/me";
  const inTelegram = () => Boolean(window.Telegram && window.Telegram.WebApp && window.Telegram.WebApp.initData);
  const signedIn = () => inTelegram() || Boolean(window.HOHAuth && window.HOHAuth.signedIn());
  const webGuest = () => !signedIn() && Boolean(window.HOHAuth);
  const onMine = () => !(H.state && H.state.profile) && ["follows", "mine"].includes(H.currentTab ? H.currentTab() : "");

  function css() {
    if (document.getElementById("v40css")) return;
    const style = document.createElement("style");
    style.id = "v40css";
    style.textContent = `
html.v40Guest #v29Me .v29Prof,html.v40Guest #v35Ask,html.v40Guest #view>#hohAccount{display:none!important}
.v40Join{display:grid;gap:12px;margin:0 0 12px;padding:16px;border-radius:20px;border:1px solid #30334a;background:linear-gradient(150deg,#14121d 0%,#1c1631 100%);color:#f7f7fb}
html.v15Light .v40Join{border-color:#d8c7fb;background:linear-gradient(150deg,#ffffff 0%,#f4eefe 100%);color:#1d1b2b}
.v40Join h3{margin:0;font-size:18px;font-weight:900;line-height:1.25}
.v40Join p{margin:0;font-size:13px;font-weight:600;line-height:1.45;opacity:.85}
.v40Demo{position:relative;display:grid;grid-template-columns:minmax(0,1.5fr) minmax(0,.7fr) minmax(0,1fr);gap:8px;padding-top:4px}
.v40Demo>span{display:grid;align-content:center;gap:3px;min-width:0;min-height:54px;padding:8px 10px;border:1px dashed rgba(181,138,255,.5);border-radius:14px}
.v40Demo b{font-size:14px;font-weight:900;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.v40Demo small{font-size:11px;font-weight:700;opacity:.7;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.v40Demo i{display:block;height:5px;border-radius:99px;background:rgba(122,61,240,.22);overflow:hidden}
.v40Demo i:after{content:"";display:block;width:62%;height:100%;border-radius:99px;background:linear-gradient(90deg,#7a3df0,#ff5a00)}
.v40Demo em{position:absolute;right:8px;top:-5px;padding:2px 8px;border-radius:99px;background:#7a3df0;color:#fff;font-size:10px;font-weight:900;font-style:normal;letter-spacing:.5px;text-transform:uppercase}
.v40Btn{display:flex;align-items:center;justify-content:center;gap:8px;width:100%;min-height:46px;border:0;border-radius:14px;background:#2aabee;color:#fff;font:inherit;font-size:15px;font-weight:800;cursor:pointer}
html.v40Guest #v29MatchesHead .hohNeedLogin{display:flex;align-items:center;gap:10px;margin:2px 0 0}
html.v40Guest #v29MatchesHead .hohNeedLogin p{display:none}
html.v40Guest #v29MatchesHead .hohNeedLogin:before{content:"Войдите, чтобы голосовать и копить очки";flex:1;min-width:0;font-size:12.5px;font-weight:700;line-height:1.3;opacity:.85}
html.v40Guest #v29MatchesHead .hohNeedLogin .hohLoginBtn{width:auto;flex:none;min-height:36px;padding:0 12px;gap:6px;border-radius:11px;font-size:13px;box-shadow:none}
html.v40Guest #v29MatchesHead .hohNeedLogin .hohLoginBtn .ic{width:20px;height:20px}
html.v40Guest #v29MatchesHead .hohNeedLogin .hohLoginBtn .ic svg{width:13px;height:13px}
html.v40Guest #v29MatchesHead .hohNeedLogin .hohLoginBtn span:last-child{font-size:0}
html.v40Guest #v29MatchesHead .hohNeedLogin .hohLoginBtn span:last-child:after{content:"Войти";font-size:13px}
.v40Back{position:fixed;inset:0;z-index:100001;display:flex;align-items:flex-end;justify-content:center;background:rgba(6,7,12,.62)}
.v40Sheet{box-sizing:border-box;width:100%;max-width:520px;display:grid;gap:12px;padding:20px 18px calc(20px + env(safe-area-inset-bottom,0px));border-radius:24px 24px 0 0;border:1px solid #2a2d3a;background:#12141c;color:#f4f5fa;font-family:inherit}
html.v15Light .v40Sheet{background:#fff;color:#0c0d14;border-color:#e2e4ec}
.v40Sheet h3{margin:0;font-size:19px;font-weight:900}
.v40Sheet p{margin:0;font-size:13px;line-height:1.45;opacity:.8}
.v40Sheet input{box-sizing:border-box;width:100%;min-height:48px;padding:0 14px;border:1px solid #3a3d50;border-radius:14px;background:rgba(255,255,255,.06);color:inherit;font:inherit;font-size:16px;font-weight:700;outline:none}
html.v15Light .v40Sheet input{border-color:#cfd2e0;background:#f6f6fb}
.v40Sheet input:focus{border-color:#7a3df0}
.v40Err{min-height:17px;font-size:12.5px;font-weight:700;color:#ff8a70}
html.v15Light .v40Err{color:#c2410c}
.v40Acts{display:grid;grid-template-columns:1fr 1.4fr;gap:8px}
.v40Acts button{min-height:46px;border-radius:14px;border:1px solid #3a3d50;background:transparent;color:inherit;font:inherit;font-size:15px;font-weight:800;cursor:pointer}
html.v15Light .v40Acts button{border-color:#cfd2e0}
.v40Acts button.go{border:0;background:#7a3df0;color:#fff}
.v40Acts button:disabled{opacity:.55;cursor:default}
`;
    document.head.appendChild(style);
  }

  // ---- one sign-in card on «Мои» -------------------------------------------------------------------------------------------------
  const JOIN = '<section class="v40Join" id="v40Join"><h3>Станьте игроком Home of Hockey</h3>'
    + '<div class="v40Demo" aria-hidden="true"><em>пример</em><span><b>Ур. 3 · Знаток</b><i></i><small>до ур. 4: 120 XP</small></span><span><b>🔥 4</b><small>подряд</small></span><span><b>#12</b><small>за неделю</small></span></div>'
    + '<p>Угадывайте победителей матчей, копите очки и серии, получайте достижения и задавайте вопросы комментаторам. Всё общее с приложением в Telegram. Ниже — настоящий рейтинг болельщиков: после входа в нём появитесь и вы.</p>'
    + '<button type="button" class="v40Btn" data-hoh-login>Войти через Telegram</button></section>';

  function paint() {
    const guest = webGuest();
    document.documentElement.classList.toggle("v40Guest", guest);
    const old = document.getElementById("v40Join");
    const view = guest && onMine() ? document.getElementById("view") : null;
    // the card needs the profile screen of the app under it, not a loader or another page
    const me = view ? view.querySelector(":scope > #v29Me") : null;
    const anchor = me || (view ? view.querySelector(":scope > #v15Theme") : null);
    if (!anchor) { if (old) old.remove(); return; }
    // the question of the week is the very first in «Трибуна» (the owner, 2026-12-22; v37 puts it back there): this card is right after it,
    // else the two layers move each other away again and again and the page never comes to rest
    const week = view.querySelector(":scope > #v37Week");
    if (old && old.parentNode === view && old.previousElementSibling === week) return;
    if (old) old.remove();
    if (week) week.insertAdjacentHTML("afterend", JOIN); else view.insertAdjacentHTML("afterbegin", JOIN);
  }
  S.paint = paint;

  // ---- the nickname for comments: a sheet of the app instead of the system box of the browser -------------------------------------------------
  const NICK = /^[A-Za-zА-Яа-яЁё0-9_]{3,24}$/u;
  const problem = (error) => {
    const text = String((error && error.message) || error || "");
    if (/username_taken/.test(text)) return "Этот ник уже занят — попробуйте другой";
    if (/invalid_username/.test(text) || /3–24/.test(text)) return "Ник: 3–24 символа, буквы, цифры или _";
    return "Не получилось сохранить — попробуйте ещё раз";
  };
  function askNick() {
    return new Promise((resolve) => {
      const old = document.getElementById("v40Nick");
      if (old) old.remove();
      const back = document.createElement("div");
      back.className = "v40Back";
      back.id = "v40Nick";
      back.innerHTML = '<form class="v40Sheet" role="dialog" aria-modal="true" aria-labelledby="v40NickT" novalidate><h3 id="v40NickT">Ник для комментариев</h3><p>Под ним вас увидят в комментариях и в рейтинге. 3–24 символа: буквы, цифры или _</p>'
        + '<input id="v40NickIn" type="text" maxlength="24" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="done" placeholder="Например, ovi_fan" aria-describedby="v40NickErr">'
        + '<div class="v40Err" id="v40NickErr" role="alert"></div><div class="v40Acts"><button type="button" data-v40-cancel>Отмена</button><button type="submit" class="go">Сохранить</button></div></form>';
      const input = back.querySelector("input"), err = back.querySelector(".v40Err"), save = back.querySelector("button.go");
      let busy = false;
      const close = (result) => { document.removeEventListener("keydown", onKey, true); back.remove(); resolve(result); };
      const onKey = (e) => { if (e.key === "Escape" && !busy) close(false); };
      back.addEventListener("click", (e) => {
        if (busy) return;
        if (e.target === back || (e.target.closest && e.target.closest("[data-v40-cancel]"))) close(false);
      });
      back.querySelector("form").addEventListener("submit", async (e) => {
        e.preventDefault();
        if (busy) return;
        const name = String(input.value || "").trim().replace(/^@/, "");
        if (!NICK.test(name)) { err.textContent = "Ник: 3–24 символа, буквы, цифры или _"; input.focus(); return; }
        busy = true;
        save.disabled = true;
        err.textContent = "";
        try {
          await H.api(PROFILE_API, { method: "PUT", body: JSON.stringify({ display_username: name }) });
          close(true);
        } catch (error) {
          busy = false;
          save.disabled = false;
          err.textContent = problem(error);
          input.focus();
        }
      });
      input.addEventListener("input", () => { err.textContent = ""; });
      document.addEventListener("keydown", onKey, true);
      document.body.appendChild(back);
      try { input.focus(); } catch {}
    });
  }
  S.askNick = askNick;
  const coreIdentity = window.HOHEnsureCommentIdentity;
  window.HOHEnsureCommentIdentity = async function () {
    // a guest of the web version is offered to sign in instead of a silent nothing
    if (webGuest()) { try { window.HOHAuth.login(); } catch {} return false; }
    let d = null;
    try { d = await H.api(PROFILE_API); } catch { return false; }
    if (!d) return false;
    if (d.profile && d.profile.display_username) return true;
    return askNick();
  };
  S.coreIdentity = coreIdentity;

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
