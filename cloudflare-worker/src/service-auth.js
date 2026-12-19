// Service keys for the operator console and internal read-only endpoints.
//
// MANAGEMENT_API_SECRET  full service key: service GETs below, the operator console and the
//                        POST maintenance routes. Not handed to operators.
// BROADCAST_OPERATOR_KEY key for broadcast operators: opens /api/broadcast/operator/* only.
//                        Since 2026-12-19 people sign in with personal accounts (broadcast-accounts.js); this is the spare.

// GET endpoints that expose internal state or call external services on demand.
// Routes polled by deploy/audit workflows (vk/status, vk/discovery, winline/live/status,
// winline/center/status, telegram/center/status, ...) are not listed yet: the workflows
// would need the key as a GitHub secret first.
const PROTECTED_EXACT = new Set([
  "/api/control/overview",
  "/api/control/telegram",
  "/api/control/games",
  "/api/control/players",
  "/api/data-core/health",
  "/data-core/health",
  "/api/telegram-app/data-status",
  "/api/telegram-notifications/status",
  "/api/telegram-center-admin/schedule/status",
  "/api/telegram-center-admin/rosters/status",
  "/api/telegram-center-v29/status",
]);
const PROTECTED_PREFIXES = [
  "/api/control/players/",
  "/api/winline/feed-probe",
];

export function isProtectedServicePath(path) {
  if (PROTECTED_EXACT.has(path)) return true;
  return PROTECTED_PREFIXES.some(prefix => path.startsWith(prefix));
}

export async function isServiceAuthorized(request, env, { operator = false } = {}) {
  const provided = bearerToken(request);
  if (!provided) return false;
  const names = operator ? ["MANAGEMENT_API_SECRET", "BROADCAST_OPERATOR_KEY"] : ["MANAGEMENT_API_SECRET"];
  for (const name of names) {
    const expected = String(env?.[name] || "").trim();
    if (expected && await secureEqual(provided, expected)) return true;
  }
  return false;
}

export function serviceKeyConfigured(env) {
  return Boolean(String(env?.MANAGEMENT_API_SECRET || "").trim() || String(env?.BROADCAST_OPERATOR_KEY || "").trim());
}

function bearerToken(request) {
  const match = /^Bearer\s+(.+)$/i.exec(String(request.headers.get("authorization") || "").trim());
  return match ? match[1].trim() : "";
}

async function secureEqual(a, b) {
  const encoder = new TextEncoder();
  const [da, db] = await Promise.all([
    crypto.subtle.digest("SHA-256", encoder.encode(a)),
    crypto.subtle.digest("SHA-256", encoder.encode(b)),
  ]);
  const left = new Uint8Array(da);
  const right = new Uint8Array(db);
  let diff = left.length ^ right.length;
  for (let i = 0; i < left.length; i++) diff |= left[i] ^ right[i];
  return diff === 0;
}
