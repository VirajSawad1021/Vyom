import { dayOf, length, range, type Span } from "./board.ts";
import { measureOf, measures, split, worth, type Kind, type Measure, type Part, type Row, type Table, type View } from "./data.ts";
import { addDays, daysBetween } from "./engine.ts";

/** What each chart needs, and the numbers behind it. A chart is only offered where it can show the numbers fairly. */
export const DAY = "Day of the week", OTHERS = "Others";
export const KINDS: { id: Kind; name: string }[] = [
  { id: "bars", name: "Bars" }, { id: "ring", name: "Ring" }, { id: "tiles", name: "Tiles" }, { id: "petals", name: "Petals" }, { id: "river", name: "River" }, { id: "bubbles", name: "Bubbles" },
  { id: "change", name: "Change" }, { id: "race", name: "Race" }, { id: "days", name: "Days" }, { id: "calendar", name: "Calendar" }, { id: "grid", name: "Grid" },
];
const adds = (m: Measure) => m.how === "sum" || m.how === "count";
/** The stretch that is compared with the one before it. */
export const stretch = (t: Table) => { const s = range(t), n = s ? length(s) : 0; return n >= 56 ? 28 : n >= 28 ? 14 : n >= 14 ? 7 : 0; };

/** The charts that can draw this view, the best one first. */
export function fits(t: Table, v: View): Kind[] {
  const m = measureOf(t, v.measure), span = range(t), days = span ? length(span) : 0;
  if (v.and) return ["grid"];
  if (v.by === dayOf(t)) return days >= 14 && days <= 371 ? ["days", "calendar"] : ["days"];
  const parts = split(t, v), n = parts.length, sum = adds(m) && parts.every((p) => p.value >= 0), list: Kind[] = [];
  if (n < 2) return ["bars"];
  if (v.by === DAY && n > 2) return ["petals", "bars", ...(sum && days >= 21 ? (["race"] as const) : [])];
  if (sum && n <= 5 && v.by !== "Month") list.push("ring");
  if (sum && n > 5 && n <= 16) list.push("tiles");
  list.push("bars");
  if (sum && n > 2 && !list.includes("tiles")) list.push("tiles");
  if (sum && !list.includes("ring")) list.push("ring");
  if (n >= 4 && spread(t, v)) list.push("bubbles");
  if (sum && days >= 21) list.push("river");
  if (adds(m) && stretch(t)) list.push("change");
  if (sum && days >= 21) list.push("race");
  return list;
}

/** The biggest groups, and all the small ones together. */
export function top(t: Table, v: View, max: number) {
  const all = split(t, v).sort((a, b) => b.value - a.value), names = all.length > max ? all.slice(0, max - 1).map((p) => p.name) : all.map((p) => p.name), rest = all.slice(names.length);
  return { names, parts: [...all.slice(0, names.length), ...(rest.length ? [{ name: OTHERS, value: rest.reduce((s, p) => s + p.value, 0), n: rest.reduce((s, p) => s + p.n, 0) }] : [])] as Part[] };
}

export type Tile = Part & { x: number; y: number; w: number; h: number; /** Share marked lost, where the table has such a thing. */ lost: number | null };
/** Boxes whose area is the value, kept as close to square as they will go. */
export function tiles(t: Table, v: View, w: number, h: number, max = 12): Tile[] {
  const { names, parts } = top(t, v, max), lost = measures(t).find((m) => m.how === "share"), list = parts.filter((p) => p.value > 0), total = list.reduce((s, p) => s + p.value, 0), area = list.map((p) => (p.value / total) * w * h), out: Tile[] = [];
  const rows = (n: string) => t.rows.filter((r) => (n === OTHERS ? !names.includes(String(r[v.by])) : r[v.by] === n));
  let x = 0, y = 0, W = w, H = h, i = 0;
  while (i < list.length) {
    const side = Math.min(W, H); let n = 1, best = Infinity;
    const worst = (k: number) => { const s = area.slice(i, i + k).reduce((a, b) => a + b, 0), deep = s / side; return Math.max(...area.slice(i, i + k).map((a) => { const long = a / deep; return Math.max(long / deep, deep / long); })); };
    while (i + n <= list.length) { const now = worst(n); if (now > best) break; best = now; n++; }
    n--;
    const s = area.slice(i, i + n).reduce((a, b) => a + b, 0), deep = s / side; let at = 0;
    for (let k = i; k < i + n; k++) { const long = area[k] / deep; out.push({ ...list[k], lost: lost && lost.column !== v.by ? worth(rows(list[k].name), lost) : null, ...(W >= H ? { x, y: y + at, w: deep, h: long } : { x: x + at, y, w: long, h: deep }) }); at += long; }
    if (W >= H) { x += deep; W -= deep; } else { y += deep; H -= deep; }
    i += n;
  }
  return out;
}

