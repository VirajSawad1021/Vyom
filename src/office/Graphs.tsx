"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { bubbles, changes, DAY, fits, KINDS, OTHERS, race, river, tiles, top } from "@/lib/charts";
import { daily, range, slice, type Span } from "@/lib/board";
import { measureOf, measures, show, split, type Kind, type Table, type View } from "@/lib/data";
import { addDays } from "@/lib/engine";
import { date, day3 } from "@/lib/format";
import { SplitChart } from "./Chart";
import { Daily, HUES, REST } from "./Daily";
import { cx } from "./ui";

type Props = { table: Table; view: View; pick?: (value: string, by: string) => void; pickDay?: (s: Span) => void; mark?: string; small?: boolean; big?: boolean };
const low = (s: string) => (/^[A-Z][a-z]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s), pct = (n: number) => `${Math.round(n * 100)}%`, TAU = Math.PI * 2;
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches, soft = (t: number) => 1 - (1 - t) ** 4;
const hue = (i: number, name: string) => (name === OTHERS ? REST : HUES[i] ?? REST);

/** Numbers that glide to their new values, so a chart grows in and then reshapes instead of jumping. It waits until it is on screen. */
function useGlide(to: number[], from?: (i: number) => number) {
  const box = useRef<HTMLDivElement>(null), at = useRef<number[] | null>(null), key = to.map((n) => n.toFixed(4)).join(), [now, setNow] = useState<number[] | null>(null), [seen, setSeen] = useState(false), first = useRef(from);
  useEffect(() => { first.current = from; });
  useEffect(() => { const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setSeen(true); io.disconnect(); } }, { threshold: 0.2 }); io.observe(box.current!); return () => io.disconnect(); }, []);
  useEffect(() => {
    if (!seen) return;
    const end = key ? key.split(",").map(Number) : [], start = at.current?.length === end.length ? at.current : null, t0 = performance.now(); let raf = 0;
    const step = (t: number) => { const k = calm() ? 1 : soft(Math.min(1, Math.max(0, (t - t0) / (start ? 700 : 1000)))); const next = end.map((v, i) => { const a = start ? start[i] : (first.current?.(i) ?? 0); return a + (v - a) * k; }); at.current = next; setNow(next); if (k < 1) raf = requestAnimationFrame(step); };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [key, seen]);
  return { box, now: now?.length === to.length ? now : to.map((_, i) => from?.(i) ?? 0) };
}
function useWide(box: React.RefObject<HTMLDivElement | null>, start = 480) {
  const [w, setW] = useState(start);
  useEffect(() => { const ro = new ResizeObserver(([e]) => setW(Math.max(200, Math.round(e.contentRect.width)))); ro.observe(box.current!); return () => ro.disconnect(); }, [box]);
  return w;
}
/** The line under a chart that says what is under the pointer, or how to read it. */
const Read = ({ children }: { children: React.ReactNode }) => <p className="num mt-2.5 min-h-5 text-[14px] leading-[20px] text-dim">{children}</p>;
const Strong = ({ children }: { children: React.ReactNode }) => <b className="font-semibold text-ink">{children}</b>;
/** Lets a shape be pressed by mouse or keyboard when it stands for something that can be looked into. */
const press = (go: (() => void) | undefined, label: string) => (go ? { role: "button", tabIndex: 0, "aria-label": label, onClick: go, onKeyDown: (e: React.KeyboardEvent) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); go(); } }, style: { cursor: "pointer" } } : {});

const arc = (r0: number, r1: number, a: number, b: number) => {
  const p = (r: number, t: number) => `${(Math.sin(t) * r).toFixed(2)} ${(-Math.cos(t) * r).toFixed(2)}`, big = b - a > Math.PI ? 1 : 0, e = Math.min(b, a + TAU - 0.0001);
  return `M${p(r1, a)}A${r1} ${r1} 0 ${big} 1 ${p(r1, e)}L${p(r0, e)}A${r0} ${r0} 0 ${big} 0 ${p(r0, a)}Z`;
};

