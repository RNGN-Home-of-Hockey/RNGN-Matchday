// Live Center v44, the rules of the tournament bracket: no network, no database, so the tests can run them on a real past tournament.
// Sources (checked 2026-12-18): the schedule of iihf.com (its times are UTC-6) and the IIHF Event Code of 1 July 2026, articles
// 199.5 (semi-final pairs by the ranking of the preliminary round, the highest against the lowest), 200 (three points), 201 (ties).

const at = (date, time) => new Date(`${date}T${time}:00-06:00`).toISOString();
const game = (no, stage, date, time, home = null, away = null) => ({ no, stage, start: at(date, time), home, away });

// Everything that may change with the look or the tournament is here: the colours, the words, a logo, a sponsor, the points.
export const TOURNAMENT = {
  id: "wjc2027",
  title: "Сетка МЧМ-2027",
  short: "МЧМ-2027",
  start_ru: "26 декабря, 21:00 МСК",
  final_ru: "6 января, 04:30 МСК",
  look: {
    // the owner, 2026-12-21: the colours of our own project, violet and turquoise, no blue; the buttons are our orange
    main: "#5b21b6", bright: "#4fe3c6", soft: "#4fe3c6", picked: "#241a4d", ice: "#4fe3c6", ice_ink: "#0b1f18", button: "#d94a00",
    fade: ["#4a22a0", "#2b1d5e", "#0f5a57"],
    logo: "/telegram-app/wjc-2027.png", // the emblem of the tournament, the owner's decision of 2026-12-21; null = no picture
    sponsor: null, // { label: "…", logo: "/…" | null }; the owner has not chosen one
  },
  points: { place: 3, semi: 6, final: 10, champion: 20, third: 6 }, // 10×3 + 4×6 + 2×10 + 20 + 6 = 100
  // the score of a single game, the same as for the NHL (XP_RULES of v29): a guess, the right winner, the exact score
  pick: { vote: 1, winner: 10, exact: 25, max: 15 },
  // seed: the place in the seeding before the tournament, the last step of the ties
  teams: {
    SWE: { name: "Швеция", group: "A", seed: 1 }, FIN: { name: "Финляндия", group: "A", seed: 4 }, USA: { name: "США", group: "A", seed: 5 },
    SVK: { name: "Словакия", group: "A", seed: 8 }, GER: { name: "Германия", group: "A", seed: 9 },
    CZE: { name: "Чехия", group: "B", seed: 2 }, CAN: { name: "Канада", group: "B", seed: 3 }, SUI: { name: "Швейцария", group: "B", seed: 6 },
    LAT: { name: "Латвия", group: "B", seed: 7 }, NOR: { name: "Норвегия", group: "B", seed: 11 },
  },
  games: [
    game(1, "GR", "2026-12-26", "12:00", "CZE", "NOR"), game(2, "GR", "2026-12-26", "14:30", "SWE", "FIN"),
    game(3, "GR", "2026-12-26", "17:00", "CAN", "SUI"), game(4, "GR", "2026-12-26", "19:30", "USA", "GER"),
    game(5, "GR", "2026-12-27", "12:00", "LAT", "CZE"), game(6, "GR", "2026-12-27", "14:30", "SVK", "SWE"),
    game(7, "GR", "2026-12-27", "17:00", "SUI", "NOR"), game(8, "GR", "2026-12-27", "19:30", "GER", "FIN"),
    game(9, "GR", "2026-12-28", "14:30", "SVK", "USA"), game(10, "GR", "2026-12-28", "17:00", "CAN", "LAT"),
    game(11, "GR", "2026-12-29", "12:00", "SUI", "CZE"), game(12, "GR", "2026-12-29", "14:30", "FIN", "USA"),
    game(13, "GR", "2026-12-29", "17:00", "NOR", "CAN"), game(14, "GR", "2026-12-29", "19:30", "SWE", "GER"),
    game(15, "GR", "2026-12-30", "13:00", "NOR", "LAT"), game(16, "GR", "2026-12-30", "16:30", "GER", "SVK"),
    game(17, "GR", "2026-12-31", "12:00", "LAT", "SUI"), game(18, "GR", "2026-12-31", "14:30", "FIN", "SVK"),
    game(19, "GR", "2026-12-31", "17:00", "CZE", "CAN"), game(20, "GR", "2026-12-31", "19:30", "USA", "SWE"),
    game(21, "RG", "2027-01-02", "10:00"),
    game(22, "QF", "2027-01-02", "12:00"), game(23, "QF", "2027-01-02", "14:30"), game(24, "QF", "2027-01-02", "17:00"), game(25, "QF", "2027-01-02", "19:30"),
    game(26, "SF", "2027-01-04", "15:30"), game(27, "SF", "2027-01-04", "19:30"),
    game(28, "BR", "2027-01-05", "15:30"), game(29, "FN", "2027-01-05", "19:30"),
  ],
};
export const lockOf = (t) => t.games[0].start; // the start of the tournament: the brackets of the fans open to everybody
export const closeOf = (t) => t.games[t.games.length - 1].start; // the final: after it starts there is nothing left to fill in

