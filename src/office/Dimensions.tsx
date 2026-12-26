"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { dayOf, range, slice } from "@/lib/board";
import { show, type Table } from "@/lib/data";
import { addDays, daysBetween } from "@/lib/engine";
import { date, day3 } from "@/lib/format";
import { dots, GLOW, layout, lostOf, mainOf, order, paint, sides, type Only, type Shape } from "@/lib/shapes";
import { Icon } from "./icons";
import { Empty } from "./Insights";
import { Stage } from "./stage";
import { useShop } from "./store";
import { cx } from "./ui";

const draw = (d: React.ReactNode) => <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden>{d}</svg>;
const FORMS: { id: Shape; name: string; icon: React.ReactNode; /** What each picker decides. */ asks: string[] }[] = [
  { id: "space", name: "Space", asks: ["Across", "Up", "Deep"], icon: draw(<path d="m12 3.5 7.5 4.2v8.6L12 20.5l-7.5-4.2V7.7zM4.5 7.7 12 12l7.5-4.3M12 12v8.5" />) },
  { id: "flow", name: "Flow", asks: ["From", "through", "through", "to"], icon: draw(<path d="M3.5 6c8 0 9 6 17 6M3.5 12c8 0 9 6 17 6M3.5 18c8 0 9-12 17-12" />) },
  { id: "spiral", name: "Spiral", asks: [], icon: draw(<path d="M12 12c0-1.5 2.2-1.6 2.7.2.6 2.300-1.300 4-3.300 3.700-3-.4-4.300-3.500-3.200-6 1.500-3.200 5.600-4 8.300-2 3.200 2.400 3.300 7.300.7 10.300" />) },
  { id: "clusters", name: "Clusters", asks: ["Group by"], icon: draw(<><circle cx="9" cy="10" r="5.500" /><circle cx="17.500" cy="15.500" r="3.200" /><circle cx="9.500" cy="19" r="1.700" /></>) },
  { id: "skyline", name: "Skyline", asks: ["Across", "Deep"], icon: draw(<path d="M4 20V11h4v9M10 20V4h4v16M16 20v-6h4v6M3 20h18" />) },
];
const low = (s: string) => (/^[A-Z][a-z]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s);
const quiet = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const useCalm = () => useSyncExternalStore((f) => { const m = matchMedia("(prefers-reduced-motion: reduce)"); m.addEventListener("change", f); return () => m.removeEventListener("change", f); }, quiet, () => false);

/** Every sale is a dot. The same dots move from shape to shape, and each shape shows another side of the business. */
export function Dimensions() {
  const { data } = useShop();
  return data ? <Room key={`${data.name} ${data.rows.length}`} t={data} /> : <Empty />;
}

