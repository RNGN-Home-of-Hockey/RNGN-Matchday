// The Home of Hockey icon in the browser tab, the bookmarks and on the home screen of a phone (the owner, 2026-12-14:
// «нужен логотип HoH на иконку сайта и страницы»). The files live in cloudflare-worker/public: the small ones are the orange
// puck of the logo drawn again sharp (the whole logo cannot be read at 16-32 px), the big ones are the whole logo.
// Every HTML page of the worker gets the links in its <head> unless it has its own icon.
export const ICON_PATHS = new Set(["/favicon.ico", "/apple-touch-icon.png", "/icons/hoh-32.png", "/icons/hoh-192.png", "/icons/hoh-512.png"]);
export const ICON_LINKS =
  '<link rel="icon" href="/favicon.ico" sizes="any">' +
  '<link rel="icon" type="image/png" sizes="32x32" href="/icons/hoh-32.png">' +
  '<link rel="icon" type="image/png" sizes="192x192" href="/icons/hoh-192.png">' +
  '<link rel="apple-touch-icon" href="/apple-touch-icon.png">';

export async function serveIcon(request, env, path) {
  if (!ICON_PATHS.has(path) || (request.method !== "GET" && request.method !== "HEAD")) return null;
  if (!env?.ASSETS?.fetch) return new Response("not_found", { status: 404 });
  const res = await env.ASSETS.fetch(request);
  if (!res.ok) return res;
  const headers = new Headers(res.headers);
  headers.set("Cache-Control", "public, max-age=86400");
  return new Response(res.body, { status: res.status, headers });
}

// <head> gets the links; a page with its own rel="icon" and anything that is not a whole HTML page stay as they are
export function addIconLinks(html) {
  const s = String(html);
  if (/<link[^>]+rel=["']?(?:shortcut )?icon/i.test(s)) return s;
  if (/<\/head>/i.test(s)) return s.replace(/<\/head>/i, `${ICON_LINKS}</head>`);
  if (/<head[^>]*>/i.test(s)) return s.replace(/<head[^>]*>/i, (m) => m + ICON_LINKS);
  return s;
}

export async function withIcons(request, response) {
  if (!response || request.method !== "GET" || response.status === 101 || !response.body) return response;
  const type = response.headers.get("Content-Type") || "";
  if (!/^text\/html/i.test(type)) return response;
  const html = await response.text();
  const next = addIconLinks(html);
  const headers = new Headers(response.headers);
  headers.delete("Content-Length");
  return new Response(next, { status: response.status, statusText: response.statusText, headers });
}
