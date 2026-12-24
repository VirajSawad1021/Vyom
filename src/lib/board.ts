import { measures, worth, type Measure, type Row, type Table } from "./data.ts";
import { addDays, daysBetween } from "./engine.ts";

/** What the dashboard is made of: a slice of the table, its days one by one, and what the next week may bring. */
export type Span = { from: string; to: string };
export type Day = { day: string; value: number; n: number; rows: Row[] };
export type Ahead = { days: { day: string; value: number; low: number; high: number }[]; /** How far off the same method was on the last two weeks, as a share of what was sold. */ miss: number; /** The same, for simply repeating last week. */ repeat: number; /** Set when a trained model won: how far off the pattern of the week was. */ simple?: number };

export const dayOf = (t: Table) => t.columns.find((c) => c.kind === "date")?.name;
export function range(t: Table): Span | null {
  const c = dayOf(t);
  if (!c) return null;
  let from = "", to = "";
  for (const r of t.rows) { const d = r[c] as string | null; if (!d) continue; if (!from || d < from) from = d; if (d > to) to = d; }
  return from ? { from, to } : null;
}
export const length = (s: Span) => daysBetween(s.from, s.to) + 1;

/** Part of a table. It keeps the whole table's measures, so a share never vanishes because nothing in this part was cancelled. */
export function slice(t: Table, span: Span | null, only: Record<string, string> = {}, but: (string | undefined)[] = []): Table {
  const c = dayOf(t), f = Object.entries(only).filter(([k]) => !but.includes(k));
  if (!f.length && !(span && c)) return t;
  return { ...t, known: measures(t), rows: t.rows.filter((r) => f.every(([k, v]) => r[k] === v) && (!span || !c || (r[c] !== null && r[c]! >= span.from && r[c]! <= span.to))) };
}

/** Every day in the stretch, the empty ones too. `step` is 7 for weeks. */
export function daily(t: Table, m: Measure, span: Span, step = 1): Day[] {
  const c = dayOf(t)!, days: Day[] = Array.from({ length: Math.ceil(length(span) / step) }, (_, i) => ({ day: addDays(span.from, i * step), value: 0, n: 0, rows: [] })), at = new Map<string, Day>();
  for (let i = 0; i < length(span); i++) at.set(addDays(span.from, i), days[Math.floor(i / step)]);
  for (const r of t.rows) at.get(String(r[c]))?.rows.push(r);
  for (const d of days) { d.value = worth(d.rows, m); d.n = d.rows.length; }
  return days;
}

/** The last stretch against the one just before it, of the same length. Null when the file does not go back that far. */
export function change(t: Table, m: Measure, whole: Span, span: Span): { now: number; before: number; days: number } | null {
  const days = length(span), prior = { from: addDays(span.from, -days), to: addDays(span.from, -1) };
  if (prior.from < whole.from) return null;
  return { now: worth(slice(t, span).rows, m), before: worth(slice(t, prior).rows, m), days };
}

const WEEKS = 6, HOLD = 14;
/** The same weekday in the weeks before, newer weeks counting more. */
function guess(past: number[], step: number) {
  let sum = 0, weight = 0;
  for (let k = 1; k <= WEEKS; k++) { const i = past.length + step - 7 * k; if (i < 0) break; if (i >= past.length) continue; const w = 0.8 ** k; sum += past[i] * w; weight += w; }
  return weight ? sum / weight : 0;
}
/**
 * The next seven days, from the pattern of the week. It is tried first on the last two weeks, which it is not shown,
 * and says how far off it was. Under four weeks, or when it was far off, there is no forecast.
 */
export function forecast(days: Day[]): Ahead | null {
  const v = days.map((d) => d.value), start = v.length - HOLD;
  if (v.length < 28) return null;
  const off: number[] = [];
  let real = 0, wrong = 0, lazy = 0;
  for (let i = start; i < v.length; i++) {
    const cut = i - ((i - start) % 7), g = guess(v.slice(0, cut), i - cut);
    off.push(v[i] - g); real += v[i]; wrong += Math.abs(v[i] - g); lazy += Math.abs(v[i] - v[i - 7]);
  }
  if (real <= 0 || wrong / real > 0.5) return null;
  // Four days in five should land inside this.
  const wide = 1.28 * Math.sqrt(off.reduce((s, x) => s + x * x, 0) / off.length);
  return { miss: wrong / real, repeat: lazy / real, days: Array.from({ length: 7 }, (_, i) => { const value = guess(v, i); return { day: addDays(days.at(-1)!.day, i + 1), value, low: value ? Math.max(0, value - wide) : 0, high: value ? value + wide : 0 }; }) };
}
