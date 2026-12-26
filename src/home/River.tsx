"use client";

import { useEffect, useRef, useState } from "react";
import { measureOf, show, split } from "@/lib/data";
import { shopTable } from "@/lib/shops";
import { cx } from "@/office/ui";
import { dots, type Dots, type Shape } from "./dots";
import { calm, ease, part, say, useScene } from "./scroll";

/** Everything here is worked out from the sample café's rows, as it would be in the app. */
const CAFE = shopTable("cafe"), SALES = measureOf(CAFE, "sum:Sales"), by = (name: string) => split(CAFE, { measure: SALES.key, by: name });
const HUES = ["#1d4fe0", "#e8833a", "#14a38b", "#b14fc5", "#e0a80d", "#5b7fa6"];
const DISHES = by("Dish"), WAYS = by("Sold through"), WEEK = by("Day of the week"), total = WAYS.reduce((s, w) => s + w.value, 0), most = Math.max(...DISHES.map((d) => d.value)), top = Math.max(...WEEK.map((d) => d.value));
/** For each day, the edges between the dishes, stacked around a middle line. */
const RIVER = (() => {
  const days = new Map<string, number[]>();
  for (const r of CAFE.rows) { const d = String(r.Date), l = days.get(d) ?? DISHES.map(() => 0); l[DISHES.findIndex((x) => x.name === r.Dish)] += Number(r.Sales); days.set(d, l); }
  const all = [...days].sort(([a], [b]) => (a < b ? -1 : 1)).map(([, l]) => l), sum = (l: number[]) => l.reduce((a, b) => a + b, 0), high = Math.max(...all.map(sum));
  return all.map((l) => { let y = -sum(l) / high / 2; return [y, ...l.map((v) => (y += v / high))]; });
})();
/** The ring's slices, in turns from the top. */
const SLICES = WAYS.map((w, i) => { const before = WAYS.slice(0, i).reduce((s, x) => s + x.value, 0) / total; return { ...w, from: before, to: before + w.value / total }; });
const RING = `conic-gradient(${SLICES.map((s, i) => `${HUES[i]} ${s.from}turn ${s.to}turn`).join(",")})`;
const money = (v: number) => show(CAFE, SALES, v);

