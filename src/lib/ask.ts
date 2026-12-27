import { cross, findings, groupsOf, measures, show, split, worth, type Kind, type Measure, type Part, type Table, type View } from "./data.ts";
import { changes, fits, KINDS, stretch } from "./charts.ts";
import { ahead as coming } from "./ahead.ts";
import { daily, dayOf, length, range, slice, type Span } from "./board.ts";
import { when as named } from "./when.ts";
import { date, weekday } from "./format.ts";
import type { Answer, Step } from "./agent.ts";

const words = (s: string) => s.toLowerCase().replace(/[’']/g, "").split(/[^a-z0-9]+/).filter(Boolean), stem = (w: string) => w.replace(/(?<=[^aeiou])ies$/, "y").replace(/(?<=ch|sh|x|ss)es$/, "").replace(/(?<=[^s])s$/, "");
const low = (s: string) => (/^[A-Z][a-z]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s);
const DAY = "Day of the week", TIME = "Time of day";

const long = (t: Table) => { const s = range(t); return !!s && length(s) >= 28; };
/** The best questions for this table, made from its own columns. */
export function questions(t: Table): string[] {
  const g = groupsOf(t).filter((c) => c.kind === "group" && !c.made), bad = measures(t).find((m) => m.how === "share"), sum = measures(t).find((m) => m.how === "sum"), has = (n: string) => t.columns.some((c) => c.name === n);
  const d = g.filter((c) => c.name !== bad?.column), pair = d.slice(1).find((c) => !t.rows.every((r, _, l) => l.find((x) => x[d[0].name] === r[d[0].name])![c.name] === r[c.name]));
  return ["What stands out?", ...(d[0] ? [`Which ${low(d[0].name)} brings the most ${sum ? low(sum.name) : t.what}?`] : []), ...(bad ? [`When is ${low(/^(yes|y|true)$/i.test(bad.values![0]) ? bad.name : bad.values![0])} most common?`] : []), ...(has(DAY) ? ["Which day is the busiest?"] : []), ...(pair ? [`Compare ${low(d[0].name)} and ${low(pair.name)}`] : []), ...(long(t) ? ["What will next week look like?", "What changed lately?", ...(d[0] ? [`Show ${sum ? low(sum.name) : t.what} by ${low(d[0].name)} as a race`] : [])] : [])];
}
const nice = (n: string) => (/^\d{4}-\d{2}-\d{2}$/.test(n) ? date(n) : n);
/** One plain line about a view. */
export function tell(t: Table, v: View, least = false): string {
  const m = measures(t).find((x) => x.key === v.measure)!, where = Object.values(v.only ?? {}).join(", "), lead = where ? `Within ${where}: ` : "";
  const few = Math.min(12, t.rows.length / 40), line = (p: Part, total: number) => `${show(t, m, p.value)}${m.how === "sum" || m.how === "count" ? ` (${Math.round((p.value / total) * 100)}%)` : ""}`;
  // No verb after the name: "Jackets" and "Friday" would need different ones.
  const top = m.how === "count" ? `${least ? "fewest" : "most"} ${t.what}` : m.how === "sum" ? `${least ? "least" : "most"} ${low(m.name)}` : `${least ? "lowest" : "highest"} ${m.how === "share" ? `share marked ${low(m.name)}` : low(m.name)}`, best = where ? `Within ${where}, ${top}` : `${top[0].toUpperCase()}${top.slice(1)}`;
  const rank = (l: Part[]) => { const big = l.filter((p) => p.n >= few); return [...(big.length ? big : l)].sort((a, b) => (least ? a.value - b.value : b.value - a.value)); };
  if (v.and) { const l = rank(cross(t, { ...v, and: v.and }).cells.flat()); return l[0] ? `${best}: ${l[0].name}, ${show(t, m, l[0].value)}.` : "Nothing matches that."; }
  const parts = split(t, v), l = rank(parts), total = m.how === "sum" || m.how === "count" ? parts.reduce((s, p) => s + p.value, 0) || 1 : 1;
  if (!l[0]) return "Nothing matches that.";
  if (l[1]?.value === l[0].value) { const same = l.filter((p) => p.value === l[0].value); return `${lead}${same.length === l.length ? "Every group is" : `${same.slice(0, 3).map((p) => nice(p.name)).join(" and ")} tie for the ${least ? "lowest" : "highest"}`}${same.length === l.length ? " level for" : ""} ${low(m.name)}: ${line(l[0], total)} each.`; }
  return `${best}: ${nice(l[0].name)}, ${line(l[0], total)}.${l[1] ? ` Next ${l[2] ? "are" : "is"} ${l.slice(1, 3).map((p) => `${nice(p.name)}, ${line(p, total)}`).join("; ")}.` : ""}`;
}

/** Words that ask for a chart. */
const DRAW: [RegExp, Kind][] = [[/\b(pie|donut|doughnut|ring)\b/i, "ring"], [/\b(tree ?map|tiles?)\b/i, "tiles"], [/\b(petals?|rose|radar|polar)\b/i, "petals"], [/\b(river|stream|area chart|area graph)\b/i, "river"], [/\b(bubbles?|scatter)\b/i, "bubbles"], [/\b(waterfall|changed|changes)\b/i, "change"], [/\brac(e|ing)\b/i, "race"], [/\bcalendar\b/i, "calendar"], [/\b(heat ?map|grid)\b/i, "grid"], [/\b(line chart|line graph|day by day)\b/i, "days"], [/\bbars?( chart| graph)?\b/i, "bars"]];

const days = (s: Span) => { const y = (d: string) => `${date(d)} ${d.slice(0, 4)}`; return s.from === s.to ? y(s.from) : s.from.slice(0, 7) === s.to.slice(0, 7) ? `${Number(s.from.slice(8))} to ${y(s.to)}` : `${s.from.slice(0, 4) === s.to.slice(0, 4) ? date(s.from) : y(s.from)} to ${y(s.to)}`; };
/** How an added-up answer ends: ", 1 Nov to 30 Nov." */
const TOTAL = /, \d+ \w+ to \d+ \w+\.$/;
const PLAIN = new Set("how much many what was is were are did do does i we my our the a in on at for of from to and about show me sale sold sell selling total money make made earn earned revenue income business shop order compare vs versus with between".split(" "));

/** Turns a question about any table into an answer, for the days it names. Null means it did not understand. */
export function askData(t: Table, q: string, today = new Date().toLocaleDateString("en-CA")): Answer | null {
  q = q.replace(/\bdays? of (the )?week\b/gi, "weekday").replace(/\btimes? of (the )?day\b/gi, "time");
  const whole = range(t), ahead = /\b(next|tomorrow|forecast|predict\w*|upcoming|expect|chang(e|es|ed))\b/i.test(q), w = whole && !ahead ? named(q, whole, today) : null;
  if (!w || !whole) return answerFor(t, q);
  const rest = words(w.rest), simple = rest.every((x) => PLAIN.has(x) || PLAIN.has(stem(x))), next = questions(t).slice(0, 3), read: Step = { doing: "Read the columns", tool: "describe_data", found: `${t.rows.length.toLocaleString("en-IN")} ${t.what}, ${days(whole)}.` };
  const cuts = w.spans.map((s) => slice(t, s)), empty = w.spans.find((_, i) => !cuts[i].rows.length);
  if (empty) return { steps: [read], say: `There are no ${t.what} for ${days(empty)}. ${t.name} covers ${days(whole)}.`, next };
  if (w.spans.length > 1) {
    const all = measures(t), base = answerFor(t, w.rest), m = (!simple && all.find((x) => x.key === base?.view?.measure)) || (rest.includes("many") ? all.find((x) => x.how === "count")! : all[0]), only = valuesIn(t, w.rest);
    if (!simple && !base) return null;
    const got = w.spans.map((s) => worth(slice(t, s, only).rows, m)), who = Object.values(only).join(", "), [a, b] = got, two = got.length === 2 && a > 0 && m.how !== "share" ? ` That is ${b >= a ? "up" : "down"} ${Math.round(Math.abs(b / a - 1) * 100)}% from the first to the second.` : "";
    return { steps: [read, { doing: "Work out each stretch of days", tool: null, found: `${got.length} compared.` }], say: `${who ? `${who}, ` : ""}${m.name[0][who ? "toLowerCase" : "toUpperCase"]()}${m.name.slice(1)}: ${w.spans.map((s, i) => `${show(t, m, got[i])} for ${days(s)}`).join("; ")}.${two}`, view: { measure: m.key, by: dayOf(t)!, ...(who ? { only } : {}), span: { from: w.spans.map((s) => s.from).sort()[0], to: w.spans.map((s) => s.to).sort().at(-1)! } }, next };
  }
  const cut = cuts[0], got = (simple && !rest.includes("many") ? answerFor(cut, "how much did I make") : null) ?? answerFor(cut, w.rest) ?? (simple ? answerFor(cut, "how many") : null);
  if (!got) return null;
  got.steps.splice(1, 0, { doing: `Keep only ${days(w.spans[0])}`, tool: null, found: `${cut.rows.length.toLocaleString("en-IN")} ${t.what} left.` });
  return { ...got, say: TOTAL.test(got.say) ? got.say.replace(TOTAL, `, ${days(w.spans[0])}.`) : `${got.say} Counting ${days(w.spans[0])} only.`, ...(got.view ? { view: { ...got.view, span: w.spans[0] } } : {}) };
}

/** Names from the data itself that a question holds: a dish, a customer, a day. */
function valuesIn(t: Table, q: string): Record<string, string> {
  const only: Record<string, string> = {}, bad = measures(t).find((m) => m.how === "share"), s = words(q).map(stem);
  for (const c of groupsOf(t).filter((c) => c.kind === "group")) for (const v of new Set(t.rows.map((r) => String(r[c.name])))) {
    const vw = words(v).map(stem);
    if (vw.length && vw.join("").length > 2 && vw.every((x) => s.includes(x)) && !(bad?.column === c.name && bad.values!.includes(v))) only[c.name] = v;
  }
  return only;
}

/** The answer for a whole table, whatever its days. Written rules, not a language model. */
function answerFor(t: Table, q: string): Answer | null {
  const drawn = DRAW.find(([x]) => x.test(q)), ask = drawn ? q.replace(drawn[0], " ").replace(/\b(chart|graph|plot)\b/gi, " ") : q;
  const w = words(ask), s = w.map(stem), has = (...x: string[]) => x.some((y) => w.includes(y) || s.includes(y)), all = measures(t), groups = groupsOf(t), next = (x: string) => questions(t).filter((y) => y !== x).slice(0, 3);
  const steps: Step[] = [{ doing: "Read the columns", tool: "describe_data", found: `${t.rows.length.toLocaleString("en-IN")} ${t.what}, with ${groups.length} ways to split them.` }];
  const only = valuesIn(t, ask), bad = all.find((m) => m.how === "share");
  const used = new Set(Object.values(only).flatMap((v) => words(v).map(stem))), free = s.filter((x) => !used.has(x));
  let by = groups.filter((c) => c.kind === "group" && !(c.name in only) && words(c.name).map(stem).filter((x) => x.length > 2 && !["the", "of", "by"].includes(x)).some((x) => (x === "day" || x === "week" || x === "time" ? false : free.includes(x)))).map((c) => c.name);
  const maybe = (n: string) => { if (groups.some((c) => c.name === n) && !(n in only) && !by.includes(n)) by.push(n); };
  if (has("day", "weekday", "weekend", "busiest", "quietest")) maybe(DAY);
  if (has("time", "hour", "evening", "morning", "afternoon", "night") && !(TIME in only)) maybe(TIME);
  if (has("month")) maybe("Month");
  if (has("when")) { maybe(DAY); maybe(TIME); }
  if (has("who") && !by.length) { const c = groups.find((c) => /customer|client|staff|stylist|seller/i.test(c.name)); if (c) maybe(c.name); }
  const when = groups.find((c) => c.kind === "date");
  if (when && has("trend", "over", "growing", "shrinking", "falling", "week", "daily", "history")) by = [when.name];

  // A slow day is a quiet one. Slow service is a long wait.
  const quiet = has("slow", "slowest", "quiet") && has("day", "weekday", "weekend") && !has("wait", "waiting", "serve", "service", "minute", "delivery", "kitchen");
  const least = quiet || has("least", "lowest", "worst", "fewest", "quietest", "smallest") || free.includes("low");
  const told = (...k: RegExp[]) => all.find((m) => k.some((x) => x.test(m.name)));
  let m: Measure | undefined;
  if (bad && (has("cancel", "canceled", "cancelled", "cancellation", "return", "returned", "lose", "losing", "lost", "miss", "missed", "refund", "waste", "back") || /no.?shows?\b/i.test(q) || bad.values!.some((v) => words(v).some((x) => x.length > 3 && s.includes(stem(x)))))) m = bad;
  else if (has("average", "typical", "each")) m = all.find((x) => x.how === "average" && words(x.column!).some((y) => s.includes(stem(y)))) ?? all.find((x) => x.how === "average");
  else if (quiet || has("many", "number", "busiest", "quietest", "popular", "often", "count", "busy") || (has("most", "least", "fewest") && w.includes(t.what))) m = all.find((x) => x.how === "count");
  else if (has("profit", "earn", "earning", "margin", "profitable")) m = told(/^profit|^earn|^margin/i);
  else if (has("slow", "slowest", "wait", "waiting", "long")) m = told(/minute|hour|time/i);
  // Split by its own column, everything marked is 100%.
  if (m?.how === "share") by = by.filter((n) => n !== m!.column);
  m ??= all.find((x) => x.column && x.how !== "share" && words(x.column).some((y) => y.length > 3 && s.includes(stem(y))));
  const wide = has("stand", "insight", "problem", "wrong", "interesting", "notice", "improve", "pattern", "surprising", "anything", "finding") || /\bhow('s| is| are|s) (my |the |our )?(business|shop|store|cafe|things|it|we)( doing| going)?\W*$|\bhow (am i|are we) doing\b/i.test(q);
  // "How many were cancelled?" wants the number first, then where they come from.
  if (m === bad && m && !by.length && has("many", "much", "number")) {
    const mine = slice(t, null, only).rows, hit = mine.filter((r) => m!.values!.includes(String(r[m!.column!]))), sum = has("much") ? all.find((x) => x.how === "sum") : undefined, who = Object.values(only).join(", "), f = who ? undefined : findings(t).find((x) => x.measure.key === m!.key);
    steps.push({ doing: `Count what is marked ${low(m.name)}`, tool: null, found: `${hit.length.toLocaleString("en-IN")} of ${mine.length.toLocaleString("en-IN")}.` });
    return { steps, say: `${who ? `${who}: ` : ""}${hit.length.toLocaleString("en-IN")} of ${mine.length.toLocaleString("en-IN")} ${t.what} are marked ${low(m.name)}, ${Math.round((hit.length / (mine.length || 1)) * 100)}%.${sum ? ` Together they come to ${show(t, sum, worth(hit, sum))} in ${low(sum.name)}.` : ""}${f ? ` ${f.said}` : ""}`, ...(f ? { view: f.view } : {}), next: next(q) };
  }
  if (wide || (m === bad && !!m && !by.length && !Object.keys(only).length)) {
    const f = findings(t).filter((x) => wide || x.measure.key === m!.key);
    if (f.length) {
      steps.push({ doing: "Compare every group, one by one and in pairs", tool: "find_insights", found: `${f.length} ${f.length === 1 ? "thing stands" : "things stand"} out.` });
      return { steps, say: f.slice(0, 3).map((x) => x.said).join(" "), view: f[0].view, next: next(q) };
    }
    if (wide) return { steps, say: "Nothing stands out clearly. No group is far enough from the rest to be sure it isn't chance.", next: next(q) };
  }
  const ahead = has("forecast", "predict", "prediction", "tomorrow", "expect", "upcoming") || (has("next") && has("week", "days", "month"));
  // "How much did I make?" wants one number, not a split.
  if (!by.length && !Object.keys(only).length && !ahead && !drawn && (has("total", "altogether", "overall") || /\bhow (much|many)\b/i.test(q)) && (m || has("make", "made", "sell", "sold", "sale", "earn", "earned", "money", "revenue", "income"))) {
    const x = m && m.how !== "average" ? m : has("many") ? all.find((y) => y.how === "count")! : m ?? all[0], span = range(t), n = worth(t.rows, x);
    steps.push({ doing: `Add up ${low(x.name)}`, tool: null, found: `${show(t, x, n)}.` });
    return { steps, say: `${x.how === "share" ? `${x.name}: ${show(t, x, n)} of ${t.what}` : `${show(t, x, n)}${x.how === "count" ? ` ${t.what}` : ` in ${low(x.name)}, from ${t.rows.length.toLocaleString("en-IN")} ${t.what}`}`}${span ? `, ${date(span.from)} to ${date(span.to)}` : ""}.`, next: next(q), ...(when ? { view: { measure: x.key, by: when.name } } : {}) };
  }
  // "What sells best?" names no column, but everyone knows what it means.
  const sells = has("sell", "seller", "bestseller", "selling", "sold") || (has("best", "top", "worst") && w.length <= 6);
  if (!m && !by.length && !Object.keys(only).length && !ahead && !drawn && !sells) return null;
  m ??= all[0];
  if (Object.keys(only).length) steps.push({ doing: `Keep only ${Object.values(only).join(" and ")}`, tool: null, found: `${t.rows.filter((r) => Object.entries(only).every(([c, v]) => r[c] === v)).length.toLocaleString("en-IN")} ${t.what} left.` });
  if (ahead) {
    // Only what adds up day by day can be forecast.
    if (m.how !== "sum" && m.how !== "count") m = all.find((x) => x.how === "sum") ?? all.find((x) => x.how === "count")!;
    const span = range(t), got = span && coming(daily(slice(t, null, only), m, span)), name = Object.values(only).join(", ");
    if (!got) return { steps, say: span && length(span) >= 28 ? `The days ${name ? `for ${name} ` : ""}are too uneven to forecast ${low(m.name)}. When I tested it on the last two weeks, I was too far off.` : "I need at least four weeks of dated sales to say what comes next.", next: next(q) };
    const sum = got.days.reduce((s, d) => s + d.value, 0), best = got.days.reduce((a, b) => (b.value > a.value ? b : a));
    steps.push(got.simple === undefined ? { doing: "Test the weekly pattern on the last two weeks", tool: null, found: `Off by ${Math.round(got.miss * 100)}% a day. Repeating last week would be off by ${Math.round(got.repeat * 100)}%.` } : { doing: "Let several ways of forecasting compete on earlier weeks", tool: null, found: `A trained model did best on your past sales. On the last two weeks it was off by ${Math.round(got.miss * 100)}% a day, and the weekly pattern by ${Math.round(got.simple * 100)}%.` });
    return { steps, view: { measure: m.key, by: dayOf(t)!, ...(name ? { only } : {}) }, say: `${name ? `${name}: a` : "A"}bout ${show(t, m, Math.round(sum))} ${m.how === "count" ? "" : `of ${low(m.name)} `}in the seven days after ${date(span.to)}. ${weekday(best.day)} should be the busiest, with about ${show(t, m, Math.round(best.value))}. On the last two weeks this was off by ${Math.round(got.miss * 100)}% a day.`, next: next(q) };
  }
  const own = groups.find((c) => c.kind === "group" && !c.made && c.name !== m!.column)?.name ?? groups[0].name;
  if (drawn?.[1] === "change" && m.how !== "average" && m.how !== "share" && stretch(t)) {
    const cut = slice(t, null, only), view: View = { measure: m.key, by: by.find((n) => n !== dayOf(t)) ?? own, ...(Object.keys(only).length ? { only } : {}), as: "change" };
    if (stretch(cut)) {
      const c = changes(cut, view), up = c.rows[0], down = [...c.rows].filter((r) => r.name !== "Others").sort((a, b) => a.now - a.before - (b.now - b.before))[0], gap = c.now - c.before, line = (r: typeof up) => `${r.name} by ${show(t, m!, Math.abs(r.now - r.before))}`;
      steps.push({ doing: `Compare the last ${c.days} days with the ${c.days} before`, tool: "split_data", found: `${c.rows.length} groups compared.` });
      return { steps, view, say: `Over the last ${c.days} days, ${low(m.name)} went from ${show(t, m, c.before)} to ${show(t, m, c.now)}${c.before ? `, ${gap >= 0 ? "up" : "down"} ${Math.round(Math.abs(gap / c.before) * 100)}%` : ""}.${up.now > up.before ? ` ${line(up)} grew the most.`.replace(/ by (.*) grew the most/, " grew the most, by $1") : ""}${down && down.now < down.before ? ` ${line(down)} fell the most.`.replace(/ by (.*) fell the most/, " fell the most, by $1") : ""}`, next: next(q) };
    }
  }
  if (!by.length && (drawn?.[1] === "calendar" || drawn?.[1] === "days") && when) by = [when.name];
  if (!by.length && drawn?.[1] === "petals" && groups.some((c) => c.name === DAY)) by = [DAY];
  if (drawn && !by.length) by = [own];
  if (!by.length) {
    // Asked about one thing only: compare it with its neighbours.
    const [c, v] = Object.entries(only)[0] ?? [];
    if (c) {
      const mine = t.rows.filter((r) => Object.entries(only).every(([a, b]) => r[a] === b)), own = new Set(mine), rest = t.rows.filter((r) => !own.has(r));
      if (!mine.length) return { steps, say: `There are no ${t.what} like that.`, next: next(q) };
      const a = worth(mine, m), b = worth(rest, m), view: View = { measure: m.key, by: c, only: Object.fromEntries(Object.entries(only).slice(1)) };
      steps.push({ doing: `Work out ${low(m.name)}`, tool: "split_data", found: `${show(t, m, a)} for ${v}.` });
      return { steps, view, say: `${Object.values(only).join(", ")}: ${show(t, m, a)} for ${low(m.name)}. ${m.how === "sum" || m.how === "count" ? `That is ${Math.round((a / (a + b || 1)) * 100)}% of the total.` : `Everything else is ${show(t, m, b)}.`}`, next: next(q) };
    }
    by = [own];
  }
  const view: View = { measure: m.key, by: by[0], ...(by[1] ? { and: by[1] } : {}), ...(Object.keys(only).length ? { only } : {}) }, said = tell(t, view, least);
  steps.push({ doing: `Split ${low(m.name)} by ${by.slice(0, 2).map(low).join(" and ")}`, tool: "split_data", found: by[1] ? "Every combination compared." : `${split(t, view).length} groups compared.` });
  if (!drawn) return { steps, say: said, view, next: next(q) };
  const cut = slice(t, null, only), can = fits(cut, view), name = (k: Kind) => KINDS.find((x) => x.id === k)!.name.toLowerCase();
  if (can.includes(drawn[1])) return { steps, say: said, view: { ...view, as: drawn[1] }, next: next(q) };
  return { steps, say: `${said} A ${name(drawn[1])} chart can't show that fairly, so I drew it as ${name(can[0])}.`, view: { ...view, as: can[0] }, next: next(q) };
}
