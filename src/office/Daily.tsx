"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { ahead as coming, learn, learned, watch } from "@/lib/ahead";
import { daily, length, range, slice, type Span } from "@/lib/board";
import { measureOf, show, split, worth, type Table } from "@/lib/data";
import { date, day3 } from "@/lib/format";
import { cx } from "./ui";

/** Four colours that stay apart for colour-blind eyes, checked together, then grey for the rest. */
export const HUES = ["#1d4fe0", "#e8833a", "#12a594", "#b14fc5"], REST = "#a9b3c7";
const clean = (top: number) => { const p = 10 ** Math.floor(Math.log10(top || 1)); return [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].map((k) => k * p).find((x) => x >= top)!; };
const brief = (n: number) => (n >= 1e7 ? `${+(n / 1e7).toFixed(1)}Cr` : n >= 1e5 ? `${+(n / 1e5).toFixed(1)}L` : n >= 1e4 ? `${+(n / 1e3).toFixed(1)}k` : n.toLocaleString("en-IN", { maximumFractionDigits: 2 }));

/** One bar a day, in up to five colours, with the week that may come next. Drag across it to look at just those days. */
export function Daily({ table, measure, only, span, color, pick, small }: { table: Table; measure: string; only?: Record<string, string>; span?: Span | null; /** Colour each bar by this column. */ color?: string; pick?: (s: Span) => void; small?: boolean }) {
  const [at, setAt] = useState<number | null>(null), [drag, setDrag] = useState<[number, number] | null>(null), plot = useRef<HTMLDivElement>(null);
  const m = measureOf(table, measure), adds = m.how === "sum" || m.how === "count", version = useSyncExternalStore(watch, learned, () => 0);
  const { bars, ahead, names, step } = useMemo(() => {
    const whole = range(table)!, on = span ?? whole, step = length(on) > 120 ? 7 : 1, cut = slice(table, null, only), bars = daily(cut, m, on, step);
    const ahead = adds && step === 1 && on.to === whole.to ? coming(daily(cut, m, whole), version) : null;
    // Colours belong to the names in the whole table, so a filter never repaints them.
    const names = color && adds ? split(table, { measure, by: color }).sort((a, b) => b.value - a.value).map((p) => p.name) : [];
    return { bars, ahead, names, step };
  }, [table, m, measure, only, span, color, adds, version]);
  // The simple forecast shows at once. A trained one takes its place if it wins.
  useEffect(() => { void learn(); }, [ahead]);
  const first = names.slice(0, names.length === 5 ? 5 : 4), hue = (i: number) => HUES[i] ?? REST, other = names.length > first.length;
  const parts = (rows: (typeof bars)[number]["rows"]) => (color && first.length ? [...first.map((name, i) => ({ name, hue: hue(i), value: worth(rows.filter((r) => r[color] === name), m) })), ...(other ? [{ name: "Others", hue: REST, value: worth(rows.filter((r) => !first.includes(String(r[color]))), m) }] : [])] : []);
  const next = ahead?.days ?? [], n = bars.length + next.length, top = clean(m.how === "share" ? Math.min(1, Math.max(0.01, ...bars.map((b) => b.value))) : Math.max(1e-9, ...bars.map((b) => b.value), ...next.map((d) => d.high)));
  const every = Math.max(1, Math.ceil(n / (small ? 4 : 8))), h = (v: number) => `${(Math.max(0, v) / top) * 100}%`, tick = (v: number) => (m.how === "share" ? `${Math.round(v * 100)}%` : brief(v));
  const index = (e: React.PointerEvent) => { const r = plot.current!.getBoundingClientRect(); return Math.min(n - 1, Math.max(0, Math.floor(((e.clientX - r.left) / r.width) * n))); };
  const lo = drag && Math.min(...drag), hi = drag && Math.max(...drag), bar = at === null ? null : bars[at], then = at === null ? null : next[at - bars.length], label = (d: string) => (step === 7 ? `Week of ${date(d)}` : `${day3(d)} ${date(d)}`);
  const end = () => { if (drag) { const [a, b] = [Math.min(...drag), Math.min(Math.max(...drag), bars.length - 1)]; if (a < bars.length) { const to = step === 7 ? (bars[b + 1] ? new Date(Date.parse(bars[b + 1].day) - 864e5).toISOString().slice(0, 10) : (span ?? range(table)!).to) : bars[b].day; pick!({ from: bars[a].day, to }); } } setDrag(null); setAt(null); };
  const peak = bars.reduce((a, b) => (b.value > a.value ? b : a));
  return (
    <figure className="min-w-0">
      {!!first.length && <figcaption className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-[14px] text-dim">{[...first, ...(other ? ["Others"] : [])].map((name, i) => <span key={name} className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-[3px]" style={{ background: name === "Others" ? REST : hue(i) }} />{name}</span>)}</figcaption>}
      <div className="flex gap-2.5">
        <div aria-hidden className={cx("num flex w-9 shrink-0 flex-col justify-between text-right text-[12px] leading-[0px] text-dim", small ? "h-[130px]" : "h-[clamp(190px,30vh,270px)]")}><span>{tick(top)}</span><span>{tick(top / 2)}</span><span>0</span></div>
        <div className="relative min-w-0 flex-1">
          <div ref={plot} role="img" aria-label={`${m.name} by ${step === 7 ? "week" : "day"}, ${date(bars[0].day)} to ${date(bars.at(-1)!.day)}. Highest: ${show(table, m, peak.value)}, ${label(peak.day)}.${ahead ? ` The next seven days may bring about ${show(table, m, Math.round(next.reduce((s, d) => s + d.value, 0)))}.` : ""}`}
            className={cx("relative flex items-end border-b border-line-2", small ? "h-[130px]" : "h-[clamp(190px,30vh,270px)]", pick && "cursor-crosshair touch-pan-y select-none")}
            onPointerMove={(e) => { const i = index(e); setAt(i); if (drag) setDrag([drag[0], i]); }} onPointerLeave={() => { if (!drag) setAt(null); }}
            onPointerDown={(e) => { if (!pick || e.button) return; const i = index(e); setAt(i); if (i < bars.length) { e.currentTarget.setPointerCapture(e.pointerId); setDrag([i, i]); } }} onPointerUp={end} onPointerCancel={() => { setDrag(null); setAt(null); }}>
            <span className="absolute inset-x-0 top-0 border-t border-line" /><span className="absolute inset-x-0 top-1/2 border-t border-line" />
            {drag && <span className="absolute inset-y-0 bg-go/10" style={{ left: `${(lo! / n) * 100}%`, width: `${((hi! - lo! + 1) / n) * 100}%` }} />}
            {bars.map((b, i) => { const p = parts(b.rows), faint = drag ? i < lo! || i > hi! : at !== null && at !== i; return <span key={b.day} className="relative flex h-full min-w-0 flex-1 items-end justify-center px-px"><span className={cx("bar-up flex w-full max-w-6 flex-col-reverse gap-px overflow-hidden rounded-t-[4px] transition-[height,opacity] duration-300 ease-settle", faint && "opacity-45")} style={{ height: h(b.value), animationDelay: `${Math.min(i * 8, 300)}ms`, background: p.length ? undefined : HUES[0] }}>{p.filter((x) => x.value > 0).map((x) => <i key={x.name} className="block w-full" style={{ flexGrow: x.value, flexBasis: 0, background: x.hue }} />)}</span></span>; })}
            {next.map((d, i) => <span key={d.day} className="relative flex h-full min-w-0 flex-1 items-end justify-center px-px"><span className={cx("bar-up w-full max-w-6 rounded-t-[4px] border-[1.5px] border-b-0 border-dashed border-[#7f9cf0] bg-sky/70 transition-opacity", at !== null && at !== bars.length + i && "opacity-45")} style={{ height: h(d.value) }} />{d.high > 0 && <i className="absolute w-px bg-[#7f9cf0]" style={{ bottom: h(d.low), height: h(d.high - d.low) }} />}</span>)}
          </div>
          <div aria-hidden className="relative mt-1.5 h-4 text-[12px] leading-4 text-dim">{[...bars, ...next].map((d, i) => i % every === 0 && i <= n - every / 2 && <span key={d.day} className={cx("absolute whitespace-nowrap", !small && (i / every) % 2 === 1 && "hidden @xl:block")} style={{ left: `${(i / n) * 100}%` }}>{date(d.day)}</span>)}</div>
          {(bar || then) && !drag && <div className="pointer-events-none absolute top-0 z-20 w-max max-w-[230px] rounded-[10px] bg-night px-3 py-2 text-[13px] leading-[18px] text-white shadow-[0_10px_30px_-8px_rgb(11_23_56/.5)]" style={at! < n / 2 ? { left: `calc(${((at! + 1) / n) * 100}% + 8px)` } : { right: `calc(${(1 - at! / n) * 100}% + 8px)` }}>
            <p className="text-white/70">{label((bar ?? then)!.day)}</p>
            <p className="num text-[15px] font-semibold">{then ? `About ${show(table, m, Math.round(then.value))}` : show(table, m, bar!.value)}</p>
            {then ? <p className="num text-white/70">Likely {show(table, m, Math.round(then.low))} to {show(table, m, Math.round(then.high))}</p> : <>{parts(bar!.rows).filter((x) => x.value > 0).map((x) => <p key={x.name} className="num flex items-center gap-1.5"><i className="h-2 w-2 rounded-[2px]" style={{ background: x.hue }} />{x.name}<span className="ml-auto pl-3">{show(table, m, x.value)}</span></p>)}{m.how !== "count" && <p className="num text-white/70">{bar!.n} {table.what}</p>}</>}
          </div>}
        </div>
      </div>
      {ahead && !small && <p className="mt-3 text-[14px] leading-[20px] text-dim"><i className="mr-2 inline-block h-3 w-3 align-[-1px] rounded-[3px] border-[1.5px] border-dashed border-[#7f9cf0] bg-sky/70" />The next seven days, {ahead.simple === undefined ? "from the pattern of past weeks" : "from the model that did best on your past sales"}: about <b className="font-semibold text-ink">{show(table, m, Math.round(next.reduce((s, d) => s + d.value, 0)))}</b>. Tried on the last two weeks, it was off by {Math.round(ahead.miss * 100)}% a day{ahead.simple !== undefined && `, against ${Math.round(ahead.simple * 100)}% for the plain weekly pattern`}.</p>}
    </figure>
  );
}
