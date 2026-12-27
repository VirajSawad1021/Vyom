import { parseCsv } from "./csv.ts";
import { plural } from "./format.ts";

/**
 * Reads any business's table and looks at it from every side. Nothing here knows what the shop sells:
 * it works out which columns are groups, numbers and dates, and compares the rows by them.
 */
export type Column = { name: string; kind: "group" | "number" | "date"; /** Worked out from a date or time column. */ made?: boolean };
export type Row = Record<string, string | number | null>;
export type Table = { name: string; /** What one row is, in the plural. */ what: string; columns: Column[]; rows: Row[]; /** Columns that only name a row, such as a bill number. */ left: string[]; currency: string; sample?: boolean; /** Set on a part of a table: what the whole of it can measure. */ known?: Measure[] };
export type Measure = { key: string; name: string; how: "count" | "sum" | "average" | "share"; column?: string; values?: string[]; money?: boolean };
export type Kind = "bars" | "ring" | "tiles" | "petals" | "river" | "bubbles" | "change" | "race" | "days" | "calendar" | "grid";
export type View = { measure: string; by: string; and?: string; only?: Record<string, string>; /** Only these days. */ span?: { from: string; to: string }; /** The chart to draw it with. Without one, the best that fits. */ as?: Kind };
export type Part = { name: string; value: number; n: number };
export type Finding = { said: string; view: View; /** The place it is about, against the rest. */ here: Part; rest: Part; measure: Measure; kind: "lost" | "biggest" | "worth" | "thin" | "trend" };

const NONE = "Not given", DAY = "Day of the week", TIME = "Time of day", MONTH = "Month";
const WEEK = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"], TIMES = ["Morning", "Afternoon", "Evening", "Night"];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const BAD = /cancel|return|refund|sent back|no.?show|wast|expir|spoil|void|fail|reject|damag|unpaid|missed|lost/i;
const MAX_ROWS = 50_000;

export const number = (cell: string) => {
  // "500/-" is how prices are often written by hand in Nepal and India. It means exactly 500.
  const s = cell.replace(/\s*\/-(?=\)?$)/, "");
  // "12,50" could be a decimal comma, so it is not guessed at.
  if (/^\D*\d+,\d{1,2}$/.test(s)) return null;
  const t = s.replace(/^\((.*)\)$/, "-$1").replace(/rs\.?|npr|inr|usd|[$₹€£%,\s]/gi, "");
  return /^-?\d+(\.\d+)?$/.test(t) ? Number(t) : null;
};
/** Morning from 5, Afternoon from 12, Evening from 17 and Night from 21, until 5 the next morning. */
const clock = (s: string) => { const m = s.match(/(\d{1,2}):(\d{2})(?::\d{2})?\s*([ap]m)?/i); if (!m) return null; const h = (Number(m[1]) % (m[3] ? 12 : 24)) + (/pm/i.test(m[3] ?? "") ? 12 : 0); return TIMES[h < 5 || h >= 21 ? 3 : h < 12 ? 0 : h < 17 ? 1 : 2]; };
const iso = (y: number, m: number, d: number) => { const t = new Date(Date.UTC(y < 100 ? 2000 + y : y, m - 1, d)); return t.getUTCMonth() === m - 1 && t.getUTCDate() === d ? t.toISOString().slice(0, 10) : null; };
const monthNo = (s: string) => { const n = s.toLowerCase(); return n === "sept" ? 9 : MONTHS.findIndex((m) => m.toLowerCase() === n || m.slice(0, 3).toLowerCase() === n) + 1; };
/** Reads 2027-01-05, 5/1/2027, 5 Jan 2027 and Jan 5, 2027. When a file never shows whether the day or the month comes first, the day does. */
export function dates(cells: string[]) {
  const parts = cells.map((c) => c.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})\b/)), monthFirst = !parts.some((p) => p && Number(p[1]) > 12) && parts.some((p) => p && Number(p[2]) > 12);
  return cells.map((c, i) => {
    const a = c.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/), b = parts[i], w = c.match(/^(\d{1,2})[\s/.-]*([a-z]{3,9})[\s/.,-]*(\d{4}|\d{2})\b/i), named = w ? monthNo(w[2]) : 0, x = c.match(/^([a-z]{3,9})[\s.]+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})\b/i), led = x ? monthNo(x[1]) : 0;
    return a ? iso(+a[1], +a[2], +a[3]) : b ? iso(+b[3], monthFirst ? +b[1] : +b[2], monthFirst ? +b[2] : +b[1]) : named ? iso(+w![3], named, +w![1]) : led ? iso(+x![3], led, +x![2]) : null;
  });
}
const tidy = (s: string) => { const t = s.replace(/[_\s]+/g, " ").trim(); return t ? t[0].toUpperCase() + t.slice(1) : ""; };