// The rules both sides need. The app gets this very function as text (toString), so it must not use anything from outside itself.
// A bracket: { A:[five teams], B:[five teams], q:[winners of the quarter-finals], s:[winners of the semi-finals], c: champion, t: third }
// and, only in one filled in after the quarter-finals, sf: the real pairs of the semi-finals
export function bracketRules() {
  const list = (v) => (Array.isArray(v) ? v : []);
  const groupOf = (teams, g) => Object.keys(teams).filter((k) => teams[k].group === g).sort((a, b) => teams[a].seed - teams[b].seed);
  const quarters = (A, B) => [[A[0], B[3]], [A[1], B[2]], [B[0], A[3]], [B[1], A[2]]];
  // what is on the screen: every pair that is known by now and the pick in it; a pick that is not in its pair any more is dropped
  function view(b, teams) {
    const A = list(b && b.A), B = list(b && b.B), full = A.length === 5 && B.length === 5;
    const none = () => [null, null];
    // after a change in the groups two old picks may meet in one pair: then the pair is open again
    const pick = (pair, picks) => { const hit = pair.filter((x) => x && list(picks).includes(x)); return hit.length === 1 ? hit[0] : null; };
    const qf = full ? quarters(A, B) : [none(), none(), none(), none()];
    const qw = qf.map((p) => pick(p, b.q));
    let sf = [none(), none()];
    if (qw.every(Boolean)) {
      const place = (x) => (teams[x].group === "A" ? A : B).indexOf(x);
      // two teams with the same place: the points are not known in a bracket, so the seeding before the tournament decides
      const r = [...qw].sort((x, y) => place(x) - place(y) || teams[x].seed - teams[y].seed);
      const real = list(b.sf);
      sf = real.length === 2 && qw.every((k) => real.flat().includes(k)) ? real : [[r[0], r[3]], [r[1], r[2]]];
    }
    const sw = sf.map((p) => pick(p, b.s)), ready = sw.every(Boolean);
    const final = ready ? sw : none();
    const bronze = ready ? sf.map((p, i) => p.find((x) => x !== sw[i])) : none();
    const champion = pick(final, [b && b.c]), third = pick(bronze, [b && b.t]);
    const done = A.length + B.length + qw.filter(Boolean).length + sw.filter(Boolean).length + (champion ? 1 : 0) + (third ? 1 : 0);
    return { full, qf, qw, sf, sw, final, bronze, champion, third, done, total: 18 };
  }
  // the bracket as it is kept, or null when it is not complete or not honest
  function clean(b, teams) {
    const same = (arr, g) => { const want = groupOf(teams, g); return Array.isArray(arr) && arr.length === want.length && want.every((k) => arr.includes(k)); };
    if (!b || typeof b !== "object" || !same(b.A, "A") || !same(b.B, "B")) return null;
    const v = view(b, teams);
    return v.done === v.total ? { A: [...b.A], B: [...b.B], q: v.qw, s: v.sw, c: v.champion, t: v.third, ...(list(b.sf).length ? { sf: b.sf } : {}) } : null;
  }
  // a bracket filled in after the start: what is decided already stands as it is, the person picks only the rest
  function withFacts(b, f) {
    const { sf, ...own } = b;
    if (!f) return own;
    const set = (picks, won) => [...list(picks).filter((k) => !won.includes(k) && !f.out.includes(k)), ...won];
    return { ...own, A: f.A ? [...f.A] : list(b.A), B: f.B ? [...f.B] : list(b.B), q: set(b.q, f.q), s: set(b.s, f.s), t: f.t || b.t, ...(f.sf ? { sf: f.sf } : {}) };
  }
  return { view, clean, groupOf, quarters, withFacts };
}