function Ring({ table, view, pick, mark, small, big }: Props) {
  const m = measureOf(table, view.measure), { parts } = useMemo(() => top(table, view, 5), [table, view]), sum = parts.reduce((s, p) => s + p.value, 0) || 1, { box, now } = useGlide(parts.map((p) => p.value / sum)), [over, setOver] = useState(-1);
  const at = over >= 0 ? over : parts.findIndex((p) => p.name === mark), focus = parts[at], size = small ? 132 : big ? 270 : 188, turns = now.map((_, i) => now.slice(0, i).reduce((x, y) => x + Math.max(0, y), 0));
  return (
    <div ref={box} className={cx("flex flex-wrap items-center gap-y-4", small ? "gap-x-4" : "gap-x-7")} onPointerLeave={() => setOver(-1)}>
      <svg width={size} height={size} viewBox="-100 -100 200 200" role="img" aria-label={`${m.name} by ${low(view.by)}: ${parts.map((p) => `${p.name} ${pct(p.value / sum)}`).join(", ")}.`} className="shrink-0">
        {parts.map((p, i) => { const a = turns[i] * TAU, b = (turns[i] + Math.max(0, now[i])) * TAU, gap = parts.length > 1 && b - a > 0.06 ? 0.018 : 0, on = at === i; return <path key={p.name} d={arc(on ? 60 : 63, on ? 98 : 93, a + gap, Math.max(a + gap + 0.001, b - gap))} fill={hue(i, p.name)} opacity={at >= 0 && !on ? 0.35 : 1} className="transition-opacity duration-200" onPointerEnter={() => setOver(i)} onClick={() => p.name !== OTHERS && pick?.(p.name, view.by)} style={{ cursor: pick && p.name !== OTHERS ? "pointer" : undefined }} />; })}
        <text textAnchor="middle" y={-2} className="num fill-ink font-semibold" fontSize={small ? 33 : 30}>{pct((focus ?? parts[0]).value / sum)}</text>
        <text textAnchor="middle" y={19} className="fill-dim" fontSize={small ? 17 : 13.5}>{((n) => (n.length > 14 ? `${n.slice(0, 13)}…` : n))((focus ?? parts[0]).name)}</text>
      </svg>
      <ul className={cx("flex-1", small ? "min-w-[190px]" : "min-w-[150px]", big && "max-w-[440px]")}>{parts.map((p, i) => <li key={p.name}><button type="button" disabled={!pick || p.name === OTHERS} onPointerEnter={() => setOver(i)} onClick={() => pick?.(p.name, view.by)} className={cx("num flex min-h-9 w-full items-center gap-2.5 rounded-[8px] px-2 text-left text-[15px] disabled:cursor-default", at === i && "bg-wash")}><i className="h-3 w-3 shrink-0 rounded-[4px]" style={{ background: hue(i, p.name) }} /><span className="min-w-0 flex-1 truncate font-medium">{p.name}</span><span className="font-semibold">{show(table, m, p.value)}</span></button></li>)}</ul>
    </div>
  );
}

