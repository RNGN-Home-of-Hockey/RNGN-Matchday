// Live Center v46 on the screen: «Анкета комментатора» (the link ?go=host) and, for the admins, «Сводка» (?go=hosts).
// The page lies over the whole app, the bar below included, so the older layers know nothing about it.
// The function is served as text (toString) with one argument: it must not use anything else from outside.
export function hostFormApp(ABOUT_MAX) {
  const H = window.HOHV15;
  if (!H || window.HOHV46) return;
  const S = (window.HOHV46 = {});
  const API = "/api/telegram-center-v46";
  // view: me | all · d: the answer about me · f: the fields as they are typed · all: the summary · filter: every | came | never
  const st = { open: false, view: "me", d: null, f: null, photo: null, busy: false, failed: false, note: "", saved: false, edit: false, all: null, allFailed: false, filter: "every", row: null, sure: null, copied: false };
  S.state = st;
  const tg = () => (window.Telegram && window.Telegram.WebApp) || null;
  const esc = (v) => String(v == null ? "" : v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const MONTHS = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];

  function css() {
    if (document.getElementById("v46css")) return;
    const style = document.createElement("style");
    style.id = "v46css";
    style.textContent = `
#v46Page{position:fixed;inset:0;z-index:70;overflow-y:auto;overscroll-behavior:contain;background:#0b0d14 linear-gradient(170deg,#1d1533 0,#0f0f1a 340px,#0b0d14 700px) no-repeat;color:#f7f7fb;font-size:16px;line-height:1.45;-webkit-text-size-adjust:100%;--card:#151823;--line:#2a2e3d;--mut:#a3a8ba;--b:#5fe0cf;--m:#6d3bd8;--go:#ff5a00}
#v46Page *{box-sizing:border-box;min-width:0}
#v46Page button{font:inherit;color:inherit;cursor:pointer;-webkit-tap-highlight-color:transparent}
#v46Page button:focus-visible{outline:3px solid #fff;outline-offset:2px}
.v46In{max-width:560px;margin:auto}
.v46Top{padding:calc(12px + max(env(safe-area-inset-top,0px),var(--tg-safe-area-inset-top,0px)) + var(--tg-content-safe-area-inset-top,0px)) 14px 16px;background:linear-gradient(120deg,#5b2bc4 0%,#4a3fb0 45%,#138f8a 100%)}
.v46Top button{min-height:44px;border:0;background:none;padding:0 12px 0 0;font-weight:800!important}
.v46Top h2{margin:0;font-size:26px;line-height:1.1;font-weight:900;color:#fff}.v46Top p{margin:6px 0 0;font-size:15px;font-weight:600;color:#fff}
.v46Body{padding:14px 14px calc(28px + env(safe-area-inset-bottom,0px))}
.v46Tabs{display:grid;gap:4px;margin:0 0 14px;padding:4px;background:#10131c;border:1px solid var(--line);border-radius:14px}
.v46Tabs button{min-height:44px;border:0;border-radius:10px;background:none;padding:0 4px;font-size:14px!important;font-weight:800!important;color:var(--mut)!important}
.v46Tabs button.on{color:#fff!important;background:var(--m)}
.v46F{display:block;margin:0 0 14px}.v46F>span{display:block;margin:0 2px 6px;font-size:14px;font-weight:800;color:#f7f7fb}.v46F small{display:block;margin:5px 2px 0;font-size:13px;color:var(--mut)}
.v46F input,.v46F textarea,.v46F select{display:block;width:100%;min-height:50px;padding:12px 14px;border:1px solid #3a3f52;border-radius:14px;background:var(--card);color:#f7f7fb;font:inherit;font-size:16px;font-weight:600;-webkit-appearance:none;appearance:none}
.v46F textarea{min-height:88px;resize:vertical}.v46F :focus{outline:2px solid var(--b);outline-offset:0}
.v46Ph{display:grid;grid-template-columns:84px minmax(0,1fr);gap:14px;align-items:center;margin:0 0 16px;cursor:pointer}
.v46Ph i{display:grid;place-items:center;width:84px;height:84px;border-radius:50%;background:var(--m) center/cover no-repeat;font-style:normal;font-size:32px;font-weight:900;color:#fff}
.v46Ph b{display:block;color:var(--b);font-weight:800}.v46Ph small{color:var(--mut);font-size:13px}.v46Ph input{position:absolute;width:1px;height:1px;opacity:0}
.v46Ph:focus-within i{outline:3px solid #fff}
.v46Ok{display:grid;grid-template-columns:28px minmax(0,1fr);gap:10px;margin:0 0 14px;font-size:14px;cursor:pointer}.v46Ok input{width:24px;height:24px;margin:0;accent-color:#6d3bd8}
.v46Go{display:block;width:100%;min-height:52px;border:0;border-radius:16px;background:var(--go);font-weight:900!important;margin-top:8px;color:#fff!important}
.v46Go[disabled]{background:#333848;color:#c3c7d6!important}.v46Go.alt{background:#262b3a}
.v46Link{border:0;background:none;min-height:44px;padding:0 2px;color:var(--b)!important;font-weight:800!important;font-size:14px!important;text-align:left}
.v46Msg{margin:0 0 12px;padding:12px 14px;border-radius:14px;background:#262b3a;font-size:15px;font-weight:700}.v46Msg.bad{background:#4a1f2a}
.v46C{margin:0 0 12px;padding:14px;border:1px solid var(--line);border-radius:18px;background:var(--card)}.v46C h3{margin:0 0 6px;font-size:20px;font-weight:900;color:#f7f7fb}.v46C p{margin:0 0 6px}
.v46Me{display:grid;grid-template-columns:64px minmax(0,1fr);gap:12px;align-items:center}.v46Me i{display:grid;place-items:center;width:64px;height:64px;border-radius:50%;background:var(--m) center/cover no-repeat;font-style:normal;font-size:26px;font-weight:900}
.v46Me b{display:block;font-size:19px;font-weight:900;overflow-wrap:anywhere}.v46Me small,.v46Mut{font-size:14px;color:var(--mut)}
.v46Sum{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:0 0 12px}.v46Sum div{padding:12px;border-radius:16px;background:var(--card);border:1px solid var(--line);font-size:13px;color:var(--mut)}.v46Sum b{display:block;font-size:28px;line-height:1.1;font-weight:900;color:#fff}
.v46R{margin:0 0 8px;border:1px solid var(--line);border-radius:16px;background:var(--card);overflow:hidden}
.v46R>button{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:10px;align-items:center;width:100%;min-height:60px;border:0;background:none;text-align:left;padding:10px 14px}
.v46R b{display:block;font-size:16px;font-weight:800;overflow-wrap:anywhere}.v46R small{display:block;font-size:13px;color:var(--mut)}
.v46R em{font-style:normal;font-size:13px;font-weight:800;color:var(--b);text-align:right}.v46R em.no{color:#ffb38a}
.v46R dl{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:6px 12px;margin:0;padding:4px 14px 8px;font-size:14px}.v46R dt{color:var(--mut)}.v46R dd{margin:0;font-weight:800;text-align:right;overflow-wrap:anywhere}
.v46R .v46Act{padding:0 14px 10px}.v46Two{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.v46R.off b{color:var(--mut)}
html.v46Open,html.v46Open body{overflow:hidden!important}
`;
    document.head.appendChild(style);
  }

  // ---- the server ---------------------------------------------------------------------------------------------------------------
  const send = (path, body, method = "POST") => H.api(API + path, { method, ...(body ? { body: JSON.stringify(body) } : {}) });
  function take(d) {
    st.d = d;
    if (d.form) st.f = { ...d.form, consent: Boolean(d.filled) };
    if (!d.admin) st.view = "me";
  }
  async function load() {
    st.failed = false;
    try { take(await H.api(`${API}/me`)); } catch { st.failed = true; }
    if (st.d && st.d.admin && st.view === "all") loadAll();
    else if (st.failed && !st.d) st.view = "me";
    paint();
  }
  async function loadAll() {
    st.allFailed = false;
    try { st.all = await H.api(`${API}/summary`); } catch { st.allFailed = true; }
    paint();
  }
  const ERRORS = {
    invalid_name: "Напишите имя и фамилию, например «Иван Петров».", invalid_phone: "Проверьте номер телефона или оставьте поле пустым.",
    no_consent: "Поставьте галочку согласия, без неё анкету не сохранить.", avatar_too_large: "Фото слишком большое, выберите другое.",
    invalid_avatar_format: "Это фото не подошло, выберите другое.", declined: "Заявку уже рассмотрели. Напишите продюсеру HOH.",
  };
  const explain = (e) => { const m = String((e && e.message) || e); const k = Object.keys(ERRORS).find((x) => m.includes(x)); return k ? ERRORS[k] : "Не получилось сохранить. Проверьте связь и попробуйте ещё раз."; };
  async function save() {
    if (st.busy) return;
    const f = st.f;
    st.note = String(f.full_name || "").trim().split(/\s+/).length < 2 ? ERRORS.invalid_name : !f.consent ? ERRORS.no_consent : "";
    if (st.note) { paint(); return; }
    st.busy = true;
    paint();
    try {
      take(await send("/me", { full_name: f.full_name, city: f.city, favorite_team_tri: f.favorite_team_tri, about: f.about, phone: f.phone, consent: f.consent, ...(st.photo ? { avatar_data_url: st.photo } : {}) }));
      st.photo = null;
      st.saved = true;
      st.edit = false;
      toTop();
    } catch (e) { st.note = explain(e); } finally { st.busy = false; paint(); }
  }
  async function forget() {
    try { take(await send("/me", null, "DELETE")); st.sure = null; st.saved = false; st.edit = false; } catch (e) { st.note = explain(e); }
    paint();
  }
  async function adminAct(path, body) {
    if (st.busy) return;
    st.busy = true;
    try { st.all = await send(path, body); st.sure = null; st.note = ""; } catch { st.note = "Не получилось. Попробуйте ещё раз."; } finally { st.busy = false; paint(); }
  }
  // a square of 256 px: enough for a round photo, far below the limit of the server
  async function photo(file) {
    if (!file) return;
    try {
      const url = URL.createObjectURL(file), img = new Image();
      await new Promise((ok, no) => { img.onload = ok; img.onerror = no; img.src = url; });
      const side = Math.min(img.naturalWidth, img.naturalHeight), c = document.createElement("canvas");
      c.width = c.height = 256;
      c.getContext("2d").drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, 256, 256);
      URL.revokeObjectURL(url);
      st.photo = c.toDataURL("image/jpeg", 0.85);
      st.note = "";
    } catch { st.note = ERRORS.invalid_avatar_format; }
    paint();
  }
  // Telegram gives the number itself, after the person agrees; the website and old versions leave the field to be typed
  function phoneFromTelegram() {
    try {
      tg().requestContact((ok, r) => {
        const c = ok && r && r.responseUnsafe && r.responseUnsafe.contact;
        if (c && c.phone_number) { st.f.phone = `+${String(c.phone_number).replace(/\D/g, "")}`; paint(); }
      });
    } catch {}
  }

  // ---- the form -----------------------------------------------------------------------------------------------------------------
  const face = (url, name) => (url ? `<i style="background-image:url('${esc(url)}')"></i>` : `<i>${esc(String(name || "?").trim().slice(0, 1).toUpperCase() || "?")}</i>`);
  const field = (label, inner, hint) => `<label class="v46F"><span>${label}</span>${inner}${hint ? `<small>${hint}</small>` : ""}</label>`;
  function formHtml() {
    const f = st.f, d = st.d, t = tg();
    const canAsk = Boolean(t && t.initData && typeof t.requestContact === "function" && t.isVersionAtLeast && t.isVersionAtLeast("6.9"));
    return `${d.status === "new" ? '<div class="v46Msg">Вас пока нет в реестре комментаторов. Заполните анкету, заявка придёт продюсеру HOH.</div>' : ""}
<label class="v46Ph">${face(st.photo || f.avatar_url, f.full_name)}<span><b>${st.photo || f.avatar_url ? "Поменять фото" : "Добавить фото"}</b><small>Лицо крупно</small></span><input type="file" accept="image/*" data-v46-photo></label>
${field("Имя и фамилия", `<input type="text" data-v46-f="full_name" maxlength="60" autocomplete="name" placeholder="Иван Петров" value="${esc(f.full_name)}">`, "Обязательно оба. Так вас увидят болельщики, рядом будет галочка")}
${field("Город", `<input type="text" data-v46-f="city" maxlength="60" autocomplete="address-level2" value="${esc(f.city)}">`)}
${field("Любимая команда НХЛ", `<select data-v46-f="favorite_team_tri"><option value="">Не выбрана</option>${d.teams.map((x) => `<option value="${esc(x.tri)}"${x.tri === f.favorite_team_tri ? " selected" : ""}>${esc(x.name)}</option>`).join("")}</select>`)}
${field("Пара слов о себе", `<textarea data-v46-f="about" maxlength="${ABOUT_MAX}" placeholder="Что комментируете, с какого года">${esc(f.about)}</textarea>`, `До ${ABOUT_MAX} знаков`)}
${field("Телефон, если хотите", `<input type="tel" data-v46-f="phone" maxlength="24" autocomplete="tel" placeholder="+7" value="${esc(f.phone)}">`, "Виден только администраторам HOH")}
${canAsk ? '<button type="button" class="v46Link" data-v46-phone>Взять номер из Telegram</button>' : ""}
<label class="v46Ok"><input type="checkbox" data-v46-f="consent"${f.consent ? " checked" : ""}><span>Согласен, чтобы Home of Hockey хранил эти данные. Имя, фото, город и текст о себе могут видеть болельщики. Анкету можно удалить здесь же.</span></label>
${st.note ? `<div class="v46Msg bad" role="alert">${esc(st.note)}</div>` : ""}
<button type="button" class="v46Go" data-v46-save${st.busy ? " disabled" : ""}>${st.busy ? "Сохраняем…" : d.status === "new" ? "Отправить заявку" : "Сохранить анкету"}</button>
${d.filled ? '<button type="button" class="v46Go alt" data-v46-edit="0">Не менять</button>' : ""}`;
  }
  function doneHtml() {
    const f = st.f, d = st.d, team = d.teams.find((x) => x.tri === f.favorite_team_tri), wait = d.status === "pending";
    const wjc = Boolean(window.HOHV44 && document.getElementById("v44Nav"));
    return `${wait ? '<div class="v46Msg">Заявка отправлена. Когда продюсер её примет, бот пришлёт вам сообщение.</div>' : st.saved ? '<div class="v46Msg">Анкета сохранена. Рядом с вашим именем теперь галочка проверенного комментатора HOH.</div>' : ""}
<section class="v46C"><div class="v46Me">${face(f.avatar_url, f.full_name)}<span><b>${esc(f.full_name)}${wait ? "" : window.HOHCHECK || ""}</b><small>${esc([f.city, team && team.name].filter(Boolean).join(" · ") || "Комментатор HOH")}</small></span></div>
${f.about ? `<p style="margin:12px 0 0">${esc(f.about)}</p>` : ""}${f.phone ? `<p class="v46Mut" style="margin:8px 0 0">${esc(f.phone)} · видят только администраторы</p>` : ""}</section>
${wjc ? '<button type="button" class="v46Go" data-v46-wjc>Заполнить сетку МЧМ</button>' : ""}
<button type="button" class="v46Go alt" data-v46-edit="1">Изменить анкету</button>
${st.note ? `<div class="v46Msg bad" role="alert" style="margin-top:12px">${esc(st.note)}</div>` : ""}
${st.sure === "me" ? '<div class="v46Msg" style="margin:12px 0 0">Удалить текст о себе и телефон? Фото и город останутся в обычном профиле.<div class="v46Two"><button type="button" class="v46Go" data-v46-forget>Удалить</button><button type="button" class="v46Go alt" data-v46-sure="">Оставить</button></div></div>' : '<button type="button" class="v46Link" data-v46-sure="me">Удалить анкету</button>'}`;
  }
  function meHtml() {
    const d = st.d;
    if (!d) return st.failed ? '<div class="v46Msg">Не загрузилось.</div><button type="button" class="v46Go" data-v46-retry>Попробовать ещё раз</button>' : '<div class="v46Msg">Загружаем…</div>';
    if (!d.signed_in) return `<div class="v46Msg">${window.HOHAuth ? window.HOHAuth.needLogin("Войдите через Telegram, чтобы мы узнали, кто вы.") : "Откройте эту ссылку в Telegram."}</div>`;
    if (d.status === "declined") return '<div class="v46Msg">Заявку в комментаторы не приняли. Если это ошибка, напишите продюсеру HOH.</div>';
    return d.filled && !st.edit ? doneHtml() : formHtml();
  }

  // ---- the summary ----------------------------------------------------------------------------------------------------------------
  const when = (iso, today) => {
    const n = Math.round((Date.parse(today) - Date.parse(iso)) / 86400000);
    if (n <= 0) return "сегодня";
    if (n === 1) return "вчера";
    const [, m, d] = iso.split("-").map(Number);
    return `${d} ${MONTHS[m - 1]}`;
  };
  function personHtml(h) {
    const open = st.row === h.id;
    const seen = h.last_day ? when(h.last_day, st.all.today) : h.started ? "только бот" : "не заходил";
    const facts = [["Дней в приложении за неделю", `${h.week} из 7`], ["За 30 дней", h.month], ["Прогнозов сделано", h.picks], ["Сетка МЧМ", h.bracket ? "есть" : "нет"], ["Ответов на вопрос недели", h.answers],
      ["Телефон", h.phone], ["Город", h.city], ["Любимая команда", h.team]].filter(([, v]) => v !== null && v !== "");
    const act = !h.active ? `<button type="button" class="v46Link" data-v46-reg="${h.id},1">Вернуть в реестр</button>`
      : st.sure === h.id ? `<div class="v46Two"><button type="button" class="v46Go" data-v46-reg="${h.id},0">Убрать</button><button type="button" class="v46Go alt" data-v46-sure="">Оставить</button></div>`
        : `<button type="button" class="v46Link" data-v46-sure="${h.id}">Убрать из реестра</button>`;
    const more = open ? `<dl>${facts.map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join("")}</dl>${h.about ? `<p class="v46Mut" style="margin:0;padding:0 14px 8px">${esc(h.about)}</p>` : ""}<div class="v46Act">${act}</div>` : "";
    return `<div class="v46R${h.active ? "" : " off"}"><button type="button" data-v46-row="${h.id}" aria-expanded="${open}"><span><b>${esc(h.name)}${h.active && h.filled ? window.HOHCHECK || "" : ""}</b><small>${esc([h.username ? `@${h.username}` : "", !h.active ? "убран из реестра" : h.filled ? "анкета есть" : "анкеты нет"].filter(Boolean).join(" · "))}</small></span><em class="${h.last_day ? "" : "no"}">${seen}</em></button>${more}</div>`;
  }
  function requestHtml(r) {
    const both = r.status === "pending";
    return `<section class="v46C"><h3>${esc(r.name)}</h3><p class="v46Mut">${esc([both ? "Новая заявка" : "Отклонена", r.username ? `@${r.username}` : "", r.phone].filter(Boolean).join(" · "))}</p>${r.about ? `<p>${esc(r.about)}</p>` : ""}<div class="v46Two"><button type="button" class="v46Go" data-v46-decide="${r.id},1">Принять</button>${both ? `<button type="button" class="v46Go alt" data-v46-decide="${r.id},0">Отклонить</button>` : ""}</div></section>`;
  }
  function allHtml() {
    const a = st.all;
    if (!a) return st.allFailed ? '<div class="v46Msg">Сводка не загрузилась.</div><button type="button" class="v46Go" data-v46-retry>Попробовать ещё раз</button>' : '<div class="v46Msg">Загружаем…</div>';
    const live = a.hosts.filter((h) => h.active), came = live.filter((h) => h.last_day), never = live.filter((h) => !h.last_day);
    const list = st.filter === "came" ? came : st.filter === "never" ? never : a.hosts;
    const no = a.requests.filter((r) => r.status === "declined");
    const tab = (id, name, n) => `<button type="button" class="${st.filter === id ? "on" : ""}" aria-pressed="${st.filter === id}" data-v46-filter="${id}">${name} ${n}</button>`;
    return `${st.note ? `<div class="v46Msg bad" role="alert">${esc(st.note)}</div>` : ""}
${a.requests.filter((r) => r.status === "pending").map(requestHtml).join("")}
<div class="v46Sum"><div><b>${live.length}</b>в реестре</div><div><b>${live.filter((h) => h.filled).length}</b>с анкетой</div><div><b>${live.filter((h) => h.week).length}</b>были за неделю</div></div>
<section class="v46C"><p>Одна ссылка для всех комментаторов:</p><p style="overflow-wrap:anywhere;font-weight:800;color:var(--b)">${esc(a.invite)}</p><button type="button" class="v46Go" data-v46-copy>${st.copied ? "Скопировано ✅" : "Скопировать приглашение"}</button></section>
<div class="v46Tabs" style="grid-template-columns:auto auto auto">${tab("every", "Все", a.hosts.length)}${tab("came", "Заходили", came.length)}${tab("never", "Не были", never.length)}</div>
${list.map(personHtml).join("") || '<div class="v46Msg">Здесь пока никого.</div>'}
${no.length ? `<h3 style="margin:18px 2px 8px;font-size:18px;color:#f7f7fb">Отклонённые заявки</h3>${no.map(requestHtml).join("")}` : ""}
<p class="v46Mut">Считаются дни, когда человек открывал приложение и был узнан по Telegram: из бота или после входа на сайте.</p>`;
  }
  async function copyInvite() {
    const text = `Друзья, заполните анкету комментатора Home of Hockey, это займёт минуту:\n${st.all.invite}\n\nНажмите «Запустить» и откройте анкету кнопкой в боте. Имя и фамилия обязательны, фото по желанию. После этого рядом с вашим именем в приложении появится галочка проверенного комментатора.\n\nПосле анкеты можно сразу заполнить свою сетку МЧМ.`;
    try { await navigator.clipboard.writeText(text); st.copied = true; } catch {
      const t = document.createElement("textarea");
      t.value = text;
      document.body.appendChild(t);
      t.select();
      try { st.copied = document.execCommand("copy"); } catch {}
      t.remove();
    }
    paint();
    setTimeout(() => { st.copied = false; paint(); }, 2500);
  }

  // ---- the page --------------------------------------------------------------------------------------------------------------------
  function pageHtml() {
    const all = st.view === "all", admin = Boolean(st.d && st.d.admin);
    const tabs = admin ? `<div class="v46Tabs" style="grid-template-columns:1fr 1fr"><button type="button" class="${all ? "on" : ""}" data-v46-view="all">Сводка</button><button type="button" class="${all ? "" : "on"}" data-v46-view="me">Моя анкета</button></div>` : "";
    return `<div class="v46In"><div class="v46Top"><button type="button" data-v46-close>‹ В приложение</button><h2>${all ? "Комментаторы HOH" : "Анкета комментатора"}</h2><p>${all ? "Кто заполнил анкету и как часто заходит" : "Одна минута, и болельщики увидят, кто вы"}</p></div><div class="v46Body">${tabs}${all ? allHtml() : meHtml()}</div></div>`;
  }
  const toTop = () => { const p = document.getElementById("v46Page"); if (p) p.scrollTop = 0; };
  function paint() {
    let page = document.getElementById("v46Page");
    document.documentElement.classList.toggle("v46Open", st.open);
    if (!st.open) { if (page) page.remove(); return; }
    if (!page) {
      page = document.createElement("main");
      page.id = "v46Page";
      document.body.appendChild(page);
      page.addEventListener("input", typed);
      page.addEventListener("change", typed);
    }
    const html = pageHtml(), top = page.scrollTop;
    if (page.v46Html === html) return;
    page.innerHTML = html;
    page.v46Html = html;
    page.scrollTop = top;
  }
  // the fields are never redrawn under the fingers: what is typed only goes to the state
  function typed(e) {
    const t = e.target;
    if (t.dataset.v46Photo !== undefined) { if (e.type === "change") photo(t.files && t.files[0]); return; }
    if (t.dataset.v46F && st.f) st.f[t.dataset.v46F] = t.type === "checkbox" ? t.checked : t.value;
  }
  S.open = (view) => {
    st.open = true;
    st.view = view === "all" ? "all" : "me";
    st.note = "";
    css();
    paint();
    load();
    return true;
  };
  S.close = () => { st.open = false; st.saved = false; paint(); };
  // on window: several older layers stop the event on document before it could reach a listener there
  window.addEventListener("click", (e) => {
    const el = st.open && e.target && e.target.closest ? e.target.closest("#v46Page button") : null;
    if (!el || el.disabled) return;
    const d = el.dataset;
    if (d.hohLogin !== undefined) return; // the sign-in button belongs to the login layer
    e.preventDefault();
    e.stopPropagation();
    const pair = (v) => v.split(",").map(Number);
    if (d.v46Close !== undefined) S.close();
    else if (d.v46View) { st.view = d.v46View; st.note = ""; if (st.view === "all") loadAll(); toTop(); paint(); }
    else if (d.v46Retry !== undefined) load();
    else if (d.v46Save !== undefined) save();
    else if (d.v46Edit) { st.edit = d.v46Edit === "1"; if (!st.edit) { st.f = { ...st.d.form, consent: true }; st.photo = null; } st.note = ""; st.sure = null; toTop(); paint(); }
    else if (d.v46Phone !== undefined) phoneFromTelegram();
    else if (d.v46Sure !== undefined) { st.sure = d.v46Sure === "me" ? "me" : Number(d.v46Sure) || null; paint(); }
    else if (d.v46Forget !== undefined) forget();
    else if (d.v46Wjc !== undefined) { S.close(); window.HOHV44.open("b"); }
    else if (d.v46Row) { st.row = st.row === Number(d.v46Row) ? null : Number(d.v46Row); st.sure = null; paint(); }
    else if (d.v46Filter) { st.filter = d.v46Filter; paint(); }
    else if (d.v46Copy !== undefined) copyInvite();
    else if (d.v46Decide) { const [id, ok] = pair(d.v46Decide); adminAct("/decide", { id, accept: ok === 1 }); }
    else if (d.v46Reg) { const [id, ok] = pair(d.v46Reg); adminAct("/registry", { id, active: ok === 1 }); }
  }, true);
}