// ---- the real tournament ------------------------------------------------------------------------------------------------------------
const winnerOf = (r) => (r.home_score > r.away_score ? r.home : r.away);
const loserOf = (r) => (r.home_score > r.away_score ? r.away : r.home);

// points, goal difference, goals of every team of the list in the games between the teams of `among`
function table(teams, results, among = teams) {
  const out = Object.fromEntries(teams.map((k) => [k, { pts: 0, gd: 0, gf: 0, n: 0 }]));
  for (const r of results) {
    const reg = r.ending === "REG";
    for (const [me, other, f, a] of [[r.home, r.away, r.home_score, r.away_score], [r.away, r.home, r.away_score, r.home_score]]) {
      if (!out[me] || !among.includes(other)) continue;
      out[me].pts += f > a ? (reg ? 3 : 2) : reg ? 0 : 1;
      out[me].gd += f - a;
      out[me].gf += f;
      out[me].n += 1;
    }
  }
  return out;
}
// teams split into groups of equal value, the best group first
function split(teams, value) {
  const by = new Map();
  for (const k of teams) { const v = value(k); by.set(v, [...(by.get(v) || []), k]); }
  return [...by.keys()].sort((a, b) => b - a).map((v) => by.get(v));
}
function breakTie(tied, results, teams, outside) {
  if (tied.length < 2) return tied;
  const go = (parts) => parts.flatMap((p) => breakTie(p, results, teams, outside));
  const direct = table(tied, results);
  if (tied.length === 2) {
    const parts = split(tied, (k) => direct[k].pts);
    return parts.length > 1 ? parts.flat() : [...tied].sort((a, b) => teams[a].seed - teams[b].seed);
  }
  for (const key of ["pts", "gd", "gf"]) {
    const parts = split(tied, (k) => direct[k][key]);
    if (parts.length > 1) return go(parts);
  }
  for (const other of outside) {
    const t = table(tied, results, [other]);
    for (const key of ["pts", "gd", "gf"]) {
      const parts = split(tied, (k) => t[k][key]);
      if (parts.length > 1) return go(parts);
    }
  }
  return [...tied].sort((a, b) => teams[a].seed - teams[b].seed);
}
// the order of a group by article 201 (all its games are played)
export function standings(group, results, teams) {
  const t = table(group, results);
  const clusters = split(group, (k) => t[k].pts);
  return clusters.flatMap((c) => {
    if (c.length < 3) return breakTie(c, results, teams, []);
    const outside = clusters.filter((x) => x !== c).flatMap((x) => breakTie(x, results, teams, []));
    return breakTie(c, results, teams, outside);
  });
}

// what is known by now; null = not decided yet
export function truthOf(t, rows) {
  const stage = new Map(t.games.map((g) => [g.no, g.stage]));
  const of = (s) => rows.filter((r) => stage.get(Number(r.game_no)) === s);
  const rules = bracketRules();
  const places = {};
  for (const g of ["A", "B"]) {
    const group = rules.groupOf(t.teams, g);
    const results = of("GR").filter((r) => group.includes(r.home) && group.includes(r.away));
    places[g] = results.length === (group.length * (group.length - 1)) / 2 ? standings(group, results, t.teams) : null;
  }
  const final = of("FN")[0], bronze = of("BR")[0];
  return {
    places,
    semis: of("QF").map(winnerOf),
    finalists: of("SF").map(winnerOf),
    champion: final ? winnerOf(final) : null,
    third: bronze ? winnerOf(bronze) : null,
    played: rows.length,
    total: t.games.length,
    // the teams that cannot go further: the fifth places and the losers
    out: [...["A", "B"].flatMap((g) => (places[g] ? [places[g][4]] : [])), ...of("QF").map(loserOf)],
  };
}

