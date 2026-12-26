// Live Center v51, the numbers for the SMM: pure functions, no network and no database. A game has a left and a right side, in the order
// it is written everywhere in the app: the NHL as guests — hosts, the tournament as in its schedule. Every score here is left:right.
export function plural(n, one, few, many) {
  const x = Math.abs(n) % 100, y = x % 10;
  return x > 10 && x < 20 ? many : y === 1 ? one : y >= 2 && y <= 4 ? few : many;
}
const pct = (n, total) => (total ? Math.round((100 * n) / total) : 0);
const isHost = (r) => Number(r.host) === 1;

// rows: {side: "l" | "r", host, n, l, r}; l and r are the guessed score or null
export function gameStats(rows, result = null) {
  const part = (list) => {
    const sum = (side) => list.filter((x) => x.side === side).reduce((s, x) => s + Number(x.n), 0);
    const l = sum("l"), r = sum("r"), total = l + r, lp = pct(l, total);
    return { total, l, r, lp, rp: total ? 100 - lp : 0 };
  };
  const all = part(rows), scores = new Map();
  for (const x of rows) if (x.l !== null && x.l !== undefined && x.r !== null && x.r !== undefined) {
    const key = `${x.l}:${x.r}`;
    scores.set(key, (scores.get(key) || 0) + Number(x.n));
  }
  const best = Math.max(0, ...scores.values());
  const out = {
    ...all, fans: part(rows.filter((x) => !isHost(x))), hosts: part(rows.filter(isHost)),
    // several scores may share the first place
    popular: best ? { scores: [...scores].filter(([, n]) => n === best).map(([k]) => k).sort().slice(0, 3), n: best } : null,
    right: null, exact: null,
  };
  if (result) {
    out.right = result.l > result.r ? all.l : all.r;
    out.exact = scores.get(`${result.l}:${result.r}`) || 0;
  }
  return out;
}

// rows: {answer, host, n}; options: [{key, label}]
export function questionStats(options, rows, answer = null) {
  const known = rows.filter((r) => options.some((o) => o.key === r.answer));
  const part = (list) => {
    const total = list.reduce((s, r) => s + Number(r.n), 0);
    const count = (key) => list.filter((r) => r.answer === key).reduce((s, r) => s + Number(r.n), 0);
    const out = options.map((o) => ({ key: o.key, label: o.label, count: count(o.key), pct: pct(count(o.key), total) })).filter((r) => r.count || options.length <= 8);
    return { total, rows: out.sort((a, b) => b.count - a.count), right: answer ? count(answer) : null };
  };
  return { all: part(known), fans: part(known.filter((r) => !isHost(r))), hosts: part(known.filter(isHost)) };
}

// brackets: the kept ones, { c: champion, s: [two finalists], q: [four semi-finalists] }
export function bracketStats(brackets, teams) {
  const top = (listOf) => {
    const n = new Map();
    for (const b of brackets) for (const k of listOf(b)) n.set(k, (n.get(k) || 0) + 1);
    return [...n].map(([code, count]) => ({ code, name: teams[code]?.name || code, count, pct: pct(count, brackets.length) })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "ru"));
  };
  return { total: brackets.length, champion: top((b) => [b.c]), final: top((b) => b.s), semi: top((b) => b.q) };
}

// ---- the words for a post --------------------------------------------------------------------------------------------------------
const votes = (n) => `${n} ${plural(n, "голос", "голоса", "голосов")}`;
const answers = (n) => `${n} ${plural(n, "ответ", "ответа", "ответов")}`;
const ENDING = { OT: " (ОТ)", SO: " (Б)" };
const title = (g) => `${g.left.name} — ${g.right.name}${g.result ? ` ${g.result.l}:${g.result.r}${ENDING[g.result.ending] || ""}` : ""}`;

export function gameText(g, s, exactHosts = []) {
  if (!s.total) return `${title(g)}\nПрогнозов нет.`;
  const side = (who, p) => (p.total ? `${who}: ${g.left.name} ${p.lp}%, ${g.right.name} ${p.rp}% (${votes(p.total)})` : "");
  return [
    title(g), side("Болельщики", s.fans), side("Комментаторы HOH", s.hosts),
    s.popular ? `Популярный счёт: ${s.popular.scores.join(", ")}` : "",
    g.result ? `Победителя угадали ${s.right} из ${s.total}` : "",
    g.result && s.exact ? `Точный счёт угадали: ${s.exact}${exactHosts.length ? `, среди них ${exactHosts.join(", ")}` : ""}` : "",
  ].filter(Boolean).join("\n");
}
export function dayText(list) {
  return list.filter((x) => x.stats.total).map((x) => `${title(x)}\n${x.left.name} ${x.stats.lp}%, ${x.right.name} ${x.stats.rp}% (${votes(x.stats.total)})`).join("\n\n");
}
export function questionText(q, s) {
  const side = (who, p) => (p.total ? `${who}: ${p.rows.filter((r) => r.count).slice(0, 5).map((r) => `${r.label} ${r.pct}%`).join(", ")} (${answers(p.total)})` : "");
  return [
    q.text, s.all.total ? "" : "Ответов пока нет", side("Болельщики", s.fans), side("Комментаторы HOH", s.hosts),
    q.answer_label ? `Верный ответ: ${q.answer_label}. Угадали ${s.all.right} из ${s.all.total}` : "",
  ].filter(Boolean).join("\n");
}
export function bracketsText(name, s, who = "") {
  const row = (label, list) => `${label}: ${list.slice(0, 4).map((r) => `${r.name} ${r.pct}%`).join(", ")}`;
  if (!s.total) return `${name}: сеток пока нет`;
  return [`${name}${who ? `, ${who}` : ""}: ${s.total} ${plural(s.total, "сетка", "сетки", "сеток")}`, row("Чемпион", s.champion), row("В финале", s.final), row("В полуфинале", s.semi)].join("\n");
}