function Tiles({ table, view, pick, mark, small }: Props) {
  const wrap = useRef<HTMLDivElement>(null), w = useWide(wrap), h = small ? 190 : Math.round(Math.min(300, Math.max(230, w * 0.5))), m = measureOf(table, view.measure), list = useMemo(() => tiles(table, view, w, h, small ? 8 : 12), [table, view, w, h, small]);
  const lost = measures(table).find((x) => x.how === "share"), { box, now } = useGlide(list.flatMap((x) => [x.x, x.y, x.w, x.h]), (i) => { const x = list[Math.floor(i / 4)]; return [x.x + x.w / 2, x.y + x.h / 2, 0, 0][i % 4]; }), [over, setOver] = useState(""), sum = list.reduce((s, x) => s + x.value, 0) || 1;
  const rates = list.flatMap((x) => (x.lost === null ? [] : [x.lost])), hi = Math.max(...rates, 0), lo = Math.min(...rates, hi), heat = hi - lo > 0.02, best = list.find((x) => x.name === (over || mark));
  return (
    <div ref={wrap}><div ref={box} className="relative" style={{ height: h }} role="group" aria-label={`${m.name} by ${low(view.by)}`} onPointerLeave={() => setOver("")}>
      {list.map((x, i) => {
        const [l, t, a, b] = now.slice(i * 4, i * 4 + 4), k = heat && x.lost !== null ? (x.lost - lo) / (hi - lo) : 0, fill = heat ? `color-mix(in oklab, #b8500f ${Math.round(k * 100)}%, #ffe9d6)` : `color-mix(in oklab, #1d4fe0 ${Math.round(100 - (i / Math.max(1, list.length - 1)) * 72)}%, #e3ecff)`, dark = heat ? k > 0.58 : i / Math.max(1, list.length - 1) < 0.5;
        return <button key={x.name} type="button" disabled={!pick || x.name === OTHERS} aria-label={`${x.name}: ${show(table, m, x.value)}, ${pct(x.value / sum)}${heat ? `, ${pct(x.lost!)} ${low(lost!.name)}` : ""}`} onPointerEnter={() => setOver(x.name)} onFocus={() => setOver(x.name)} onClick={() => pick?.(x.name, view.by)} className={cx("absolute overflow-hidden rounded-[10px] text-left transition-[box-shadow,opacity] duration-200 disabled:cursor-default", dark ? "text-white" : "text-ink", best && best.name !== x.name && "opacity-60", best?.name === x.name && "shadow-[inset_0_0_0_2px_var(--color-ink)]")} style={{ left: l + 1.5, top: t + 1.5, width: Math.max(0, a - 3), height: Math.max(0, b - 3), background: fill }}>
          {x.w > 58 && x.h > 34 && <span className="absolute inset-x-3 top-2 block"><span className={cx("block truncate font-semibold", x.w > 130 && x.h > 80 ? "text-[17px] leading-[23px]" : "text-[13px] leading-[18px]")}>{x.name}</span>{x.h > 56 && <span className={cx("num block truncate", x.w > 130 && x.h > 80 ? "text-[15px]" : "text-[13px]")}>{pct(x.value / sum)}</span>}</span>}
        </button>;
      })}
    </div><Read>{best ? <><Strong>{best.name}</Strong>: {show(table, m, best.value)}{heat && <>, {pct(best.lost!)} {low(lost!.name)}</>}</> : heat ? <>Bigger is more {m.how === "count" ? table.what : low(m.name)}. Darker is more {low(lost!.name)}.</> : <>Bigger is more {m.how === "count" ? table.what : low(m.name)}.</>}</Read></div>
  );
}

function Petals({ table, view, pick, mark, small }: Props) {
  const m = measureOf(table, view.measure), parts = split(table, view), peak = Math.max(...parts.map((p) => p.value), 1e-9), { box, now } = useGlide(parts.map((p) => Math.sqrt(Math.max(0, p.value) / peak))), [over, setOver] = useState(-1), best = parts.reduce((b, p, i) => (p.value > parts[b].value ? i : b), 0);
  const at = over >= 0 ? over : parts.findIndex((p) => p.name === mark), n = parts.length, day = view.by === DAY, focus = parts[at >= 0 ? at : best];
  return (
    <div ref={box} onPointerLeave={() => setOver(-1)}>
      <svg viewBox="-142 -122 284 244" className={cx("mx-auto block w-full", small ? "max-w-[270px]" : "max-w-[350px]")} role="group" aria-label={`${m.name} by ${low(view.by)}: ${parts.map((p) => `${p.name} ${show(table, m, p.value)}`).join(", ")}.`}>
        {[0.5, 1].map((r) => <circle key={r} r={22 + 74 * Math.sqrt(r)} fill="none" stroke="var(--color-line)" />)}
        {parts.map((p, i) => { const a = (i / n) * TAU, b = ((i + 1) / n) * TAU, mid = (a + b) / 2, on = at === i || (at < 0 && i === best); return (
          <g key={p.name} {...press(pick && (() => pick(p.name, view.by)), `${p.name}: ${show(table, m, p.value)}`)} onPointerEnter={() => setOver(i)}>
            <path d={arc(22, 108, a, b)} fill="transparent" />
            <path d={arc(22, 22 + 74 * now[i] + 0.01, a + 0.025, b - 0.025)} fill={on ? HUES[0] : "#9db3e6"} className="transition-[fill] duration-200" />
            <text x={Math.sin(mid) * 111} y={-Math.cos(mid) * 109 + 4} textAnchor={Math.abs(Math.sin(mid)) < 0.35 ? "middle" : Math.sin(mid) > 0 ? "start" : "end"} fontSize={small ? 14 : 12} className={cx(on ? "fill-ink font-semibold" : "fill-dim")}>{day ? p.name.slice(0, 3) : p.name.slice(0, 11)}</text>
          </g>); })}
      </svg>
      <div className="text-center"><Read><Strong>{focus.name}</Strong>: {show(table, m, focus.value)}{m.how === "sum" || m.how === "count" ? <>, {pct(focus.value / (parts.reduce((s, p) => s + p.value, 0) || 1))} of the week</> : null}</Read></div>
    </div>
  );
}