// ---- a bracket filled in after the start (the owner, 2026-12-27: «сетку можно заполнять в любой день») --------------------------------
// the parts of the points in the order of the tournament, with the stage that decides each
const PARTS = [["place", "GR", 10], ["semi", "QF", 4], ["final", "SF", 2], ["third", "BR", 1], ["champion", "FN", 1]];
// what still gives points: a part whose first game has started gives nothing, so nobody earns on a known result
export function openParts(t, rows, now) {
  const begun = (stage) => t.games.some((g) => g.stage === stage && (now >= Date.parse(g.start) || rows.some((r) => Number(r.game_no) === g.no)));
  return PARTS.filter(([, stage]) => !begun(stage)).map(([key]) => key);
}
export const maxOf = (points, scored = null) => PARTS.reduce((n, [key, , of]) => n + (!scored || scored.includes(key) ? of * points[key] : 0), 0);
// what is decided and so is not picked any more; pairs = the games with the teams known by now
export function factsOf(t, truth, rows, pairs) {
  const stage = (s) => t.games.filter((g) => g.stage === s).map((g) => g.no);
  const lost = (s) => rows.filter((r) => stage(s).includes(Number(r.game_no))).map(loserOf);
  const { A, B } = truth.places, facts = { A, B, q: [], s: [], t: null, sf: null, out: [] };
  // the play-off stands on both groups; a winner that is not in the pairs they give (a result typed wrong) is no fact
  const { qw } = bracketRules().view({ A, B, q: truth.semis }, t.teams);
  if (!A || !B || !truth.semis.every((k) => qw.includes(k))) return facts;
  Object.assign(facts, { q: truth.semis, out: lost("QF") });
  const sf = stage("SF").map((no) => pairs.find((p) => p.no === no)).filter((p) => p && p.home).map((p) => [p.home, p.away]);
  if (truth.semis.length < 4 || sf.length < 2 || !truth.semis.every((k) => sf.flat().includes(k))) return facts;
  return { ...facts, sf, s: truth.finalists, t: truth.finalists.length === 2 ? truth.third : null, out: [...facts.out, ...lost("SF")] };
}

// scored: the parts that give points; null = all of them, a bracket filled in before the start
export function scoreOf(b, truth, points, scored = null) {
  const places = ["A", "B"].reduce((n, g) => n + (truth.places[g] ? b[g].filter((k, i) => truth.places[g][i] === k).length : 0), 0);
  const semis = b.q.filter((k) => truth.semis.includes(k)).length;
  const finalists = b.s.filter((k) => truth.finalists.includes(k)).length;
  const champion = truth.champion && b.c === truth.champion ? 1 : 0;
  const third = truth.third && b.t === truth.third ? 1 : 0;
  const parts = [
    { key: "place", label: "Места в группах", hits: places, of: 10, points: places * points.place },
    { key: "semi", label: "Полуфиналисты", hits: semis, of: 4, points: semis * points.semi },
    { key: "final", label: "Финалисты", hits: finalists, of: 2, points: finalists * points.final },
    { key: "champion", label: "Чемпион", hits: champion, of: 1, points: champion * points.champion },
    { key: "third", label: "3-е место", hits: third, of: 1, points: third * points.third },
  ];
  for (const p of parts) if (scored && !scored.includes(p.key)) { p.off = true; p.points = 0; }
  return { total: parts.reduce((s, p) => s + p.points, 0), max: maxOf(points, scored), parts };
}

// the points of a guess of one game; null = not played yet. The winner is who won in the end, overtime and shootout included
export function scorePick(p, r, rules) {
  if (!r) return null;
  if (p.home !== r.home || p.away !== r.away) return 0;
  const winner = p.home_score > p.away_score === r.home_score > r.away_score;
  const exact = p.home_score === r.home_score && p.away_score === r.away_score;
  return rules.vote + (winner ? rules.winner : 0) + (exact ? rules.exact : 0);
}

