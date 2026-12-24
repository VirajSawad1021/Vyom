import { dayOf, range, slice, type Span } from "./board.ts";
import { findings, measures, split, worth, type Measure, type Row, type Table } from "./data.ts";
import { daysBetween } from "./engine.ts";

/**
 * Every row of a table is a dot, and the same dots stand in five shapes. A place, a height or a width always
 * means something in the table. Heights and widths are up to 1 from the middle, and x runs to `wide`.
 */
export const SHAPES = ["space", "flow", "spiral", "clusters", "skyline"] as const;
export type Shape = (typeof SHAPES)[number];
export type Only = Record<string, string>;
export type Group = { name: string; only: Only; /** Set when the group is one day. */ day?: string; at: [number, number, number]; r: number; n: number; value: number; lost: number };
export type Axis = { name: string; ticks: { text: string; at: number }[] };
export type Stream = { x0: number; x1: number; a: [number, number]; b: [number, number]; bad: boolean };
export type Scene = {
  shape: Shape; said: string; pos: Float32Array; size: Float32Array; /** 1 for a dot that is in the picture. */ on: Uint8Array; /** Which group a dot is in, or -1. */ of: Int16Array;
  groups: Group[]; /** The group the sentence is about. */ hot: number; box?: { half: [number, number, number]; x: Axis; y?: Axis; z?: Axis };
  flow?: { xs: number[]; into: Float32Array[]; out: Float32Array[]; streams: Stream[]; heads: string[] }; paths: number[][]; labels: { text: string; at: [number, number, number]; group?: number }[];
};
export type Dots = { rows: Row[]; /** How many rows one dot stands for. */ each: number };

