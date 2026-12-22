// v47: the rules of the circles of who voted (the owner, 2026-12-22): at most 3, the commentators first, only photos when more than
// 3 voted, «2 commentators + 1 fan» when there are 3 commentators and fans too, a hidden fan never drawn; the initials.
import assert from "node:assert/strict";
import { chooseCircles, initialsOf, SHOW, SCRIPT_PATH, handleTelegramCenterV47 } from "../cloudflare-worker/src/telegram-center-v47-voters.js";

const P = (id, host, photo, pub = true) => ({ id, host, photo, pub });
const ids = (r) => r.show.map((p) => p.id);

assert.equal(SHOW, 3);
// three or fewer: everybody, the initials too, the commentators first, then me
assert.deepEqual(ids(chooseCircles([P(1, false, false), P(2, true, false), P(3, false, true)])), [2, 3, 1]);
assert.deepEqual(ids(chooseCircles([P(1, false, false), P(2, false, false), P(9, false, false)], 9)), [9, 1, 2], "me right after the commentators");
// more than three: only those with a photo
let r = chooseCircles([P(1, false, false), P(2, false, true), P(3, false, false), P(4, false, true), P(5, false, false)]);
assert.deepEqual([ids(r), r.rest], [[2, 4], 3], "no initials in the first circles");
r = chooseCircles([P(1, false, false), P(2, false, false), P(3, false, false), P(4, false, false)]);
assert.deepEqual([ids(r), r.rest], [[], 4], "nobody with a photo: only «+4»");
// three commentators with photos and fans: 2 + 1
r = chooseCircles([P(1, true, true), P(2, true, true), P(3, true, true), P(4, false, true), P(5, false, false)]);
assert.deepEqual([ids(r), r.rest], [[1, 2, 4], 2]);
r = chooseCircles([P(1, true, true), P(2, true, true), P(3, true, true), P(4, false, false), P(5, false, false)]);
assert.deepEqual(ids(r), [1, 2, 3], "no fan with a photo: three commentators");
// a hidden fan is counted, never drawn — except to oneself
r = chooseCircles([P(1, false, true, false), P(2, false, true)]);
assert.deepEqual([ids(r), r.rest], [[2], 1]);
assert.deepEqual(ids(chooseCircles([P(1, false, true, false)], 1)), [1]);
// the initials
assert.equal(initialsOf("Иван Петров"), "ИП");
assert.equal(initialsOf("@hockey_fan"), "HF");
assert.equal(initialsOf("", null, "ovi8"), "O");
assert.equal(initialsOf("", ""), "");
// the script of the screen
const res = handleTelegramCenterV47(new Request(`https://x.test${SCRIPT_PATH}`), {}, SCRIPT_PATH);
assert.equal(res.headers.get("Content-Type"), "application/javascript; charset=utf-8");
const body = await res.text();
assert.ok(body.includes("window.HOHV47") && body.includes("data-v47-hold"));
new Function(body); // it parses
assert.equal(handleTelegramCenterV47(new Request("https://x.test/other"), {}, "/other"), null);
console.log("voters v47 validation passed");