// ---- the results from Wikipedia -----------------------------------------------------------------------------------------------------
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const PLAYED_MS = 2 * 3600000; // a game of three periods lasts longer: a score before that is a game in progress
// the boxes {{Ice hockey box}} of the top division. A game counts when it started two hours ago, has the scores of three periods and a winner.
// pairs = true: the play-off games that have both teams already, played or not.
export function parseWiki(text, t, nowMs, pairs = false, goalsOf = null) {
  const top = String(text || "").split(/\n==\s*Division I\s*==/)[0];
  const out = [];
  for (const chunk of top.split(/\{\{\s*Ice hockey box/i).slice(1)) {
    const field = (name) => { const m = new RegExp(`\\n\\|[ \\t]*${name}[ \\t]*=([^\\n]*)`).exec(chunk); return m ? m[1].trim() : ""; };
    const code = (v) => { const m = /\{\{ihj(?:-rt)?\|([A-Z]{3})/.exec(v); return m && t.teams[m[1]] ? m[1] : null; };
    const home = code(field("team1")), away = code(field("team2"));
    const s = /(\d{1,2})\s*[–—-]\s*(\d{1,2})/.exec(field("score"));
    const d = /([A-Z][a-z]+) (\d{1,2})\D{1,6}(\d{4})/.exec(field("date").replace(/\[\[[^\]|]*\|/g, ""));
    const c = /(\d{1,2}):(\d{2})\s*([ap])m/i.exec(field("time"));
    if (!home || !away || home === away) continue;
    if (!pairs && (!s || Number(s[1]) === Number(s[2]))) continue;
    if (!pairs && (field("periods").match(/\d+\s*[–—-]\s*\d+/g) || []).length < 3) continue;
    let g = t.games.find((x) => x.stage === "GR" && ((x.home === home && x.away === away) || (x.home === away && x.away === home)));
    // a pair of one group meets again only in the play-off: there the date and the hour tell the game
    if (d && c) {
      const hour = (Number(c[1]) % 12) + (/p/i.test(c[3]) ? 12 : 0);
      const start = Date.UTC(Number(d[3]), MONTHS.indexOf(d[1]), Number(d[2]), hour + 6, Number(c[2]));
      const exact = t.games.find((x) => Date.parse(x.start) === start);
      if (exact && (exact.stage !== "GR" || exact === g)) g = exact;
      else if (g && Math.abs(Date.parse(g.start) - start) > 36 * 3600000) g = null;
    }
    if (pairs) {
      if (g && g.stage !== "GR") out.push({ game_no: g.no, home, away });
      continue;
    }
    if (!g || nowMs < Date.parse(g.start) + PLAYED_MS) continue;
    const swap = g.stage === "GR" && g.home !== home;
    const how = field("score").replace(s[0], "");
    const row = {
      game_no: g.no, home: swap ? away : home, away: swap ? home : away,
      home_score: Number(swap ? s[2] : s[1]), away_score: Number(swap ? s[1] : s[2]),
      ending: /shootout|GWS|\bSO\b/i.test(how) ? "SO" : /overtime|\bOT\b/i.test(how) ? "OT" : "REG",
    };
    // the reader of the goals lives in telegram-center-v44-goals.js
    out.push(goalsOf ? { ...row, goals: goalsOf(row, home, away, field("goals1"), field("goals2")) } : row);
  }
  return out;
}

// ---- invented results, only for the test copy ---------------------------------------------------------------------------------------
export function testResults(t, seed = 1, stage = "all") {
  let x = Math.imul(Number(seed) || 1, 7919) + 17;
  const rnd = () => { x = (x + 0x6d2b79f5) | 0; let v = Math.imul(x ^ (x >>> 15), 1 | x); v = (v + Math.imul(v ^ (v >>> 7), 61 | v)) ^ v; return ((v ^ (v >>> 14)) >>> 0) / 4294967296; };
  const rows = [];
  const play = (no, home, away) => {
    const edge = (t.teams[away].seed - t.teams[home].seed) / 16;
    const win = rnd() < 0.5 + edge, low = Math.floor(rnd() * 4), ot = rnd() < 0.2;
    const high = ot ? low + 1 : low + 1 + Math.floor(rnd() * 4);
    const r = { game_no: no, home, away, home_score: win ? high : low, away_score: win ? low : high, ending: ot ? "OT" : "REG" };
    rows.push(r);
    return r;
  };
  for (const g of t.games.filter((g) => g.stage === "GR")) play(g.no, g.home, g.away);
  if (stage === "groups") return rows;
  const rules = bracketRules(), { A, B } = truthOf(t, rows).places;
  const no = (s) => t.games.filter((g) => g.stage === s).map((g) => g.no);
  play(no("RG")[0], A[4], B[4]);
  const q = rules.quarters(A, B).map((p, i) => winnerOf(play(no("QF")[i], p[0], p[1])));
  const sf = rules.view({ A, B, q }, t.teams).sf.map((p, i) => play(no("SF")[i], p[0], p[1]));
  play(no("BR")[0], loserOf(sf[0]), loserOf(sf[1]));
  play(no("FN")[0], winnerOf(sf[0]), winnerOf(sf[1]));
  return rows;
}
