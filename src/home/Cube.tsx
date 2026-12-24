"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { tell } from "@/lib/ask";
import { measureOf, type View } from "@/lib/data";
import { SHOPS, shopTable, type ShopId } from "@/lib/shops";
import { SplitChart } from "@/office/Chart";
import { Icon } from "@/office/icons";
import { cx } from "@/office/ui";
import { calm, ease, part, useScene } from "./scroll";

const LOST = "share:Outcome";
/** Four sides worth seeing in each shop. The charts and sentences are worked out from its rows. */
const SIDES: Record<ShopId, View[]> = {
  cafe: [{ measure: "sum:Sales", by: "Dish" }, { measure: LOST, by: "Sold through", and: "Time of day" }, { measure: "count", by: "Day of the week" }, { measure: "average:Minutes to serve", by: "Sold through" }],
  grocery: [{ measure: "sum:Profit", by: "Item" }, { measure: "sum:Sales", by: "Customer" }, { measure: "count", by: "Day of the week", and: "Time of day" }, { measure: "count", by: "Date", only: { Category: "Dairy" } }],
  salon: [{ measure: "sum:Booking value", by: "Service" }, { measure: LOST, by: "Booked by", and: "Time of day" }, { measure: "count", by: "Day of the week" }, { measure: "sum:Booking value", by: "Stylist" }],
  clothes: [{ measure: LOST, by: "Product", and: "Sold through" }, { measure: "sum:Earnings", by: "Product" }, { measure: LOST, by: "Sold through" }, { measure: "count", by: "Day of the week" }],
};

/** Scrolling turns the cube three times, and it rests on each side long enough to read. */
const turned = (p: number) => { const x = part(p, 0.04, 0.96) * 3, side = Math.min(2, Math.floor(x)); return side + ease(part(x - side, 0.28, 0.82)); };

/** One cube, any shop. Each side is the same rows, seen by another dimension. */
export function Cube() {
  const [shop, setShop] = useState<ShopId>("cafe"), [turn, setTurn] = useState(0), track = useRef<HTMLDivElement>(null), cube = useRef<HTMLDivElement>(null), extra = useRef(0), drag = useRef<number | null>(null);
  const t = shopTable(shop), sides = SIDES[shop], at = ((turn % 4) + 4) % 4;
  // The arrows, the list and a drag add turns of their own on top of the scrolling.
  const go = (by: number) => { extra.current += by; if (calm()) { cube.current!.style.setProperty("--turn", String(extra.current)); setTurn(extra.current); } };
  // Turn the short way round to a side.
  const face = (i: number) => go(((i - at + 6) % 4) - 2);
  useScene(track, () => {
    let shown = extra.current, last = 0, side = NaN;
    return (p, now) => {
      const steps = Math.min(6, (now - last) * 60);
      last = now;
      shown += (extra.current - shown) * (1 - 0.88 ** steps);
      const to = turned(p) + shown, near = Math.round(to);
      cube.current!.style.setProperty("--turn", to.toFixed(4));
      if (near !== side) { side = near; setTurn(near); }
    };
  });
  const says = tell(t, sides[at]);
  return (
    <section id="shops" className="overflow-x-clip px-5 pt-24 motion-reduce:pb-24 md:px-10 lg:pt-0">
      <div className="mx-auto grid max-w-[1320px] items-start gap-x-20 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <div className="lg:flex lg:flex-col lg:justify-center lg:pt-16 lg:motion-safe:sticky lg:motion-safe:top-0 lg:motion-safe:h-svh">
          <h2 data-split className="max-w-[12ch] t-title">It works for any business</h2>
          <p className="mt-5 max-w-[42ch] t-lead [@media(min-width:1024px)_and_(max-height:720px)]:hidden">Vyom reads the columns in your file and works out the sides by itself. No setup, and nobody has to know what a pivot table is.</p>
          <div className="mt-[clamp(18px,3vh,32px)] flex flex-wrap gap-2">{SHOPS.map((s) => <button key={s.id} type="button" aria-pressed={s.id === shop} onClick={() => setShop(s.id)} className={cx("h-11 rounded-full px-5 text-[16px] font-medium transition-colors", s.id === shop ? "bg-ink text-white" : "bg-raise hover:bg-raise-2")}>{s.kind}</button>)}</div>
          <ul className="mt-[clamp(18px,3.4vh,36px)] border-t border-ink/12">{sides.map((v, i) => <li key={v.by + v.and} className="border-b border-ink/12"><button type="button" aria-pressed={i === at} onClick={() => face(i)} className={cx("flex w-full items-center justify-between gap-4 py-[clamp(8px,1.5vh,14px)] text-left t-item transition-colors", i === at ? "text-ink" : "text-faint hover:text-ink")}><span>{v.by}{v.and && <> and {v.and.toLowerCase()}</>}</span><span className={cx("h-2.5 w-2.5 rounded-full transition-[background-color,transform] duration-300", i === at ? "bg-go" : "scale-50 bg-line-2")} /></button></li>)}</ul>
          <p className="mt-[clamp(14px,2.6vh,28px)] min-h-[78px] max-w-[46ch] text-[18px] font-medium leading-[26px] max-lg:hidden" aria-live="polite">{says}</p>
          <Link href="/shop" className="mt-3 inline-flex items-center gap-1.5 max-lg:mt-6 text-[17px] font-semibold hover:underline">Try it with your own file<Icon name="arrow" size={18} /></Link>
        </div>
        <div ref={track} className="motion-reduce:py-14 motion-safe:h-[380vh]">
        <div className="grid place-items-center motion-safe:sticky motion-safe:top-0 motion-safe:h-svh lg:pt-16">
        <div className="cube-room mx-auto w-full max-w-[560px] touch-pan-y select-none" onPointerDown={(e) => { drag.current = e.clientX; }} onPointerUp={(e) => { const from = drag.current; drag.current = null; if (from !== null && Math.abs(e.clientX - from) > 40) go(e.clientX < from ? 1 : -1); }}>
          <div ref={cube} className="cube">
            <div aria-hidden className="cube-top"><div><p className="t-head">{t.name}</p><p className="num mt-1 text-white/75">{t.rows.length} {t.what}</p></div></div>
            {sides.map((v, i) => <div key={i} className="cube-side" style={{ "--i": i } as React.CSSProperties} aria-hidden={i !== at} inert={i !== at}>
              <p className="text-[clamp(18px,1.7vw,24px)] font-semibold tracking-[-0.014em]">{v.only ? `${Object.values(v.only)[0]}, week by week` : `${v.by}${v.and ? ` and ${v.and.toLowerCase()}` : ""}`}</p>
              <p className="mb-5 text-[15px] text-white/65">{measureOf(t, v.measure).name}</p>
              <SplitChart key={shop} table={t} view={v} dark max={6} />
            </div>)}
          </div>
          <div className="mt-[clamp(28px,8vh,80px)] flex justify-center gap-2">{([-1, 1] as const).map((n) => <button key={n} type="button" aria-label={n < 0 ? "Turn left" : "Turn right"} onClick={() => go(n)} className="grid h-12 w-12 place-items-center rounded-full bg-raise transition-colors hover:bg-raise-2"><Icon name="arrow" size={20} className={n < 0 ? "rotate-180" : ""} /></button>)}</div>
          <p className="mx-auto mt-6 min-h-[78px] max-w-[40ch] text-center text-[17px] font-medium leading-[25px] lg:hidden" aria-live="polite">{says}</p>
        </div>
        </div>
        </div>
      </div>
    </section>
  );
}