const TOTAL = /^(grand\s*|sub\s*-?\s*|net\s*)?totals?\b[\s:]*$/i;
/** Takes off what a till adds round the table: a title above the headings, and totals below the last sale. */
function trimmed(rows: string[][]) {
  const filled = (r: string[]) => r.filter(Boolean).length, sizes = rows.slice(0, 200).map(filled).sort((a, b) => a - b), usual = sizes[Math.floor(sizes.length / 2)] ?? 0;
  // The headings are the first line about as full as the rest, and they are words.
  const at = rows.slice(0, 15).findIndex((r) => filled(r) >= Math.max(2, usual * 0.7) && r.filter((c) => number(c) !== null).length <= filled(r) / 3);
  const out = at > 0 ? rows.slice(at) : rows;
  while (out.length > 3 && filled(out.at(-1)!) < usual && out.at(-1)!.some((c) => TOTAL.test(c))) out.pop();
  return out;
}

/** The rows of a file, whatever separates its columns. */
export function cellsOf(text: string): string[][] {
  // A till often puts its own name and the dates above the headings, so the first lines together show what separates the columns.
  const first = text.split("\n", 12), most = (c: string) => Math.max(...first.map((l) => l.split(c).length));
  return parseCsv(text, [",", ";", "\t"].sort((a, b) => most(b) - most(a))[0]);
}

export function readTable(text: string, name: string, about: Partial<Pick<Table, "what" | "currency" | "sample">> = {}): Table {
  const [head, ...body] = trimmed(cellsOf(text));
  if (!head || head.length < 2) throw new Error("This doesn't look like a table. Save it as CSV with one heading for each column.");
  if (body.length < 2) throw new Error("This file has headings but not enough rows to compare.");
  if (body.length > MAX_ROWS) throw new Error(`This file has more than ${MAX_ROWS.toLocaleString("en-IN")} rows. Export a shorter period and try again.`);
  const names: string[] = [];
  head.forEach((h, i) => { const n = tidy(h) || `Column ${i + 1}`; names.push(names.includes(n) ? `${n} ${i + 1}` : n); });
  const rows: Row[] = body.map(() => ({})), columns: Column[] = [], left: string[] = [];
  let currency = "";
  const add = (c: Column, values: (string | number | null)[]) => { columns.push(c); values.forEach((v, i) => { rows[i][c.name] = v; }); };
  names.forEach((n, i) => {
    const cells = body.map((r) => r[i] ?? ""), full = cells.filter(Boolean), most = full.length * 0.9;
    if (!full.length) return void left.push(n);
    const ds = dates(cells);
    if (ds.filter(Boolean).length >= most) {
      add({ name: n, kind: "date" }, ds);
      if (columns.some((c) => c.name === DAY)) return;
      const seen = new Set(ds.filter(Boolean));
      if (seen.size >= 7) add({ name: DAY, kind: "group", made: true }, ds.map((d) => (d ? WEEK[(new Date(d).getUTCDay() + 6) % 7] : NONE)));
      if (new Set([...seen].map((d) => d!.slice(0, 7))).size > 2) add({ name: MONTH, kind: "group", made: true }, ds.map((d) => (d ? `${MONTHS[+d.slice(5, 7) - 1]} ${d.slice(0, 4)}` : NONE)));
      if (full.filter((c) => /\d:\d\d/.test(c)).length >= most && !columns.some((c) => c.name === TIME)) add({ name: TIME, kind: "group", made: true }, cells.map((c) => clock(c.slice(8)) ?? NONE));
      return;
    }
    if (full.filter((c) => /^\d{1,2}:\d{2}/.test(c)).length >= most) { if (!columns.some((c) => c.name === TIME)) add({ name: TIME, kind: "group", made: true }, cells.map((c) => clock(c) ?? NONE)); return; }
    const different = new Set(full).size, id = /(^|\s)(id|no|number|code|phone|mobile|invoice|ref|barcode)$/i.test(n);
    const ns = cells.map(number);
    // Whole numbers that only ever go up by one, or down by one, count the bills. Adding them up means nothing.
    const run = ns.filter((x) => x !== null), counts = different > 10 && /^(bill|receipt|order|invoice|sale|transaction|ticket|token|serial|sr|sl|s\.? ?n|row|line)\b|^#/i.test(n) && [1, -1].some((d) => run.every((x, j) => Number.isInteger(x) && (!j || x === run[j - 1] || x === run[j - 1] + d)));
    if (counts && full.length === run.length) return void left.push(n);
    if (!id && ns.filter((x) => x !== null).length >= most) { currency ||= full.find((c) => /[$₹€£]|rs/i.test(c))?.match(/[$₹€£]|rs\.?/i)?.[0] ?? ""; return add({ name: n, kind: "number" }, ns); }
    // A column that is different on almost every row names the row. It can't group anything.
    if (different < 2 || different > (id ? full.length / 2 : Math.max(12, full.length / 2))) return void left.push(n);
    add({ name: n, kind: "group" }, cells.map((c) => c || NONE));
  });
  if (!columns.some((c) => c.kind === "group")) throw new Error("There is nothing to compare by in this file. It needs a column that repeats, such as product, customer or date.");
  return { name, what: about.what ?? "rows", columns, rows, left, currency: about.currency ?? (/^rs/i.test(currency) ? "Rs." : currency), sample: about.sample };
}

