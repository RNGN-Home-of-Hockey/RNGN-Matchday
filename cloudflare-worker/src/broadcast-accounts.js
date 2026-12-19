// Personal logins of the broadcast console (the owner, 2026-12-19: «этот же логин и пароль для всех комментаторов, которые
// есть для break screen, пусть он работает и для плашек»).
//
// The accounts live in one place, the hockey Break Screen (GotBall-Break-Screen, branch nhl, pause/accounts.py): it checks
// the e-mail and the password, keeps the sessions, locks after wrong passwords and lets its admins give and take access.
// This file only asks it: a login is passed on to its POST /api/login, and the session it opens goes to the browser as an
// HttpOnly cookie of this site; every later request asks its GET /api/me who the person is. No password, hash or e-mail is
// stored here. The shared key (service-auth.js) still opens the console, for the hours the Break Screen is down.

const ACCOUNTS_URL = "https://hoh-pauza.109-172-113-187.sslip.io"; // OPERATOR_ACCOUNTS_URL overrides it
const SOURCE_COOKIE = "hoh_session";
const COOKIE = "hoh_operator";
const COOKIE_PATH = "/api/broadcast/operator";
const SESSION_SECONDS = 60 * 86400;        // as the Break Screen's own session; it decides when the session really ends
const FRESH_MS = 60_000;                   // taken access closes the console within a minute
const OUTAGE_MS = 12 * 3600_000;           // the Break Screen does not answer: people it has confirmed stay in for the night
const TIMEOUT_MS = 8000;
const CACHE_LIMIT = 500;
const TOKEN = /^[A-Za-z0-9_-]{20,100}$/;

const known = new Map();                   // session token -> {user, at}

export async function handleOperatorAccountRequest(request, env, path, { fetcher = fetch } = {}) {
  const action = /^\/api\/broadcast\/operator\/(login|logout|me)$/.exec(path)?.[1];
  if (!action) return null;
  if (request.method !== (action === "me" ? "GET" : "POST")) return json({ ok: false, error: "method_not_allowed" }, 405);

  if (action === "me") {
    const who = await operatorAccount(request, env, { fetcher });
    return who ? json({ ok: true, user: who }) : json({ ok: false, error: "unauthorized" }, 401);
  }
  if (!isJson(request)) return json({ ok: false, error: "json_only" }, 415);

  if (action === "logout") {
    const token = sessionToken(request);
    if (token) {
      known.delete(token);
      await ask(env, fetcher, "/api/logout", { method: "POST", token, body: {} }).catch(() => null);
    }
    return json({ ok: true }, 200, cookie("", request));
  }

  const body = await request.json().catch(() => null);
  const email = String(body?.email || "").trim().slice(0, 265);
  const password = String(body?.password || "").slice(0, 128);
  if (!email || !password) return json({ ok: false, error: "bad_login", message: MESSAGES.bad_login }, 401);
  let res;
  try {
    res = await ask(env, fetcher, "/api/login", { method: "POST", body: { email, password } });
  } catch {
    return json({ ok: false, error: "accounts_unavailable", message: MESSAGES.accounts_unavailable }, 503);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const error = { 401: "bad_login", 403: "no_access", 429: "locked" }[res.status] || "accounts_unavailable";
    return json({ ok: false, error, message: MESSAGES[error] }, error === "accounts_unavailable" ? 503 : res.status);
  }
  const token = new RegExp("(?:^|[,;\\s])" + SOURCE_COOKIE + "=([^;,\\s]+)").exec(res.headers.get("set-cookie") || "")?.[1] || "";
  const user = publicUser(data.user);
  if (!TOKEN.test(token) || !user) return json({ ok: false, error: "accounts_unavailable", message: MESSAGES.accounts_unavailable }, 503);
  remember(token, user);
  return json({ ok: true, user }, 200, cookie(token, request));
}

// The person of the request's session ({name, role}), or null.
export async function operatorAccount(request, env, { fetcher = fetch, now = Date.now() } = {}) {
  const token = sessionToken(request);
  if (!token) return null;
  const seen = known.get(token);
  if (seen && now - seen.at < FRESH_MS) return seen.user;
  let res = null;
  try { res = await ask(env, fetcher, "/api/me", { token }); } catch { /* no answer: below */ }
  if (res?.ok) {
    const user = publicUser((await res.json().catch(() => ({}))).user);
    if (user) { remember(token, user, now); return user; }
  }
  if (res && (res.status === 401 || res.status === 403)) { known.delete(token); return null; }
  return seen && now - seen.at < OUTAGE_MS ? seen.user : null;
}

// What a person signed in with an account does is written under their own name, whatever the page sends. Writes must be
// JSON: another site's form cannot send that (the cookie is SameSite=Lax besides). null = refuse the request.
export async function asOperator(request, user) {
  if (request.method === "GET" || request.method === "HEAD") return request;
  if (!isJson(request)) return null;
  const body = await request.json().catch(() => null);
  const named = body && typeof body === "object" && !Array.isArray(body) ? { ...body, operator_name: user.name } : body;
  return new Request(request.url, { method: request.method, headers: request.headers, body: JSON.stringify(named) });
}

const MESSAGES = {
  bad_login: "Неверная почта или пароль",
  no_access: "Доступ отключён, напишите администратору",
  locked: "Слишком много попыток, подождите 15 минут",
  accounts_unavailable: "Вход временно не отвечает, попробуйте ещё раз или войдите по ключу",
};

function ask(env, fetcher, path, { method = "GET", token = "", body } = {}) {
  const base = String(env?.OPERATOR_ACCOUNTS_URL || ACCOUNTS_URL).replace(/\/+$/, "");
  const headers = { accept: "application/json", "user-agent": "HomeOfHockeyPlates/1.0" };
  if (body) headers["content-type"] = "application/json";
  if (token) headers.cookie = SOURCE_COOKIE + "=" + token;
  return fetcher(base + path, {
    method, headers, redirect: "manual", signal: AbortSignal.timeout(TIMEOUT_MS),
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
}

function remember(token, user, now = Date.now()) {
  known.delete(token);
  known.set(token, { user, at: now });
  if (known.size > CACHE_LIMIT) known.delete(known.keys().next().value);
}

function publicUser(user) {
  const name = String(user?.name || "").trim().slice(0, 48);
  return name ? { name, role: user.role === "admin" ? "admin" : "commentator" } : null;
}

function sessionToken(request) {
  const raw = new RegExp("(?:^|;\\s*)" + COOKIE + "=([^;]*)").exec(request.headers.get("cookie") || "")?.[1] || "";
  return TOKEN.test(raw) ? raw : "";
}

function isJson(request) {
  return /^application\/json\b/i.test(request.headers.get("content-type") || "");
}

function cookie(token, request) {
  // Secure everywhere but a local trial: behind the server's proxy the Worker itself sees plain http
  const local = ["localhost", "127.0.0.1"].includes(new URL(request.url).hostname) && !/https/i.test(request.headers.get("x-forwarded-proto") || "");
  return `${COOKIE}=${token}; Max-Age=${token ? SESSION_SECONDS : 0}; Path=${COOKIE_PATH}; HttpOnly; SameSite=Lax${local ? "" : "; Secure"}`;
}

function json(payload, status = 200, setCookie = "") {
  const headers = { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
  if (setCookie) headers["Set-Cookie"] = setCookie;
  return new Response(JSON.stringify(payload), { status, headers });
}