const NONE: Only = {};
function Room({ t }: { t: Table }) {
  const { view, setView, span, setSpan, look } = useShop(), only = view?.only ?? NONE, calm = useCalm();
  const [shape, setShape] = useState<Shape>("space"), [picks, setPicks] = useState<Partial<Record<Shape, string[]>>>({}), [tint, setColor] = useState<string | null>(null), [wide, setWide] = useState(1.4), [narrow, setNarrow] = useState(false), [over, setOver] = useState(-1), [held, setHeld] = useState(-1), [playing, setPlaying] = useState(false), [until, setUntil] = useState<number | null>(null);
  const box = useRef<HTMLDivElement>(null), middle = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), stage = useRef<Stage | null>(null);
  const d = useMemo(() => dots(t), [t]), all = useMemo(() => sides(t), [t]), first = useMemo(() => order(t), [t]), color = tint ?? (lostOf(t) ? "" : first.hue), whole = useMemo(() => range(t), [t]), col = dayOf(t), lost = lostOf(t), main = mainOf(t);
  const days = whole ? daysBetween(whole.from, whole.to) + 1 : 0, forms = FORMS.filter((f) => (f.id === "spiral" ? days >= 14 : f.id === "clusters" || all.length > 1)), form = forms.find((f) => f.id === shape) ?? forms[0], id = form.id;
  const room = id === "flow" ? (narrow ? 3 : 4) : form.asks.length;
  // A side with one value left has nothing to compare, so it gives its place to the next.
  const free = first.rest.filter((n) => !(n in only)), rest = free.length >= Math.min(2, room) ? free : first.rest, own = first.own && !(first.own in only) ? first.own : rest[0], usual = id === "flow" ? [...rest.slice(0, room - (first.end ? 1 : 0)), ...(first.end ? [first.end] : [])] : id === "clusters" && own ? [own] : rest.length ? rest.slice(0, room) : all.slice(0, room), by = picks[id]?.length === usual.length ? picks[id]! : usual, key = by.join("\u0000");
  const scene = useMemo(() => layout(t, d, { shape: id, by: key ? key.split("\u0000") : [], wide, only, span }), [t, d, id, key, wide, only, span]);
  const colors = useMemo(() => paint(t, d, color), [t, d, color]), at = useMemo(() => Int32Array.from(d.rows, (r) => (col && whole && r[col] ? daysBetween(whole.from, String(r[col])) : 0)), [d, col, whole]);
  const here = useMemo(() => slice(t, span, only).rows, [t, span, only]);

  useEffect(() => {
    const s = new Stage(canvas.current!, calm), fit = () => { if (!box.current || !middle.current) return; const a = box.current.getBoundingClientRect(), b = middle.current.getBoundingClientRect(); s.resize(a.width, a.height, { top: b.top - a.top, bottom: a.bottom - b.bottom, side: a.width < 560 ? 6 : 20 }); setWide(Math.round(s.wide * 10) / 10); setNarrow(a.width < 560); }, ro = new ResizeObserver(fit);
    stage.current = s; fit(); ro.observe(box.current!); ro.observe(middle.current!);
    return () => { s.stop(); ro.disconnect(); stage.current = null; };
  }, [calm]);
  // Only a new picture moves the dots. New colours are painted where they stand.
  const hues = useRef(colors.of);
  useEffect(() => { hues.current = colors.of; stage.current?.paint(colors.of); }, [colors]);
  useEffect(() => { stage.current?.show(scene, d, hues.current, at); }, [scene, d, at, calm]);
  useEffect(() => { if (stage.current) stage.current.until = until ?? Infinity; }, [until, calm]);
  useEffect(() => { if (stage.current) { stage.current.held = held; stage.current.hover = over; } }, [held, over, scene, calm]);
  useEffect(() => {
    if (!playing) return;
    const each = Math.max(60, Math.min(420, 11000 / days)), step = Math.max(1, Math.round((days * 60) / 11000));
    const id = setInterval(() => setUntil((u) => { const n = (u ?? -1) + step; return n >= days - 1 ? days - 1 : n; }), each);
    return () => clearInterval(id);
  }, [playing, days]);
  const done = until !== null && until >= days - 1;
  // Stay on the full picture for a moment, then it is whole again.
  useEffect(() => { if (!done) return; const id = setTimeout(() => { setPlaying(false); setUntil(null); }, 1600); return () => clearTimeout(id); }, [done]);

  const change = (s: Shape) => { setShape(s); setHeld(-1); setOver(-1); }, pick = (i: number, name: string) => { const next = [...by], was = next.indexOf(name); if (was >= 0) next[was] = next[i]; next[i] = name; setPicks({ ...picks, [id]: next }); setHeld(-1); setOver(-1); };
  const filter = (o: Only) => { if (view) setView({ ...view, only: o }); setHeld(-1); setOver(-1); };
  const where = (e: React.PointerEvent) => { const b = box.current!.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top] as const; };
  const n = held >= 0 ? held : over, g = until === null ? scene.groups[n] : undefined, name = g && (g.day ? `${day3(g.day)} ${date(g.day)}` : g.name), chips = Object.entries(only), today = until !== null && whole ? addDays(whole.from, until) : null, sofar = today && col ? here.filter((r) => r[col] !== null && String(r[col]) <= today).length : 0;
  const select = "pick pick-night";
  return (
    <div className="flex h-full min-h-[600px] flex-col px-3 pb-3 md:px-5 md:pb-5">
      <div ref={box} className="relative flex min-h-0 flex-1 flex-col overflow-hidden rounded-[24px] bg-night text-white">
        <canvas ref={canvas} aria-hidden className="pointer-events-none absolute inset-0 h-full w-full" />
        <div className="relative z-10 p-3 pb-0 md:p-5 md:pb-0">
          <div role="group" aria-label="Shape" className="scrollless -mx-3 flex gap-1 overflow-x-auto px-3 md:mx-0 md:px-0">{forms.map((f) => <button key={f.id} type="button" aria-pressed={f.id === id} onClick={(e) => { change(f.id); e.currentTarget.scrollIntoView({ block: "nearest", inline: "center", behavior: calm ? "auto" : "smooth" }); }} className={cx("flex h-10 shrink-0 items-center gap-2 rounded-full pl-3 pr-4 text-[15px] font-semibold transition-colors", f.id === id ? "bg-white text-ink" : "text-white/75 hover:bg-white/10 hover:text-white")}>{f.icon}{f.name}</button>)}</div>
          <h1 aria-live="polite" className="mt-3 max-w-[34ch] text-[clamp(19px,1.9vw,27px)] font-semibold leading-[1.25] tracking-[-0.014em] text-balance md:mt-4">{today ? <span className="num">{day3(today)} {date(today)}<span className="block text-white/70">{sofar.toLocaleString("en-IN")} {t.what} so far</span></span> : <span key={scene.said} className="enter block">{scene.said}</span>}</h1>
          {chips.length + (span ? 1 : 0) > 0 && <div className="mt-3 flex flex-wrap gap-2">{span && <button type="button" aria-label="Show all days" onClick={() => setSpan(null)} className="flex h-8 items-center gap-1.5 rounded-full bg-go pl-3 pr-2 text-[14px] font-semibold">{span.from === span.to ? date(span.from) : `${date(span.from)} to ${date(span.to)}`}<Icon name="x" size={14} /></button>}{chips.map(([c, x]) => <button key={c} type="button" aria-label={`Stop looking only at ${x}`} onClick={() => filter(Object.fromEntries(chips.filter(([k]) => k !== c)))} className="flex h-8 items-center gap-1.5 rounded-full bg-go pl-3 pr-2 text-[14px] font-semibold">{x}<Icon name="x" size={14} /></button>)}</div>}
        </div>
        <div ref={middle} role="img" tabIndex={0} aria-label={`${form.name}. ${scene.said}${scene.box ? " Drag or use the arrow keys to turn it." : ""}`} className={cx("relative my-3 min-h-[220px] flex-1 select-none rounded-[12px] outline-offset-[-4px]", scene.box ? "cursor-grab touch-pan-y active:cursor-grabbing" : over >= 0 && "cursor-pointer")}
          onPointerMove={(e) => { const s = stage.current!, [x, y] = where(e); if (s.pull(x, y)) return; if (e.pointerType === "mouse") setOver(s.find(x, y)); }}
          onPointerDown={(e) => { if (e.button) return; e.currentTarget.setPointerCapture(e.pointerId); stage.current!.grab(...where(e)); }}
          onPointerUp={(e) => { const s = stage.current!; if (s.drop()) { const i = s.find(...where(e)); setHeld(i === held ? -1 : i); } }} onPointerCancel={() => stage.current!.drop()} onPointerLeave={() => setOver(-1)}
          onKeyDown={(e) => { const k = { ArrowLeft: [-0.2, 0], ArrowRight: [0.2, 0], ArrowUp: [0, 0.12], ArrowDown: [0, -0.12] }[e.key]; if (e.key === "Escape") setHeld(-1); if (k && scene.box) { e.preventDefault(); stage.current!.nudge(k[0], k[1]); } }} />
        {g && <div className={cx("absolute z-20 w-[min(270px,calc(100%-24px))] rounded-[16px] bg-white p-4 text-ink shadow-[0_20px_50px_-12px_rgb(0_0_0/.6)] max-md:inset-x-3 max-md:mx-auto max-md:bottom-3 md:right-5 md:top-5", held < 0 && "pointer-events-none")}>
          <div className="flex items-start gap-2"><b className="flex-1 text-[17px] font-semibold leading-[22px]">{name}</b>{held >= 0 && <button type="button" aria-label="Close" onClick={() => setHeld(-1)} className="-m-1 p-1 text-dim hover:text-ink"><Icon name="x" size={18} /></button>}</div>
          <dl className="num mt-2.5 space-y-1 text-[15px] leading-[21px]">{([[g.n === 1 ? t.what : `${t.what[0].toUpperCase()}${t.what.slice(1)}`, g.n.toLocaleString("en-IN")], ...(main.how === "sum" ? [[main.name, show(t, main, g.value)]] : []), ...(lost ? [[lost.name, show(t, lost, g.lost)]] : [])] as [string, string][]).map(([k, v]) => <div key={k} className="flex justify-between gap-4"><dt className="text-dim">{k}</dt><dd className="font-semibold">{v}</dd></div>)}</dl>
          {held >= 0 && (g.day || Object.keys(g.only).length > 0) && <div className="mt-3.5 flex flex-wrap gap-2"><button type="button" className="btn btn-go !h-9 !rounded-full" onClick={() => { if (g.day) { setSpan({ from: g.day, to: g.day }); setHeld(-1); } else filter({ ...only, ...g.only }); }}>Look only at this</button>{!g.day && view && <button type="button" className="btn !h-9 !rounded-full" onClick={() => look({ ...view, only: { ...only, ...g.only } })}>See on dashboard</button>}</div>}
        </div>}
        <div className="relative z-10 flex flex-wrap items-center gap-x-4 gap-y-2.5 p-3 pt-0 text-[14px] text-white/75 md:p-5 md:pt-0">
          <div className="scrollless -mx-3 flex items-center gap-x-4 gap-y-2.5 overflow-x-auto px-3 max-md:w-[calc(100%+24px)] md:mx-0 md:flex-wrap md:px-0">{by.map((b, i) => <label key={i} className="flex shrink-0 items-center gap-2">{form.asks[id === "flow" && i === by.length - 1 && i ? 3 : i]}<select className={select} value={b} onChange={(e) => pick(i, e.target.value)}>{all.map((c) => <option key={c} value={c}>{low(c)}</option>)}</select></label>)}
          <label className="flex shrink-0 items-center gap-2">Colour<select className={select} value={color} onChange={(e) => setColor(e.target.value)}><option value="">{lost ? low(lost.name) : "all the same"}</option>{all.filter((c) => c !== lost?.column).map((c) => <option key={c} value={c}>{low(c)}</option>)}</select></label></div>
          {days >= 7 && <button type="button" onClick={() => { if (playing) { setPlaying(false); setUntil(null); } else { setHeld(-1); setOver(-1); setUntil(0); setPlaying(true); } }} className="flex h-9 items-center gap-2 rounded-full bg-white px-4 text-[14px] font-semibold text-ink transition-transform active:scale-[0.98] md:ml-auto md:mr-16">{playing ? <svg width="14" height="14" viewBox="0 0 14 14" fill="currentColor" aria-hidden><path d="M2 2h10v10H2z" /></svg> : <svg width="14" height="14" viewBox="0 0 14 14" fill="currentColor" aria-hidden><path d="M3 1.500v11l9-5.500z" /></svg>}{playing ? "Stop" : "Play the days"}</button>}
          <p className="flex w-full flex-wrap gap-x-4 gap-y-1 pr-16 text-[13px] leading-[18px]"><span>{d.each === 1 ? `Each dot is one of your ${t.what}.` : `Each dot stands for ${d.each} ${t.what}.`}{id === "clusters" && main.how === "sum" ? ` Its size is its ${low(main.name)}.` : ""}{scene.box ? " Drag to turn." : ""}{t.sample ? " This business is made up." : ""}</span>{colors.names.map((c, i) => <span key={c} className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-full" style={{ background: GLOW[c === "Others" ? 4 : i] }} />{c}</span>)}</p>
        </div>
        {/* The same groups as words, for a keyboard or a screen reader. */}
        <ul className="sr-only">{scene.groups.map((x, i) => [x, i] as const).sort((a, b) => b[0].n - a[0].n).slice(0, 10).map(([x, i]) => <li key={i}><button type="button" onFocus={() => setOver(i)} onBlur={() => setOver(-1)} onClick={() => setHeld(i)}>{x.day ? date(x.day) : x.name || "All"}: {x.n} {t.what}{lost && `, ${show(t, lost, x.lost)} ${low(lost.name)}`}</button></li>)}</ul>
      </div>
    </div>
  );
}