export const groupsOf = (t: Table) => t.columns.filter((c) => c.kind !== "number");
const each = /price|rate|rating|age$|percent|%|score|minutes|hours|temp|average/i, cash = /amount|price|profit|sales|total|revenue|cost|earn|paid|spent|value/i;
export function measures(t: Table): Measure[] {
  if (t.known) return t.known;
  const list: Measure[] = [];
  for (const c of t.columns.filter((c) => c.kind === "number")) {
    const money = cash.test(c.name) && !!t.currency;
    if (!each.test(c.name)) list.push({ key: `sum:${c.name}`, name: c.name, how: "sum", column: c.name, money });
    list.push({ key: `average:${c.name}`, name: `Average ${c.name.toLowerCase()}`, how: "average", column: c.name, money });
  }
  // Where nothing adds up by name, the first money column does: a price on every booking is what was booked.
  const first = list.some((m) => m.how === "sum") ? null : list.find((m) => m.money);
  if (first) list.push({ ...first, key: `sum:${first.column}`, name: `Total ${first.column!.toLowerCase()}`, how: "sum" });
  const rank = (m: Measure) => (m.how === "sum" ? (/amount|sales|total|revenue/i.test(m.name) ? 0 : 1) : 2);
  list.sort((a, b) => rank(a) - rank(b));
  list.push({ key: "count", name: `Number of ${t.what}`, how: "count" });
  for (const c of t.columns.filter((c) => c.kind === "group" && !c.made)) {
    const n = new Map<string, number>();
    for (const r of t.rows) n.set(String(r[c.name]), (n.get(String(r[c.name])) ?? 0) + 1);
    const all = [...n.keys()].sort((a, b) => n.get(b)! - n.get(a)!), bad = all.filter((v) => BAD.test(v));
    // A column that is itself the question: "Cancelled", answered yes or no.
    const yes = BAD.test(c.name) && all.length <= 3 ? all.filter((v) => /^(yes|y|true)$/i.test(v)) : [];
    if (yes.length && all.length > 1) { list.push({ key: `share:${c.name}`, name: c.name, how: "share", column: c.name, values: yes }); continue; }
    if (bad.length && bad.length < all.length && all.length <= 12) list.push({ key: `share:${c.name}`, name: bad.map((b, i) => (i ? b.toLowerCase() : b)).join(" or "), how: "share", column: c.name, values: bad });
  }
  return list;
}
export const measureOf = (t: Table, key: string) => { const all = measures(t), m = all.find((x) => x.key === key || x.name.toLowerCase() === key.toLowerCase()); if (!m) throw new Error(`There is nothing called "${key}" to measure. Try ${all.map((x) => x.name).join(", ")}.`); return m; };

export function worth(rows: Row[], m: Measure) {
  if (m.how === "count") return rows.length;
  if (m.how === "share") return rows.length ? rows.filter((r) => m.values!.includes(String(r[m.column!]))).length / rows.length : 0;
  let sum = 0, n = 0;
  for (const r of rows) { const v = r[m.column!]; if (typeof v === "number") { sum += v; n++; } }
  return m.how === "sum" ? sum : n ? sum / n : 0;
}
export function show(t: Table, m: Measure, v: number) {
  if (m.how === "share") return `${Math.round(v * 100)}%`;
  const s = (Math.abs(v) >= 100 || Number.isInteger(v) ? Math.round(v) : Math.round(v * 10) / 10).toLocaleString("en-IN");
  return m.money ? `${t.currency}${t.currency.length > 1 ? "\u00a0" : ""}${s}` : s;
}