/** From rows to meaning: a café's sales run past as a river, then gather into three charts that explain them. */
export function River() {
  const root = useRef<HTMLElement>(null), stage = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), words = useRef<HTMLDivElement>(null), charts = useRef<HTMLDivElement>(null), view = useRef<Dots | null>(null), [flat, setFlat] = useState(false);
  useEffect(() => {
    if (calm() || flat) return;
    // A canvas can only be set up once, so each mount gets a fresh one.
    const holder = canvas.current!, cv = holder.cloneNode() as HTMLCanvasElement, box = stage.current!;
    cv.style.display = "block";
    holder.after(cv);
    let gone = false;
    const v = (view.current = dots(cv, RIVER, HUES, () => { if (!gone) setFlat(true); }));
    if (!v) { cv.remove(); queueMicrotask(() => { if (!gone) setFlat(true); }); return () => { gone = true; }; }
    // The dots fill the empty bars and the ring that the page has laid out.
    const fit = () => {
      if (!charts.current) return;
      const b = box.getBoundingClientRect(), shapes: Shape[] = [...charts.current!.querySelectorAll<HTMLElement>("[data-fill]")].flatMap((e) => { const r = e.getBoundingClientRect(), s = { x: r.left - b.left, y: r.top - b.top, w: r.width, h: r.height, hue: Number(e.dataset.fill) }; return e.dataset.ring ? SLICES.map((q, i) => ({ ...s, hue: i, from: q.from + 0.004, to: q.to - 0.004 })) : [s]; });
      v.fit(box.clientWidth, box.clientHeight, shapes);
      // The first picture is the slow one, so it is drawn before anybody gets here.
      v.draw({ time: 0, gather: 0 }, 1);
    };
    const watch = new ResizeObserver(fit);
    watch.observe(box); watch.observe(charts.current!);
    void document.fonts.ready.then(() => { if (!gone) fit(); });
    return () => { gone = true; watch.disconnect(); view.current = null; v.end(); cv.remove(); };
  }, [flat]);
  useScene(root, () => {
    let last = 0;
    return (p, now) => {
      const v = view.current;
      if (!v) return;
      const steps = Math.min(6, Math.max(0.5, (now - last) * 60)), [rows, says] = words.current!.children as unknown as HTMLElement[];
      last = now;
      v.draw({ time: now, gather: ease(part(p, 0.1, 0.68)) }, steps);
      say(rows, p, -1, -0.5, 0.12, 0.22);
      say(says, p, 0.4, 0.5);
      // The labels only fade: moving them would leave the dots behind.
      const on = part(p, 0.44, 0.54);
      charts.current!.style.opacity = on.toFixed(3);
      charts.current!.style.visibility = on < 0.01 ? "hidden" : "visible";
    };
  });
  const over = "live:absolute live:inset-x-0 mx-auto w-full max-w-[1320px] px-5 md:px-10";
  return (
    <section ref={root} data-flat={flat || undefined} className="relative live:h-[320vh]">
      <div ref={stage} className="relative overflow-hidden live:sticky live:top-0 live:h-svh">
        <canvas ref={canvas} aria-hidden style={{ display: "none" }} className="absolute inset-0 h-full w-full" />
        <div ref={words} className="relative z-10 live:h-full">
          <div className={cx(over, "live:top-[clamp(76px,11vh,112px)] flat:hidden")}><h2 className="t-title">Six weeks of sales at a sample café.</h2><p className="mt-2 text-[clamp(14px,1.2vw,18px)] leading-[1.35] text-dim">Each colour is a dish. The river widens on busier days.</p></div>
          <div className={cx(over, "live:invisible live:top-[clamp(76px,11vh,112px)] flat:pt-16")}><h2 className="t-title">What sells, where and when.</h2><p className="mt-2 text-[clamp(14px,1.2vw,18px)] leading-[1.35] text-dim">{CAFE.rows.length} made-up {CAFE.what} at {CAFE.name}.</p></div>
        </div>
        <div ref={charts} className={cx(over, "z-10 grid grid-cols-2 gap-x-6 gap-y-[clamp(18px,3.4vh,34px)] live:invisible live:bottom-[clamp(28px,8vh,84px)] live:top-[clamp(140px,27vh,250px)] md:grid-cols-3 md:gap-x-[clamp(32px,5vw,84px)] flat:pb-20 flat:pt-10 flat:md:h-[480px]")}>
          <figure className="col-span-2 flex min-h-0 flex-col md:col-span-1"><figcaption className="mb-[clamp(6px,1.6vh,18px)] t-head max-md:text-[19px]">Dish</figcaption><ul className="flex flex-1 flex-col justify-between gap-1">{DISHES.map((d, i) => <li key={d.name} className="flex min-h-0 flex-1 flex-col max-md:flex-row max-md:items-center max-md:gap-3"><p className="flex justify-between text-[15px] leading-[22px] max-md:w-[44%] max-md:shrink-0 max-md:text-[13px] max-md:leading-[18px]"><span className="font-medium">{d.name}</span><span className="num text-dim">{money(d.value)}</span></p><div className="min-h-[9px] flex-1 max-md:h-[13px] max-md:flex-1 md:max-h-[34px]"><div data-fill={i} className="h-full" style={{ width: `${(d.value / most) * 100}%`, "--hue": HUES[i] } as React.CSSProperties} /></div></li>)}</ul></figure>
          <figure className="flex min-h-0 flex-col"><figcaption className="mb-[clamp(6px,1.6vh,18px)] t-head max-md:text-[19px]">Sold through</figcaption><div className="relative mx-auto grid aspect-square w-[min(100%,34vh,340px)] place-items-center max-md:w-[min(100%,17vh)]"><div data-fill="0" data-ring="1" className="absolute inset-0 rounded-full" style={{ "--hue": RING } as React.CSSProperties} /><p className="num relative text-center text-[clamp(20px,2.6vw,40px)] font-semibold leading-none tracking-[-0.02em]">{Math.round((WAYS[0].value / total) * 100)}%<span className="mt-1 block text-[clamp(12px,1.05vw,15px)] font-medium tracking-normal text-dim">{WAYS[0].name}</span></p></div><ul className="mt-auto pt-3 text-[15px] leading-[24px] max-md:text-[13px] max-md:leading-[18px]">{WAYS.map((w, i) => <li key={w.name} className="flex items-center gap-2"><i className="h-2.5 w-2.5 rounded-full" style={{ background: HUES[i] }} />{w.name}<span className="num ml-auto text-dim max-md:hidden">{money(w.value)}</span></li>)}</ul></figure>
          <figure className="flex min-h-0 flex-col"><figcaption className="mb-[clamp(6px,1.6vh,18px)] t-head max-md:text-[19px]">Day of the week</figcaption><ul className="flex min-h-[100px] flex-1 items-stretch gap-[clamp(4px,0.6vw,10px)]">{WEEK.map((d) => <li key={d.name} className="flex flex-1 flex-col"><div className="flex flex-1 flex-col justify-end"><div data-fill="0" style={{ height: `${(d.value / top) * 100}%`, "--hue": HUES[0] } as React.CSSProperties} /></div><span className="mt-2 text-center text-[clamp(11px,1vw,15px)] leading-[20px] text-dim" title={`${d.name}: ${money(d.value)}`}>{d.name.slice(0, 2)}</span></li>)}</ul></figure>
        </div>
      </div>
    </section>
  );
}
