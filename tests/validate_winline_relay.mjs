// Winline answers only our server (07.12.2026): every feed request of the worker goes through the relay on hoh.
import { strict as assert } from "node:assert";
import { winlineFetch, relayUrl, WINLINE_RELAY_DEFAULT } from "../cloudflare-worker/src/winline-relay.js";
import { fetchNhlLiveFeedWithFallback, runWinlineLiveFeedMaintenance } from "../cloudflare-worker/src/winline-live-feed-maintenance.js";

const calls=[];
const fake=async(url,init)=>{calls.push({url,init});return {ok:true,status:200,text:async()=>"<Root></Root>"}};

// feed URLs go to the relay with the token; everything else is untouched
let f=winlineFetch({WINLINE_RELAY_TOKEN:"t0k"},fake);
await f("https://back.winline.ru/banners/live_mainsports_eng",{headers:{"User-Agent":"x"}});
assert.equal(calls[0].url,WINLINE_RELAY_DEFAULT+"live_mainsports_eng");
assert.equal(calls[0].init.headers.authorization,"Bearer t0k");
assert.equal(calls[0].init.headers["user-agent"],"x");
await f("https://api-web.nhle.com/v1/schedule/now",{headers:{a:"b"}});
assert.equal(calls[1].url,"https://api-web.nhle.com/v1/schedule/now");
assert.deepEqual(calls[1].init.headers,{a:"b"});

// a relay address from the environment wins; no token -> no header (the relay will answer 401, never Winline directly)
calls.length=0;
f=winlineFetch({WINLINE_RELAY_URL:"https://relay.example/banners"},fake);
await f("https://back.winline.ru/banners/prematch_mainsports_eng");
assert.equal(calls[0].url,"https://relay.example/banners/prematch_mainsports_eng");
assert.equal(calls[0].init.headers.authorization,undefined);
assert.equal(relayUrl("https://back.winline.ru/banners/live",{}),WINLINE_RELAY_DEFAULT+"live");

// the live sync sends all four live feeds through the relay
calls.length=0;
const game={game_pk:2026020001,home_tri:"CAR",away_tri:"FLA",game_state:"LIVE",scheduled_start_utc:"2026-10-10T00:00:00Z"};
await fetchNhlLiveFeedWithFallback(winlineFetch({WINLINE_RELAY_TOKEN:"t"},fake),[game],{timeoutMs:1000});
assert.ok(calls.length>=1);
for(const c of calls)assert.ok(c.url.startsWith(WINLINE_RELAY_DEFAULT),c.url);
console.log("winline relay: ok");