const MOST = 2400, OTHERS = "Others", TAU = Math.PI * 2;
export const DAY = "Day of the week";
/** One dot for each row. A long file shows every second row, or every tenth, and still counts them all. */
export function dots(t: Table): Dots { const each = Math.ceil(t.rows.length / MOST); return { each, rows: each === 1 ? t.rows : t.rows.filter((_, i) => i % each === 0) }; }
/** The same "random" number for the same dot every time, so a picture never shuffles by itself. */
const dice = (i: number, k: number) => { let h = Math.imul(i + 1, 374761393) ^ Math.imul(k + 1, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const low = (s: string) => (/^[A-Z][a-z]/.test(s) && !/day$|^\w+ \d{4}$/.test(s) ? s[0].toLowerCase() + s.slice(1) : s);
const pct = (n: number) => `${Math.round(n * 100)}%`, num = (n: number) => n.toLocaleString("en-IN");
const list = (names: string[]) => names.map((n, i) => (i ? low(n) : n)).join(", ");

export const sides = (t: Table) => t.columns.filter((c) => c.kind === "group").map((c) => c.name);
export const lostOf = (t: Table) => measures(t).find((m) => m.how === "share");
export const mainOf = (t: Table) => measures(t).find((m) => m.how === "sum") ?? measures(t).find((m) => m.how === "count")!;
/** Which sides to start with: the two that say the most together, then the rest. What went wrong comes last, as an end. */
export function order(t: Table) {
  const many = new Map(sides(t).map((n) => [n, new Set(t.rows.map((r) => r[n])).size])), size = (n: string) => many.get(n)!, bad = lostOf(t)?.column, few = (n: string) => size(n) <= 12, pair = findings(t).find((f) => f.kind === "lost" && f.view.and)?.view;
  const rank = (n: string) => (n === pair?.by || n === pair?.and ? 0 : n === "Month" ? 4 : n === DAY ? 2 : few(n) ? (size(n) > 7 ? 1.5 : 1) : 5), rest: string[] = [], later: string[] = [];
  // Milk is always dairy: a side that another one already decides adds nothing beside it.
  const same = (a: string, b: string) => new Set(t.rows.map((r) => `${r[a]}\u0000${r[b]}`)).size === Math.max(size(a), size(b));
  for (const n of sides(t).filter((n) => n !== bad).sort((a, b) => rank(a) - rank(b))) (rest.some((x) => same(x, n)) ? later : rest).push(n);
  rest.push(...later);
  // For groups, the side the business named itself with the most to compare, such as the dish.
  const named = (n: string) => !t.columns.find((c) => c.name === n)!.made, own = rest.filter((n) => few(n) && named(n)).sort((a, b) => size(b) - size(a))[0];
  return { rest, end: bad, own, /** The side to colour by when nothing went wrong. */ hue: rest.find((n) => named(n) && size(n) <= 5) ?? "" };
}

/** The names on one side, the biggest first, or in order for days. The smallest share a place called Others. */
function names(t: Table, side: string | undefined, max: number) {
  if (!side) return { all: [""], at: () => 0 };
  const every = split(t, { measure: "count", by: side }).map((p) => p.name), all = every.length > max && side !== DAY ? [...every.slice(0, max - 1), OTHERS] : every, index = new Map(all.map((n, i) => [n, i]));
  return { all, at: (r: Row) => index.get(String(r[side])) ?? all.length - 1 };
}

export function layout(whole: Table, d: Dots, a: { shape: Shape; by: string[]; wide: number; only?: Only; span?: Span | null }): Scene {
  const t = slice(whole, a.span ?? null, a.only), inside = new Set(t.rows), n = d.rows.length, lost = lostOf(whole), main = mainOf(whole), what = whole.what;
  const s: Scene = { shape: a.shape, said: "", pos: new Float32Array(n * 3), size: new Float32Array(n), on: Uint8Array.from(d.rows, (r) => (inside.has(r) ? 1 : 0)), of: new Int16Array(n).fill(-1), groups: [], hot: -1, paths: [], labels: [] };
  if (!t.rows.length) return { ...s, said: `No ${what} match all of that.` };
  const put = (i: number, x: number, y: number, z: number, size: number) => { s.pos[i * 3] = x; s.pos[i * 3 + 1] = y; s.pos[i * 3 + 2] = z; s.size[i] = size; };
  const group = (name: string, only: Only, rows: Row[], at: [number, number, number], r: number, day?: string): number => s.groups.push({ name, only, day, at, r, n: rows.length, value: worth(rows, main), lost: lost ? worth(rows, lost) : 0 }) - 1;
  const seen = d.rows.map((r, i) => [r, i] as const).filter(([, i]) => s.on[i]), [A, B, C] = a.by, few = Math.max(12, t.rows.length * 0.01), base = 0.011;
  const gather = (key: (r: Row) => number) => { const m = new Map<number, Row[]>(); for (const r of t.rows) { const k = key(r), l = m.get(k); if (l) l.push(r); else m.set(k, [r]); } return m; };
  /** How far a group's losses are from the rest, in steps that chance alone would make. Many groups are compared at once, so 4 is asked for. */
  const sure = (g: Group) => { const N = t.rows.length, p = lost ? worth(t.rows, lost) : 0, other = N - g.n; return g.n < few || !other || p <= 0 || p >= 1 ? 0 : (g.lost - (p * N - g.lost * g.n) / other) / Math.sqrt(p * (1 - p) * (1 / g.n + 1 / other)); };
  /** The part where clearly more is lost than elsewhere. Otherwise the biggest part. */
  const pick = (by: number) => {
    const all = lost ? worth(t.rows, lost) : 0, worst = s.groups.map((g, i) => ({ g, i, sure: sure(g) })).filter(({ g, sure }) => sure >= 4 && g.lost > all * 1.5 && g.lost - all > 0.06).sort((x, y) => y.sure - x.sure)[0];
    if (worst) { const rest = (all * t.rows.length - worst.g.lost * worst.g.n) / (t.rows.length - worst.g.n); s.hot = worst.i; s.said = `${worst.g.name}: ${pct(worst.g.lost)} ${low(lost!.name)}. Everywhere else it is ${pct(rest)}.`; return; }
    // "Others" is many small things, so it is never the biggest one.
    const whole = s.groups.filter((g) => Object.keys(g.only).length === by), best = (whole.length ? whole : s.groups).reduce((b, g) => (g.n > b.n ? g : b));
    s.hot = s.groups.indexOf(best);
    s.said = `The biggest group is ${best.name}: ${num(best.n)} of ${num(t.rows.length)} ${what}.`;
  };

  if (a.shape === "space" || a.shape === "skyline") {
    const tall = a.shape === "skyline", fit = Math.min(1, a.wide / 1.25), x = names(t, A, 7), y = names(t, tall ? undefined : B, 6), z = names(t, tall ? B : C, 7), half: [number, number, number] = tall ? [0.82 * fit, 0.56 * fit, 0.62 * fit] : [0.66 * fit, 0.6 * fit, 0.66 * fit];
    const step = [x, y, z].map((v, k) => (half[k] * 2) / v.all.length), key = (r: Row) => x.at(r) * 10000 + y.at(r) * 100 + z.at(r), cells = gather(key), most = Math.max(...[...cells.values()].map((l) => l.length)), found = new Map<number, number>();
    const mid = (k: number): [number, number, number] => [-half[0] + step[0] * (Math.floor(k / 10000) + 0.5), -half[1] + step[1] * (Math.floor(k / 100) % 100 + 0.5), -half[2] + step[2] * (k % 100 + 0.5)];
    const foot = Math.min(step[0], step[2]) * 0.72, high = half[1] * 2, used = new Map<number, number>();
    // Towers are as thin as they can be, so a difference in rows is easy to see as a difference in height.
    let wideBy = 2, brick = Math.min(0.05, foot / 2);
    while (Math.ceil(most / d.each / wideBy ** 2) * brick > high) { wideBy++; brick = Math.min(0.05, foot / wideBy); }
    for (const [k, l] of cells) {
      const c = mid(k), only: Only = {}, said: string[] = [];
      for (const [side, v, i] of [[A, x, Math.floor(k / 10000)], [tall ? undefined : B, y, Math.floor(k / 100) % 100], [tall ? B : C, z, k % 100]] as const) if (side) { said.push(v.all[i]); if (v.all[i] !== OTHERS) only[side] = v.all[i]; }
      const r = Math.min(...step) * 0.47 * Math.cbrt(l.length / most), up = (Math.ceil(l.length / d.each / wideBy ** 2) * brick) / 2;
      found.set(k, group(list(said), only, l, tall ? [c[0], -half[1] + up, c[2]] : c, tall ? Math.max(foot / 2, up) : r));
    }
    for (const [r, i] of seen) {
      const k = key(r), g = found.get(k)!, c = mid(k); s.of[i] = g;
      if (tall) { const j = used.get(k) ?? 0, w = wideBy ** 2; used.set(k, j + 1); put(i, c[0] + ((j % wideBy) - (wideBy - 1) / 2) * brick, -half[1] + (Math.floor(j / w) + 0.5) * brick, c[2] + ((Math.floor(j / wideBy) % wideBy) - (wideBy - 1) / 2) * brick, Math.min(base * 1.25, brick * 0.42)); continue; }
      // Spread evenly through a ball whose size is the number of rows in it.
      const far = s.groups[g].r * Math.cbrt(dice(i, 1)), u = dice(i, 2) * 2 - 1, turn = dice(i, 3) * TAU, side = Math.sqrt(1 - u * u);
      put(i, c[0] + far * side * Math.cos(turn), c[1] + far * u, c[2] + far * side * Math.sin(turn), base);
    }
    const axis = (name: string | undefined, v: typeof x, k: number): Axis | undefined => (name ? { name, ticks: v.all.map((text, i) => ({ text, at: -half[k] + step[k] * (i + 0.5) })) } : undefined);
    s.box = { half, x: axis(A, x, 0)!, y: tall ? undefined : axis(B, y, 1), z: axis(tall ? B : C, z, 2) };
    pick((tall ? [A, B] : [A, B, C]).filter(Boolean).length);
  }

  if (a.shape === "clusters") {
    const x = names(t, A, 10), cells = [...gather(x.at)].map(([k, l]) => ({ k, l, total: Math.max(1e-9, worth(l, main)) })).sort((p, q) => q.total - p.total), all = cells.reduce((p, c) => p + c.total, 0), balls: { k: number; l: Row[]; r: number; x: number; y: number }[] = [];
    // The biggest sits in the middle. Each next one takes the free place nearest to it.
    for (const c of cells) {
      const r = Math.sqrt(c.total / all); let best = { x: 0, y: 0, far: balls.length ? Infinity : 0 };
      for (const p of balls) for (let i = 0; i < 90; i++) {
        const px = p.x + (p.r + r + 0.03) * Math.cos((i / 90) * TAU), py = p.y + (p.r + r + 0.03) * Math.sin((i / 90) * TAU), far = Math.hypot(px / a.wide, py);
        if (far < best.far && balls.every((q) => Math.hypot(q.x - px, q.y - py) >= q.r + r + 0.02)) best = { x: px, y: py, far };
      }
      balls.push({ k: c.k, l: c.l, r, x: best.x, y: best.y });
    }
    const edge = (f: (b: (typeof balls)[number]) => number) => Math.max(...balls.map(f)), l = -edge((b) => b.r - b.x), r = edge((b) => b.x + b.r), lo = -edge((b) => b.r - b.y), hi = edge((b) => b.y + b.r), k = Math.min((a.wide * 1.9) / (r - l), 1.84 / (hi - lo)), home = new Map<number, { g: number; b: (typeof balls)[number] }>();
    for (const b of balls) { b.x = (b.x - (l + r) / 2) * k; b.y = (b.y - (lo + hi) / 2) * k; b.r *= k; const only = x.all[b.k] === OTHERS ? {} : { [A]: x.all[b.k] }, g = group(x.all[b.k], only, b.l, [b.x, b.y, 0], b.r); home.set(b.k, { g, b }); s.labels.push({ text: x.all[b.k], at: [b.x, b.y, 0], group: g }); }
    // A dot's area is what the row was worth, and dearer rows sit nearer the middle.
    const val = (row: Row) => (main.column ? Math.max(0, Number(row[main.column]) || 0) : 1), mine = new Map<number, (readonly [Row, number])[]>();
    for (const e of seen) { const c = x.at(e[0]), m = mine.get(c); if (m) m.push(e); else mine.set(c, [e]); }
    for (const [c, m] of mine) {
      const { g, b } = home.get(c)!; m.sort((p, q) => val(q[0]) - val(p[0]) || p[1] - q[1]);
      const least = (m.reduce((p, e) => p + val(e[0]), 0) || 1) * 0.002, sum = m.reduce((p, e) => p + Math.max(least, val(e[0])), 0); let past = 0;
      m.forEach(([row, i], j) => { const v = Math.max(least, val(row)), far = b.r * 0.95 * Math.sqrt((past + v / 2) / sum); past += v; s.of[i] = g; put(i, b.x + far * Math.cos(j * 2.39996), b.y + far * Math.sin(j * 2.39996), (dice(i, 4) - 0.5) * 0.12, Math.max(0.0045, Math.min(0.03, b.r * 0.62 * Math.sqrt(v / sum)))); });
    }
    const own = s.groups.some((g) => g.only[A]);
    s.hot = s.groups.reduce((p, g, i) => ((!own || g.only[A]) && (g.value > s.groups[p].value || (own && !s.groups[p].only[A])) ? i : p), 0);
    const g = s.groups[s.hot], best = pct(g.value / (worth(t.rows, main) || 1));
    s.said = `${g.name} is the biggest: ${best} of all ${main.how === "count" ? what : low(main.name)}, from ${pct(g.n / t.rows.length)} of the ${what}.`;
  }

  if (a.shape === "spiral") {
    const col = dayOf(whole)!, r0 = range(t);
    if (!r0) return s;
    // A turn is a week, Monday at the top. In a long file one turn is a few weeks.
    const skip = (new Date(r0.from).getUTCDay() + 6) % 7, days = daysBetween(r0.from, r0.to) + 1 + skip, weeks = Math.ceil(days / 7), many = Math.ceil(weeks / 16), turns = Math.ceil(weeks / many), inner = 0.24, pitch = (0.86 - inner) / (turns + 1), fit = Math.min(1, a.wide / 1.08);
    const cell = (r: Row) => { if (!r[col]) return -1; const at = daysBetween(r0.from, String(r[col])) + skip; return Math.floor(Math.floor(at / 7) / many) * 7 + (at % 7); }, cells = gather(cell), most = Math.max(...[...cells].filter(([k]) => k >= 0).map(([, l]) => l.length)) / d.each, gap = Math.sqrt((0.36 * pitch * 0.84) / Math.max(4, most)), cols = Math.max(1, Math.floor(0.36 / gap)), used = new Map<number, number>(), found = new Map<number, number>();
    const spot = (at: number, up: number): [number, number, number] => { const turn = (at / 7) * TAU, far = (inner + pitch * (at / 7) + up) * fit; return [Math.sin(turn) * far, Math.cos(turn) * far, 0]; };
    for (const [k, l] of cells) { if (k < 0) continue; const first = l.reduce((p, r) => (String(r[col]) < p ? String(r[col]) : p), "9"); found.set(k, group(first, {}, l, spot(k + 0.5, pitch * 0.4), Math.max(pitch * 0.5, 0.07) * fit, many === 1 ? first : undefined)); }
    for (const [r, i] of seen) { const k = cell(r); if (k < 0) { s.on[i] = 0; continue; } const j = used.get(k) ?? 0; used.set(k, j + 1); s.of[i] = found.get(k)!; const [x, y] = spot(k + 0.5 + ((j % cols) - (cols - 1) / 2) * (0.8 / cols), pitch * 0.08 + (Math.floor(j / cols) + 0.5) * gap); put(i, x, y, 0, Math.min(base, gap * 0.4) * fit); }
    s.paths.push(Array.from({ length: turns * 28 + 1 }, (_, i) => spot(i / 4, 0)).flat());
    const week = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"], per = week.map((_, w) => { let rows = 0; for (const [k, l] of cells) if (k >= 0 && k % 7 === w) rows += l.length; let on = 0; for (let i = w; i < days; i += 7) if (i >= skip) on++; return on ? rows / on : 0; });
    week.forEach((text, w) => { const turn = ((w + 0.5) / 7) * TAU; s.labels.push({ text, at: [Math.sin(turn) * 0.97 * fit, Math.cos(turn) * 0.97 * fit, 0] }); });
    const best = per.indexOf(Math.max(...per)), all = cells.has(-1) ? t.rows.length - cells.get(-1)!.length : t.rows.length, mean = all / (days - skip);
    s.labels.push({ text: many === 1 ? "One turn is a week" : `One turn is ${many} weeks`, at: [0, 0, 0] });
    s.said = `${week[best]} is your fullest day, with about ${num(Math.round(per[best]))} ${what}. An average day has ${num(Math.round(mean))}.`;
  }

  if (a.shape === "flow") {
    const by = a.by, sets = by.map((b) => names(t, b, 7)), N = t.rows.length, at = sets.map((v) => t.rows.map((r) => v.at(r))), left = -a.wide * 0.88, xs = by.map((_, i) => left + (i / Math.max(1, by.length - 1)) * a.wide * 1.76), tall = 1.6;
    const row = new Map(t.rows.map((r, i) => [r, i])), into: Float32Array[] = [], out: Float32Array[] = [], streams: Stream[] = [];
    let last = new Float32Array(N);
    by.forEach((side, c) => {
      const v = sets[c].all, gap = Math.min(0.09, 0.42 / Math.max(1, v.length - 1)), room = tall - gap * (v.length - 1), size = v.map(() => 0); for (const k of at[c]) size[k]++;
      let y = tall / 2 - 0.04; const top = v.map((_, k) => { const was = y; y -= (size[k] / N) * room + gap; return was; });
      const rows = v.map(() => [] as Row[]); t.rows.forEach((r, i) => rows[at[c][i]].push(r));
      v.forEach((name, k) => { const h = (size[k] / N) * room; group(name, name === OTHERS ? {} : { [side]: name }, rows[k], [xs[c], top[k] - h / 2, 0], h / 2); s.labels.push({ text: name, at: [xs[c], top[k] - h / 2, 0], group: s.groups.length - 1 }); });
      /** Rows stand in a line: by their own place, then by the place they come from or go to. Streams never tangle inside one place. */
      const line = (next: number) => { const l = Array.from({ length: N }, (_, i) => i), y = new Float32Array(N), used = v.map(() => 0); if (at[next]) l.sort((p, q) => at[next][p] - at[next][q] || p - q); for (const i of l) { const k = at[c][i]; y[i] = top[k] - ((used[k]++ + 0.5) / N) * room; } return y; };
      const y0 = line(c - 1), y1 = line(c + 1), pull = (y: Float32Array) => Float32Array.from(d.rows, (r) => { const i = row.get(r); return i === undefined ? 0 : y[i]; });
      into.push(pull(y0)); out.push(pull(y1));
      if (c) {
        const from = last, ends = new Map<number, [number, number, number, number]>(), half = (0.5 / N) * tall;
        for (let i = 0; i < N; i++) { const k = at[c - 1][i] * 100 + at[c][i], e = ends.get(k); if (!e) ends.set(k, [from[i], from[i], y0[i], y0[i]]); else { e[0] = Math.max(e[0], from[i]); e[1] = Math.min(e[1], from[i]); e[2] = Math.max(e[2], y0[i]); e[3] = Math.min(e[3], y0[i]); } }
        for (const [k, e] of ends) streams.push({ x0: xs[c - 1], x1: xs[c], a: [e[0] + half, e[1] - half], b: [e[2] + half, e[3] - half], bad: !!lost && side === lost.column && lost.values!.includes(v[k % 100]) });
      }
      last = y1;
    });
    for (const [, i] of seen) put(i, xs[0], out[0][i], 0, base);
    s.flow = { xs, into, out, streams, heads: by };
    const ways = new Map<string, number>(); t.rows.forEach((_, i) => { const k = sets.map((v, c) => v.all[at[c][i]]).join("\u0000"); ways.set(k, (ways.get(k) ?? 0) + 1); });
    const [way, times] = [...ways].sort((p, q) => q[1] - p[1])[0];
    const all = lost ? worth(t.rows, lost) : 0, bad = s.groups.filter((g) => lost && !(lost.column! in g.only) && Object.keys(g.only).length && sure(g) >= 4).sort((p, q) => sure(q) - sure(p))[0];
    s.said = bad ? `${bad.name} carries ${pct((bad.lost * bad.n) / (all * N))} of everything ${low(lost!.name)}, from ${pct(bad.n / N)} of the ${what}.` : `The most common path is ${list(way.split("\u0000"))}: ${num(times)} of ${num(N)} ${what}.`;
  }
  return s;
}

/** Four colours that stay apart on the dark stage, then grey. */
export const GLOW = ["#4d86ff", "#e27a2a", "#0fa88f", "#d070e0", "#8f9dc0"];
/** Colours by what went wrong, or by any side. A colour stays with its name whatever is filtered out. */
export function paint(t: Table, d: Dots, by: string): { names: string[]; of: Uint8Array } {
  const lost: Measure | undefined = lostOf(t);
  if (!by && lost) return { names: ["All fine", lost.name], of: Uint8Array.from(d.rows, (r) => (lost.values!.includes(String(r[lost.column!])) ? 1 : 0)) };
  if (!by) return { names: [], of: new Uint8Array(d.rows.length) };
  const every = split(t, { measure: "count", by }).sort((a, b) => b.n - a.n).map((p) => p.name), first = every.slice(0, every.length === 5 ? 5 : 4);
  return { names: [...first, ...(every.length > first.length ? [OTHERS] : [])], of: Uint8Array.from(d.rows, (r) => { const i = first.indexOf(String(r[by])); return i < 0 ? 4 : i; }) };
}