const order = (by: string) => (by === DAY ? WEEK : by === TIME ? TIMES : null);
const keep = (t: Table, only: Record<string, string> = {}) => { const f = Object.entries(only); return f.length ? t.rows.filter((r) => f.every(([c, v]) => r[c] === v)) : t.rows; };
/** Rows by the value of one column. Long stretches of dates are put into weeks. */
function buckets(t: Table, rows: Row[], by: string) {
  const col = t.columns.find((c) => c.name === by);
  if (!col || col.kind === "number") throw new Error(`"${by}" can't be used to split this. Try ${groupsOf(t).map((c) => c.name).join(", ")}.`);
  const out = new Map<string, Row[]>(), days = col.kind === "date" ? rows.map((r) => r[by]).filter(Boolean).sort() as string[] : [], weekly = days.length > 0 && Date.parse(days.at(-1)!) - Date.parse(days[0]) > 45 * 864e5;
  for (const r of rows) {
    let k = String(r[by] ?? NONE);
    if (weekly && r[by]) { const d = new Date(k); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); k = d.toISOString().slice(0, 10); }
    const l = out.get(k); if (l) l.push(r); else out.set(k, [r]);
  }
  return { out, date: col.kind === "date" };
}
export function split(t: Table, v: View): Part[] {
  const m = measureOf(t, v.measure), { out, date } = buckets(t, keep(t, v.only), v.by), o = order(v.by), parts = [...out].map(([name, l]) => ({ name, value: worth(l, m), n: l.length }));
  const month = (s: string) => { const [a, b] = s.split(" "); return Number(b) * 12 + MONTHS.indexOf(a); };
  return parts.sort((a, b) => (date ? a.name.localeCompare(b.name) : o ? o.indexOf(a.name) - o.indexOf(b.name) : v.by === MONTH ? month(a.name) - month(b.name) : b.value - a.value || b.n - a.n));
}
/** Two dimensions at once. */
export function cross(t: Table, v: View & { and: string }, max = 8) {
  const rows = split(t, v).slice(0, v.by === DAY ? 7 : max), cols = split(t, { ...v, by: v.and }).slice(0, v.and === DAY ? 7 : max);
  const m = measureOf(t, v.measure), { out } = buckets(t, keep(t, v.only), v.by);
  return { rows, cols, cells: rows.map((r) => { const inner = buckets(t, out.get(r.name)!, v.and).out; return cols.map((c) => { const l = inner.get(c.name) ?? []; return { name: `${r.name}, ${lower(c.name)}`, value: worth(l, m), n: l.length }; }); }) };
}

const lower = (s: string) => (/^[A-Z][a-z]/.test(s) && ![...WEEK, ...MONTHS].some((w) => s.startsWith(w)) ? s[0].toLowerCase() + s.slice(1) : s);
const pct = (n: number) => `${Math.round(n * 100)}%`;

/**
 * Compares every group, and every pair of groups, with the rest of the file. Small groups and differences
 * that chance alone could make are left out. It shows what goes together, not what causes it.
 */
