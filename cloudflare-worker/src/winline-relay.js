// Winline answers only our server (owner 07.12.2026: back.winline.ru/banners/* is 403 for everyone since 01.12, Winline
// white-lists hoh, 109.172.113.187). The worker never asks Winline itself: every feed request goes through the relay on
// hoh (GotBall-Break-Screen winline/relay.py, winline-relay.service), which asks Winline at most once per feed per 10 s
// (live) / 60 s (prematch) and answers everyone from that copy.
//
//   winlineFetch(env, fetchImpl)   a fetch that sends https://back.winline.ru/banners/<feed> to
//                                  <env.WINLINE_RELAY_URL or WINLINE_RELAY_DEFAULT><feed> with
//                                  «Authorization: Bearer <env.WINLINE_RELAY_TOKEN>» (worker secret); other URLs untouched
//   relayUrl(url, env)             the relay address of a feed URL (for logs/status)
//
// No fallback to Winline directly: from the worker's Cloudflare addresses Winline only answers 403.

export const WINLINE_FEED_ORIGIN="https://back.winline.ru/banners/";
export const WINLINE_RELAY_DEFAULT="https://winline-relay.109-172-113-187.sslip.io/banners/";

function relayBase(env){
  const base=String(env?.WINLINE_RELAY_URL||WINLINE_RELAY_DEFAULT).trim();
  return base.endsWith("/")?base:base+"/";
}

export function relayUrl(url,env){
  const s=String(url);
  return s.startsWith(WINLINE_FEED_ORIGIN)?relayBase(env)+s.slice(WINLINE_FEED_ORIGIN.length):s;
}

export function winlineFetch(env,fetchImpl=fetch){
  const token=String(env?.WINLINE_RELAY_TOKEN||"").trim();
  return (url,init={})=>{
    const target=relayUrl(url,env);
    if(target===String(url))return fetchImpl(url,init);
    const headers={};
    for(const [k,v] of Object.entries(init?.headers||{}))headers[k.toLowerCase()]=v;
    if(token)headers.authorization="Bearer "+token;
    return fetchImpl(target,{...init,headers});
  };
}