function River({ table, view, small }: Props) {
  const wrap = useRef<HTMLDivElement>(null), w = useWide(wrap, 900), h = small ? 170 : 250, m = measureOf(table, view.measure), r = useMemo(() => river(table, view), [table, view]), n = r.days.length, [at, setAt] = useState<number | null>(null);
  const { box, now } = useGlide(r.values.flat()), val = (k: number, i: number) => now[k * n + i] ?? 0, total = (i: number) => r.names.reduce((s, _, k) => s + val(k, i), 0), peak = Math.max(...r.days.map((_, i) => r.values.reduce((s, v) => s + v[i], 0)), 1e-9), sx = (i: number) => (n > 1 ? (i / (n - 1)) * w : w / 2), sy = (v: number) => (v / peak) * (h - 26);
  // The river is drawn around its own middle, so its width is the total and each stream's width is its share.
  const edge = (k: number, i: number) => (h - 24) / 2 - sy(total(i)) / 2 + sy(r.names.slice(0, k).reduce((s, _, j) => s + val(j, i), 0));
  const curve = (p: [number, number][]) => p.map(([x, y], i) => { if (!i) return `${x.toFixed(1)} ${y.toFixed(1)}`; const mid = (p[i - 1][0] + x) / 2; return `C${mid.toFixed(1)} ${p[i - 1][1].toFixed(1)} ${mid.toFixed(1)} ${y.toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)}`; }).join(""), days = r.days.map((_, i) => i), every = Math.max(1, Math.ceil(n / (w < 460 ? 4 : 8)));
  const here = at === null ? null : r.values.map((v) => v[at]);
  return (
    <div ref={wrap}>
      <div ref={box} className="touch-pan-y" onPointerMove={(e) => { const b = e.currentTarget.getBoundingClientRect(); setAt(Math.max(0, Math.min(n - 1, Math.round(((e.clientX - b.left) / b.width) * (n - 1))))); }} onPointerLeave={() => setAt(null)}>
        <svg width={w} height={h} className="block max-w-full" role="img" aria-label={`${m.name} by ${low(view.by)} on an average day, ${date(r.days[0])} to ${date(r.days.at(-1)!)}. ${r.names.map((x, k) => `${x} from ${show(table, m, Math.round(r.values[k][0]))} to ${show(table, m, Math.round(r.values[k].at(-1)!))}`).join("; ")}.`}>
          {r.names.map((name, k) => <path key={name} fill={hue(k, name)} stroke="#fff" strokeWidth={1.5} d={`M${curve(days.map((i) => [sx(i), edge(k, i)]))}L${curve([...days].reverse().map((i) => [sx(i), edge(k + 1, i)]))}Z`} />)}
          {at !== null && <line x1={sx(at)} x2={sx(at)} y1={0} y2={h - 24} stroke="var(--color-ink)" strokeWidth={1.5} />}
          {days.filter((i) => i % every === 0 && i < n - every / 2).map((i) => <text key={i} x={sx(i)} y={h - 5} textAnchor={i ? "middle" : "start"} fontSize={12} className="fill-dim">{date(r.days[i])}</text>)}
        </svg>
      </div>
      <div className="num mt-2.5 flex flex-wrap items-baseline gap-x-4 gap-y-1 text-[14px] leading-[20px]">{r.names.map((name, k) => <span key={name} className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-[3px]" style={{ background: hue(k, name) }} />{name}{here && <Strong>{show(table, m, Math.round(here[k] * 10) / 10)}</Strong>}</span>)}<span className="text-dim">{at === null ? "An average day, over the seven days before it." : `a day, up to ${date(r.days[at])}`}</span></div>
    </div>
  );
}

function Calendar({ table, view, pickDay, small }: Props) {
  const wrap = useRef<HTMLDivElement>(null), w = useWide(wrap), m = measureOf(table, view.measure), list = useMemo(() => daily(table, m, range(table)!), [table, m]), skip = (new Date(list[0].day).getUTCDay() + 6) % 7, weeks = Math.ceil((list.length + skip) / 7), left = 34, cell = Math.min(small ? 64 : 170, (w - left) / weeks), high = Math.min(small ? 24 : 32, Math.max(14, cell)), top = Math.max(...list.map((d) => d.value), 1e-9), [over, setOver] = useState(-1);
  const { box, now } = useGlide(list.map((d) => Math.max(0, d.value) / top)), best = list.reduce((b, d, i) => (d.value > list[b].value ? i : b), 0), focus = list[over >= 0 ? over : best], gap = cell > 14 ? 3 : 1.5;
  return (
    <div ref={wrap}><div ref={box} className="overflow-x-auto" onPointerLeave={() => setOver(-1)}>
      <svg width={left + cell * weeks} height={high * 7 + 20} className="block" role="group" aria-label={`${m.name} for every day. The highest is ${show(table, m, list[best].value)} on ${date(list[best].day)}.`}>
        {["Mon", "", "Wed", "", "Fri", "", "Sun"].map((d, i) => d && <text key={d} x={0} y={i * high + high / 2 + 4} fontSize={12} className="fill-dim">{d}</text>)}
        {list.map((d, i) => { const c = Math.floor((i + skip) / 7), r = (i + skip) % 7, k = now[i], on = over === i || (over < 0 && i === best); return (
          <g key={d.day} {...press(pickDay && (() => pickDay({ from: d.day, to: d.day })), `${day3(d.day)} ${date(d.day)}: ${show(table, m, d.value)}`)} onPointerEnter={() => setOver(i)}>
            <rect x={left + c * cell + gap / 2} y={r * high + gap / 2} width={Math.max(2, cell - gap)} height={high - gap} rx={Math.min(6, cell / 4)} fill={d.n ? `color-mix(in oklab, #1d4fe0 ${Math.round(k * 100)}%, #e6edfd)` : "#f3f5fa"} stroke={on ? "var(--color-ink)" : "none"} strokeWidth={2} />
            {cell >= 26 && high >= 22 && <text x={left + c * cell + cell / 2} y={r * high + high / 2 + 4} textAnchor="middle" fontSize={12} fill={k > 0.55 ? "#fff" : "#4c5873"} pointerEvents="none">{Number(d.day.slice(8))}</text>}
          </g>); })}
        {Array.from({ length: weeks }, (_, c) => ({ c, d: addDays(list[0].day, c * 7 - skip) })).filter(({ c, d }, i, all) => i === 0 || (d.slice(5, 7) !== all[i - 1].d.slice(5, 7) && c * cell > 30)).map(({ c, d }) => <text key={c} x={left + c * cell + 2} y={high * 7 + 15} fontSize={12} className="fill-dim">{date(d).replace(/^\d+ /, "")}</text>)}
      </svg>
    </div><Read>{over < 0 && "Best day: "}<Strong>{day3(focus.day)} {date(focus.day)}</Strong>, {show(table, m, focus.value)}</Read></div>
  );
}

function Bubbles({ table, view, pick, mark, small }: Props) {
  const wrap = useRef<HTMLDivElement>(null), w = useWide(wrap), h = small ? 220 : 290, b = useMemo(() => bubbles(table, view), [table, view]), [over, setOver] = useState(-1);
  const big = small ? 22 : 34, nMax = Math.max(...b.list.map((x) => x.n)) * 1.12, hs = b.list.map((x) => x.high), lo = Math.max(0, Math.min(...hs, b.mean.high) - (Math.max(...hs) - Math.min(...hs)) * 0.25), hi = Math.max(...hs, b.mean.high) + (Math.max(...hs) - lo) * 0.22 + 1e-9, vMax = Math.max(...b.list.map((x) => x.value), 1e-9), L = 14, B = 26, sx = (n: number) => L + big * 0.6 + (n / nMax) * (w - L - big * 1.6), sy = (v: number) => 14 + (1 - (v - lo) / (hi - lo)) * (h - B - 14 - big * 0.6);
  const { box, now } = useGlide(b.list.flatMap((x) => [sx(x.n), sy(x.high), 5 + Math.sqrt(Math.max(0, x.value) / vMax) * (big - 5)]), (i) => [sx(b.mean.n), sy(b.mean.high), 0][i % 3]), at = over >= 0 ? over : b.list.findIndex((x) => x.name === mark), f = b.list[at], ends = b.list.map((x) => ({ x: sx(x.n), y: sy(x.high), r: 5 + Math.sqrt(Math.max(0, x.value) / vMax) * (big - 5) })), loss = b.high.how === "share", what = low(b.high.name);
  // Where two names would sit on top of each other, only the bigger bubble keeps its name until it is pointed at.
  const spots = ends.reduce<({ right: boolean; x0: number; x1: number; y: number } | null)[]>((l, e, i) => { const long = b.list[i].name.length * 7.6, right = e.x + e.r + 8 + long < w, x0 = right ? e.x + e.r + 5 : e.x - e.r - 5 - long, s = { right, x0, x1: x0 + long, y: e.y }; return [...l, l.some((o) => o && Math.abs(o.y - s.y) < 15 && o.x0 < s.x1 && s.x0 < o.x1) ? null : s]; }, []);
  return (
    <div ref={wrap}><div ref={box} onPointerLeave={() => setOver(-1)}>
      <svg width={w} height={h} className="block max-w-full" role="group" aria-label={`Each ${low(view.by)} by how many ${table.what} it has and its ${what}.`}>
        <line x1={L} x2={L} y1={0} y2={h - B} stroke="var(--color-line-2)" /><line x1={L} x2={w} y1={h - B} y2={h - B} stroke="var(--color-line-2)" />
        <line x1={L} x2={w} y1={sy(b.mean.high)} y2={sy(b.mean.high)} stroke="var(--color-line-2)" strokeDasharray="4 5" /><text x={w - 2} y={sy(b.mean.high) - 6} textAnchor="end" fontSize={12} className="fill-dim">average</text>
        <text x={L + 8} y={12} fontSize={12} className="fill-dim">↑ {loss ? `more ${what}` : `higher ${what}`}</text><text x={w - 2} y={h - 7} textAnchor="end" fontSize={12} className="fill-dim">more {table.what} →</text>
        {b.list.map((x, i) => { const [cx0, cy, r] = now.slice(i * 3, i * 3 + 3), warn = loss && x.high > b.mean.high * 1.15; return <g key={x.name} {...press(pick && (() => pick(x.name, view.by)), `${x.name}: ${x.n} ${table.what}, ${show(table, b.high, x.high)} ${what}`)} onPointerEnter={() => setOver(i)}><circle cx={cx0} cy={cy} r={Math.max(0, r)} fill={warn ? HUES[1] : HUES[0]} fillOpacity={at === i ? 0.95 : at >= 0 ? 0.3 : 0.78} stroke="#fff" strokeWidth={1.5} className="transition-[fill-opacity] duration-200" /></g>; })}
        {b.list.map((x, i) => { const [cx0, cy, r] = now.slice(i * 3, i * 3 + 3), right = spots[i]?.right ?? cx0 + r + 8 + x.name.length * 7.6 < w; if (!spots[i] && at !== i) return null; return <text key={x.name} x={right ? cx0 + r + 5 : cx0 - r - 5} y={cy + 4} textAnchor={right ? "start" : "end"} fontSize={12.5} pointerEvents="none" className="fill-ink font-medium" stroke="#fff" strokeWidth={3} paintOrder="stroke" opacity={at >= 0 && at !== i ? 0.35 : 1}>{x.name}</text>; })}
      </svg>
    </div><Read>{f ? <><Strong>{f.name}</Strong>: {f.n} {table.what}, {show(table, b.high, f.high)} {what}, {show(table, b.size, f.value)}</> : <>A bigger bubble brings more {low(b.size.name)}.{b.more ? ` The top ${b.list.length} are shown.` : ""}</>}</Read></div>
  );
}

function Change({ table, view, pick, small }: Props) {
  const m = measureOf(table, view.measure), c = useMemo(() => changes(table, view, small ? 5 : 7), [table, view, small]), top = Math.max(...c.rows.map((r) => Math.abs(r.now - r.before)), 1e-9), { box, now } = useGlide(c.rows.map((r) => (r.now - r.before) / top)), gap = c.now - c.before, sign = (n: number) => (n > 0 ? "+" : n < 0 ? "−" : "");
  return (
    <div ref={box}>
      <p className="num flex flex-wrap items-baseline gap-x-2.5 text-[15px] text-dim"><span>{show(table, m, c.before)}</span><span aria-label="to">→</span><b className="text-[24px] font-semibold leading-[30px] tracking-[-0.016em] text-ink">{show(table, m, c.now)}</b>{c.before > 0 && <b className={cx("font-semibold", gap < 0 ? "text-[#a8480c]" : "text-go")}>{sign(gap)}{pct(Math.abs(gap / c.before))}</b>}</p>
      <ul className="mt-2">{c.rows.map((r, i) => { const d = r.now - r.before, go = pick && r.name !== OTHERS; return <li key={r.name}><button type="button" disabled={!go} onClick={() => pick?.(r.name, view.by)} title={`${show(table, m, r.before)} before, ${show(table, m, r.now)} now`} className="num grid h-10 w-full grid-cols-[minmax(74px,28%)_minmax(0,1fr)_auto] items-center gap-3 rounded-[6px] text-left text-[15px] hover:bg-wash disabled:cursor-default disabled:hover:bg-transparent"><span className="truncate font-medium">{r.name}</span><span className="relative h-6"><i className="absolute inset-y-[-8px] left-1/2 w-px bg-line-2" /><i className="absolute inset-y-0 rounded-[5px]" style={{ background: d < 0 ? HUES[1] : HUES[0], width: `${Math.abs(now[i]) * 50}%`, ...(d < 0 ? { right: "50%" } : { left: "50%" }) }} /></span><span className="min-w-[70px] text-right font-semibold">{sign(d)}{show(table, m, Math.abs(d))}</span></button></li>; })}</ul>
      <Read>Last {c.days} days against the {c.days} before.</Read>
    </div>
  );
}

function Race({ table, view, small }: Props) {
  const m = measureOf(table, view.measure), r = useMemo(() => race(table, view, small ? 5 : 7), [table, view, small]), last = r.frames.length - 1, [at, setAt] = useState<number | null>(null), high = small ? 34 : 40, going = at !== null;
  useEffect(() => {
    if (!going) return;
    const t0 = performance.now(), took = Math.min(12000, Math.max(6000, last * 170)); let raf = 0;
    const step = (t: number) => { const k = (t - t0) / took; if (k >= 1.12) return setAt(null); setAt(Math.min(last, Math.max(0, k * last))); raf = requestAnimationFrame(step); };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [going, last]);
  const x = at ?? last, i = Math.floor(x), v = r.frames[i].map((a, k) => a + ((r.frames[i + 1]?.[k] ?? a) - a) * (x - i)), top = Math.max(...v, 1e-9), rank = v.map((a, k) => v.filter((b, j) => b > a || (b === a && j < k)).length);
  return (
    <div>
      <div className="flex min-h-10 items-center justify-between gap-3"><p className="num text-[20px] font-semibold tracking-[-0.012em]">{date(addDays(r.from, i))}</p><button type="button" onClick={() => setAt(going ? null : 0)} className="flex h-10 items-center gap-2 rounded-full bg-ink px-4 text-[14px] font-semibold text-white transition-transform active:scale-[0.98]"><svg width="12" height="12" viewBox="0 0 12 12" fill="currentColor" aria-hidden>{going ? <path d="M1.500 1.500h9v9h-9z" /> : <path d="M2 1v10l9-5z" />}</svg>{going ? "Stop" : "Start the race"}</button></div>
      <ul className="relative mt-2" style={{ height: r.names.length * high }} aria-label={`${m.name} adding up by ${low(view.by)}: ${r.names.map((n, k) => `${n} ${show(table, m, r.frames[last][k])}`).join(", ")}.`}>{r.names.map((n, k) => <li key={n} aria-hidden className="absolute inset-x-0 grid grid-cols-[minmax(74px,24%)_minmax(0,1fr)] items-center gap-3 text-[15px] transition-transform duration-300 ease-settle" style={{ height: high, transform: `translateY(${rank[k] * high}px)` }}><span className="truncate font-medium">{n}</span><span className="flex min-w-0 items-center gap-2.5"><i className="h-[62%] min-h-6 rounded-[6px]" style={{ width: `calc(${(v[k] / top) * 100}% - ${(v[k] / top) * 92}px)`, background: HUES[k] ?? REST }} /><span className="num shrink-0 font-semibold">{show(table, m, Math.round(v[k]))}</span></span></li>)}</ul>
    </div>
  );
}

const DRAW: Partial<Record<Kind, (p: Props) => React.ReactNode>> = { ring: Ring, tiles: Tiles, petals: Petals, river: River, calendar: Calendar, bubbles: Bubbles, change: Change, race: Race };
/** Draws a view with the chart it asks for, or with the best one for its numbers. */
const NONE: Record<string, string> = {};
export function Graph({ table: whole, view, pick, pickDay, mark, small, max, big }: Props & { max?: number; big?: boolean }) {
  const { table, can } = useMemo(() => { const table = slice(whole, view.span ?? null, view.only ?? NONE); return { table, can: fits(table, view) }; }, [whole, view]), kind = view.as && can.includes(view.as) ? view.as : can[0], Draw = DRAW[kind];
  if (Draw) return <Draw table={table} view={view} pick={pick} pickDay={pickDay} mark={mark} small={small} big={big} />;
  if (kind === "days") return <Daily table={whole} measure={view.measure} only={view.only} span={view.span} small={small} />;
  return <SplitChart table={table} view={view} pick={pick} max={max ?? (small ? 5 : 8)} big={big} mark={mark} />;
}

const SIGN: Record<Kind, React.ReactNode> = {
  bars: <path d="M3 4h11M3 9h7M3 14h9" />, ring: <><circle cx="9" cy="9" r="5.800" /><path d="M9 3.200V9l4.500 3.500" /></>, tiles: <path d="M2.500 3h7v12h-7zM12 3h3.500v5.500H12zM12 11h3.500v4H12z" />, petals: <path d="M9 9V3a4 4 0 0 1 4.500 2.500zM9 9l5.500 1.500A5 5 0 0 1 10 15zM9 9l-4.500 4A5 5 0 0 1 3.500 7z" />,
  river: <path d="M2 6c4-3 6 2 14-1M2 10c4-2 7 2 14 0M2 14c5-2 8 1 14 0" />, bubbles: <><circle cx="6" cy="11" r="3.500" /><circle cx="13" cy="6" r="2.300" /><circle cx="13.500" cy="13" r="1.200" /></>, change: <path d="M9 2.500v13M9 5h5M9 9H4M9 13h3" />, race: <path d="M3 4h8M3 9h12M3 14h5M13 2.500 15 4l-2 1.500" />,
  days: <path d="M3 15V9M7 15V5M11 15V8M15 15V3" />, calendar: <path d="M3 4h12v11H3zM3 8h12M7 4v11M11 4v11" />, grid: <path d="M3 3h12v12H3zM3 9h12M9 3v12" />,
};
/** What a chart is a picture of: "Sales by dish and time". */
export const chartName = (table: Table, view: View) => `${measureOf(table, view.measure).name} by ${low(view.by)}${view.and ? ` and ${low(view.and)}` : ""}`;

/** Small buttons to see the same numbers drawn another way. The group says which chart they belong to. */
export function Ways({ table, view, set, className, title }: { table: Table; view: View; set: (k: Kind) => void; className?: string; /** The chart these buttons draw another way. */ title: string }) {
  const can = useMemo(() => fits(slice(table, view.span ?? null, view.only ?? {}), view), [table, view]), on = view.as && can.includes(view.as) ? view.as : can[0];
  if (can.length < 2) return null;
  // "Draw sales by dish as". A title that already says as, like "Sales as a river", is not given a second one.
  const said = low(title), label = said.includes(" as ") ? `Draw ${said}` : `Draw ${said} as`;
  return <div role="group" aria-label={label} className={cx("scrollless flex max-w-full gap-0.5 overflow-x-auto rounded-full p-0.5", className)}>{can.map((k) => { const name = KINDS.find((x) => x.id === k)!.name; return <button key={k} type="button" title={name} aria-label={name} aria-pressed={k === on} onClick={() => set(k)} className={cx("flex h-9 shrink-0 items-center gap-1.5 rounded-full text-[14px] font-semibold transition-colors", k === on ? "bg-ink pl-2.5 pr-3 text-white" : "w-8 justify-center text-dim sm:w-9 hover:bg-wash hover:text-ink")}><svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.600" strokeLinecap="round" strokeLinejoin="round" aria-hidden>{SIGN[k]}</svg>{k === on && name}</button>; })}</div>;
}
/** A picture with its title and the other ways to draw it. It remembers the way that was picked. */
export function Card({ title, note, first, ...p }: Props & { title: string; note?: string; first?: Kind; max?: number }) {
  const [as, setAs] = useState(first), view = { ...p.view, as };
  return <div className="h-full min-w-0 rounded-[20px] bg-white p-4 shadow-[0_0_0_1px_var(--color-line)] md:p-5"><div className="mb-3 flex min-h-10 flex-wrap items-center justify-between gap-x-3 gap-y-1"><h3 className="text-[16px] font-semibold">{title}{note && <span className="block text-[14px] font-normal leading-[20px] text-dim">{note}</span>}</h3><Ways table={p.table} view={view} set={setAs} title={title} /></div><Graph {...p} view={view} /></div>;
}