export function findings(t: Table, max = 6): Finding[] {
  const all = measures(t), dims = t.columns.filter((c) => c.kind === "group"), N = t.rows.length, few = Math.max(12, N * 0.01), found: (Finding & { score: number; cell?: Set<Row> })[] = [];
  const groups = new Map(dims.map((d) => [d.name, buckets(t, t.rows, d.name).out]));
  const part = (name: string, rows: Row[], m: Measure): Part => ({ name, value: worth(rows, m), n: rows.length });

  // Where things fall through: one column, then two together.
  for (const m of all.filter((m) => m.how === "share")) {
    const total = Math.round(worth(t.rows, m) * N), hit = (l: Row[]) => Math.round(worth(l, m) * l.length);
    const test = (l: Row[], base = total, of = N) => { const a = hit(l), n = l.length, b = base - a, k = of - n, p = base / of; return { rate: a / n, rest: k ? b / k : 0, z: k > 0 && p > 0 && p < 1 ? (a / n - b / k) / Math.sqrt(p * (1 - p) * (1 / n + 1 / k)) : 0 }; };
    const put = (name: string, l: Row[], view: View) => { const r = test(l); found.push({ kind: "lost", measure: m, view, here: part(name, l, m), rest: { name: "Everything else", value: r.rest, n: N - l.length }, cell: new Set(l), score: Math.min(r.z, 12) / 3 + (r.rate - r.rest) * 6, said: `${name}: ${pct(r.rate)} of ${t.what} are marked ${lower(m.name)}. For everything else it is ${pct(r.rest)}.` }); };
    const use = dims.filter((d) => d.name !== m.column), pairs: { a: string; b: string; l: Row[] }[] = [];
    // A pair is news only when it is a clearer sign than any one group. Otherwise it is a slice of that group, picked by chance.
    const single = Math.max(0, ...use.flatMap((d) => [...groups.get(d.name)!.values()].filter((l) => l.length >= few && l.length <= N * 0.8).map((l) => test(l).z)));
    use.forEach((d, i) => use.slice(i + 1).forEach((e) => {
      for (const [a, la] of groups.get(d.name)!) {
        if (la.length < few) continue;
        const inner = buckets(t, la, e.name).out, alone = test(la).rate;
        for (const [b, l] of inner) {
          if (l.length < few) continue;
          const r = test(l), other = test(groups.get(e.name)!.get(b)!).rate;
          if (r.z >= 3 && r.rate - r.rest > 0.08 && r.rate >= 1.1 * Math.max(alone, other) && r.z > single) pairs.push({ a: `${d.name}\u0000${a}`, b: `${e.name}\u0000${b}`, l });
        }
      }
    }));
    pairs.sort((x, y) => test(y.l).z - test(x.l).z);
    for (const { a, b, l } of pairs.slice(0, 1)) { const [d, x] = a.split("\u0000"), [e, y] = b.split("\u0000"); put(`${x}, ${lower(y)}`, l, { measure: m.key, by: d, and: e }); }
    const taken = found.at(-1)?.cell;
    for (const d of use) for (const [v, l] of groups.get(d.name)!) {
      if (l.length < few || l.length > N * 0.8) continue;
      // Already explained by the pair above? Then the wider group is not news.
      const own = taken ? l.filter((r) => !taken.has(r)) : l, pool = taken ? t.rows.filter((r) => !taken.has(r)) : t.rows;
      if (own.length < few) continue;
      const r = test(own, Math.round(worth(pool, m) * pool.length), pool.length);
      if (r.z >= 3 && r.rate - r.rest > 0.06) put(v, l, { measure: m.key, by: d.name });
    }
  }

  const sums = all.filter((m) => m.how === "sum"), main = sums[0] ?? all.find((m) => m.how === "count")!, gain = sums.find((m) => /profit|margin|earn/i.test(m.name) && m !== main);
  const whole = worth(t.rows, main), word = main.how === "count" ? t.what : lower(main.name);
  for (const d of dims) {
    if (all.some((m) => m.how === "share" && m.column === d.name)) continue;
    if (d.name === MONTH) continue;
    const parts = split(t, { measure: main.key, by: d.name }).filter((p) => p.name !== NONE).sort((a, b) => b.value - a.value), top = parts[0], k = parts.length;
    if (!top || whole <= 0) continue;
    if (k >= 20) {
      const s = Math.min(10, Math.ceil(k / 10)), sum = parts.slice(0, s).reduce((x, p) => x + p.value, 0) / whole;
      if (sum > (3 * s) / k) found.push({ kind: "biggest", measure: main, view: { measure: main.key, by: d.name }, here: { name: `Top ${s}`, value: sum * whole, n: parts.slice(0, s).reduce((x, p) => x + p.n, 0) }, rest: { name: `Other ${k - s}`, value: (1 - sum) * whole, n: 0 }, score: 2.4 + sum * 2, said: `${s} of your ${k} ${plural(lower(d.name))} bring ${pct(sum)} of the ${word}.` });
    } else if (k > 2 && top.value / whole > (order(d.name) ? 1.45 : 1.9) / k) found.push({ kind: "biggest", measure: main, view: { measure: main.key, by: d.name }, here: top, rest: { name: "Everything else", value: whole - top.value, n: N - top.n }, score: 1.4 + (top.value / whole) * k * 0.4, said: `${top.name} ${d.made ? "brings" : "makes up"} ${pct(top.value / whole)} of the ${word}, ${top.value > whole / 2 ? "more than everything else together" : `the most of ${k}`}.` });
    // Sells a lot, earns little.
    if (gain && main !== gain) for (const p of parts) {
      const share = p.value / whole, g = worth(groups.get(d.name)!.get(p.name)!, gain) / (worth(t.rows, gain) || 1);
      if (k < 20 && share > 0.12 && g < share * 0.65) found.push({ cell: new Set(groups.get(d.name)!.get(p.name)!), kind: "thin", measure: gain, view: { measure: gain.key, by: d.name }, here: { name: p.name, value: g, n: p.n }, rest: { name: main.name, value: share, n: N }, score: 3.4 + (share - g) * 8, said: `${p.name}: ${pct(share)} of the ${word}, but only ${pct(g)} of the ${lower(gain.name)}.` });
    }
    // Worth more each time.
    const avg = all.find((m) => m.how === "average" && m.column === main.column);
    // Skip columns that already set the price, such as the item itself: a dear item costing more is not news.
    const mean = avg ? worth(t.rows, avg) : 0, off = (l: Row[], c: number) => l.reduce((s, r) => s + (Number(r[avg!.column!]) - c) ** 2, 0);
    const set = avg && k < 20 ? [...groups.get(d.name)!.values()].reduce((s, l) => s + l.length * (worth(l, avg) - mean) ** 2, 0) / (off(t.rows, mean) || 1) : 1;
    if (avg && set < 0.25) for (const p of parts) {
      const l = groups.get(d.name)!.get(p.name)!, own = new Set(l), o = t.rows.filter((r) => !own.has(r)), a = worth(l, avg), b = worth(o, avg);
      const sd = (x: Row[], mean: number) => x.reduce((s, r) => s + (Number(r[avg.column!]) - mean) ** 2, 0) / Math.max(1, x.length - 1) / x.length;
      const z = (a - b) / Math.sqrt(sd(l, a) + sd(o, b) || 1);
      if (p.n >= few * 2 && z > 4 && a > b * 1.25) found.push({ kind: "worth", measure: avg, view: { measure: avg.key, by: d.name }, here: { name: p.name, value: a, n: p.n }, rest: { name: "Everything else", value: b, n: N - p.n }, score: 1.6 + Math.min(2, a / b - 1) + (d.made ? 0.8 : 0), said: `${p.name}: ${show(t, avg, a)} each time on average. Everything else is ${show(t, avg, b)}.` });
    }
  }
  // Growing or shrinking: the same number of days early and late.
  const day = t.columns.find((c) => c.kind === "date");
  if (day) {
    const ds = t.rows.map((r) => r[day.name]).filter(Boolean).sort() as string[], start = Date.parse(ds[0]), span = (Date.parse(ds.at(-1)!) - start) / 864e5 + 1, half = Math.floor(span / 2), at = (r: Row) => (Date.parse(String(r[day.name])) - start) / 864e5;
    if (half >= 7) for (const d of dims.filter((x) => !x.made && groups.get(x.name)!.size < 20)) for (const [v, l] of groups.get(d.name)!) {
      const a = l.filter((r) => at(r) < half).length, b = l.filter((r) => at(r) >= span - half).length, change = a ? b / a - 1 : 0;
      if (a + b >= 40 && Math.abs(b - a) / Math.sqrt(a + b) >= 3 && Math.abs(change) >= 0.25) found.push({ cell: new Set(l), kind: "trend", measure: all.find((m) => m.how === "count")!, view: { measure: "count", by: day.name, only: { [d.name]: v } }, here: { name: "Later half", value: b, n: b }, rest: { name: "Earlier half", value: a, n: a }, score: 2.6 + Math.min(1.5, Math.abs(change)) + (change < 0 ? 0.6 : 0), said: `${v} ${change < 0 ? "fell" : "grew"} by ${pct(Math.abs(change))}, from ${a} ${t.what} in the first half to ${b} in the second.` });
    }
  }
  const seen = new Map<string, number>(), kept: typeof found = [];
  return found.sort((a, b) => b.score - a.score).filter((f) => {
    const n = seen.get(f.kind) ?? 0, same = `${f.kind}:${f.view.by}:${f.view.and ?? ""}:${Object.keys(f.view.only ?? {})}`;
    // Milk is most of dairy: the same rows under another name are not a second finding.
    const again = !!f.cell && kept.some((k) => k.kind === f.kind && k.cell && [...f.cell!].filter((r) => k.cell!.has(r)).length > Math.min(f.cell!.size, k.cell.size) / 2);
    if (n >= 2 || seen.has(same) || again) return false;
    kept.push(f);
    seen.set(f.kind, n + 1); seen.set(same, 1);
    return true;
  }).slice(0, max).map(({ said, view, here, rest, measure, kind }) => ({ said, view, here, rest, measure, kind }));
}