const byDay = (t: Table, span: Span) => { const c = dayOf(t)!, out: Row[][] = Array.from({ length: length(span) }, () => []); for (const r of t.rows) if (r[c]) out[daysBetween(span.from, String(r[c]))]?.push(r); return out; };
const sorter = (names: string[], by: string) => { const at = new Map(names.map((n, i) => [n, i])); return (r: Row) => at.get(String(r[by])) ?? names.length; };

/** How much of each group sells on an average day, over the seven days up to each day. */
export function river(t: Table, v: View, max = 5) {
  const m = measureOf(t, v.measure), { names, parts } = top(t, v, max), span = range(t)!, days = byDay(t, span), key = sorter(names, v.by), each = days.map((l) => { const g = parts.map(() => [] as Row[]); for (const r of l) g[key(r)].push(r); return g.map((x) => worth(x, m)); });
  const run = parts.map((_, k) => { const sums = [0]; each.forEach((d) => sums.push(sums.at(-1)! + d[k])); return sums; }), step = Math.max(1, Math.ceil((days.length - 6) / 90)), at: number[] = [];
  for (let i = days.length - 1; i >= 6; i -= step) at.unshift(i);
  return { names: parts.map((p) => p.name), days: at.map((i) => addDays(span.from, i)), values: parts.map((_, k) => at.map((i) => (run[k][i + 1] - run[k][i - 6]) / 7)) };
}

/** The same number of days now and just before, group by group. */
export function changes(t: Table, v: View, max = 7) {
  const m = measureOf(t, v.measure), n = stretch(t), span = range(t)!, c = dayOf(t)!, from = addDays(span.to, 1 - n), start = addDays(from, -n), groups = new Map<string, [Row[], Row[]]>();
  for (const r of t.rows) { const d = String(r[c]); if (!r[c] || d < start) continue; const k = String(r[v.by]), g = groups.get(k) ?? [[], []]; g[d >= from ? 1 : 0].push(r); groups.set(k, g); }
  const all = [...groups].map(([name, [a, b]]) => ({ name, before: worth(a, m), now: worth(b, m) })), by = (x: { before: number; now: number }) => Math.abs(x.now - x.before), rows = all.sort((a, b) => by(b) - by(a)), kept = rows.slice(0, rows.length > max ? max - 1 : max), rest = rows.slice(kept.length);
  if (rest.length) kept.push({ name: OTHERS, before: rest.reduce((s, x) => s + x.before, 0), now: rest.reduce((s, x) => s + x.now, 0) });
  const own = kept.filter((x) => x.name !== OTHERS).sort((a, b) => b.now - b.before - (a.now - a.before));
  return { days: n, from, before: all.reduce((s, x) => s + x.before, 0), now: all.reduce((s, x) => s + x.now, 0), rows: [...own, ...kept.filter((x) => x.name === OTHERS)] };
}

/** What a bubble's height means: what goes wrong, or what one row is worth. */
export function spread(t: Table, v: View): Measure | null {
  const all = measures(t), lost = all.find((m) => m.how === "share"), main = all.find((m) => m.how === "sum");
  return lost && lost.column !== v.by ? lost : main ? all.find((m) => m.how === "average" && m.column === main.column) ?? null : null;
}
/** Each group by how often it sells, how high it stands, and how much it brings. */
export function bubbles(t: Table, v: View, max = 9) {
  const high = spread(t, v)!, size = measures(t).find((m) => m.how === "sum") ?? measures(t).find((m) => m.how === "count")!, groups = new Map<string, Row[]>();
  for (const r of t.rows) { const k = String(r[v.by]), l = groups.get(k); if (l) l.push(r); else groups.set(k, [r]); }
  const list = [...groups].map(([name, l]) => ({ name, n: l.length, high: worth(l, high), value: worth(l, size) })).sort((a, b) => b.value - a.value);
  return { high, size, list: list.slice(0, max), more: Math.max(0, list.length - max), mean: { n: t.rows.length / list.length, high: worth(t.rows, high) } };
}

/** Totals that add up day by day. */
export function race(t: Table, v: View, max = 7) {
  const m = measureOf(t, v.measure), { names, parts } = top(t, v, max), own = parts.filter((p) => p.name !== OTHERS), span = range(t)!, key = sorter(names, v.by), sums = own.map(() => 0);
  const frames = byDay(t, span).map((l) => { const g = own.map(() => [] as Row[]); for (const r of l) g[key(r)]?.push(r); g.forEach((x, k) => { sums[k] += worth(x, m); }); return [...sums]; });
  return { names: own.map((p) => p.name), from: span.from, frames };
}
