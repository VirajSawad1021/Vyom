"use client";

import { useRef } from "react";
import { rs, weekday } from "@/lib/format";
import { NOW, STORE } from "./facts";
import { Footage } from "./Footage";
import { ease, mix, part, say, useScene } from "./scroll";

const NOTE = 1000;
const LAYERS = [
  { name: `${weekday(STORE.bill.due)}'s bill`, n: STORE.bill.amount, picture: "bill" },
  { name: "Kept aside", n: STORE.reserve, picture: "aside" },
  { name: "Yours to spend", n: NOW.left, picture: "sky" },
];
const ALL = STORE.cash / NOTE;

/** A dark room. The till's cash stands as one row of bundles, tilts, splits into what it is for, and the part that is yours opens into sky. */
export function Apart() {
  const root = useRef<HTMLElement>(null), room = useRef<HTMLDivElement>(null), deck = useRef<HTMLDivElement>(null), words = useRef<HTMLDivElement>(null), sky = useRef<HTMLDivElement>(null);
  useScene(root, () => {
    const layers = [...deck.current!.children] as HTMLElement[], labels = layers.map((l) => l.querySelector<HTMLElement>("[data-label]")!), paints = layers.map((l) => [...l.querySelectorAll<HTMLElement>("[data-paint]")]), text = [...words.current!.children] as HTMLElement[];
    return (p) => {
      const open = ease(part(p, 0, 0.09)), tilt = ease(part(p, 0.2, 0.42)), end = ease(part(p, 0.66, 0.86)), W = innerWidth, H = innerHeight, phone = W < 700;
      room.current!.style.clipPath = `inset(${mix(12, 0, open).toFixed(2)}% ${mix(phone ? 5 : 9, 0, open).toFixed(2)}% round ${mix(36, 0, open).toFixed(1)}px)`;
      const t = tilt * (1 - end);
      deck.current!.style.transform = `perspective(1500px) rotateX(${(t * 48).toFixed(2)}deg) rotateZ(${(t * (phone ? -8 : -17)).toFixed(2)}deg) scale(${mix(1, phone ? 0.8 : 1, t).toFixed(3)})`;
      layers.forEach((l, i) => {
        l.style.transform = `translate3d(0, ${((i - 1) * H * 0.17 * t).toFixed(1)}px, ${(t * i * 46).toFixed(1)}px)`;
        l.style.opacity = (i === 2 ? 1 - part(end, 0.02, 0.1) : 1 - part(end, 0.1, 0.6)).toFixed(3);
        labels[i].style.opacity = (part(p, 0.32 + i * 0.06, 0.38 + i * 0.06) * (1 - part(p, 0.62, 0.68))).toFixed(3);
        for (const x of paints[i]) x.style.opacity = part(p, 0.24 + i * 0.05, 0.34 + i * 0.05).toFixed(3);
      });
      // The window starts exactly over the bundles that are yours, then opens to the edges.
      const box = layers[2].getBoundingClientRect(), out = room.current!.getBoundingClientRect(), grow = 1 - end;
      sky.current!.style.opacity = part(end, 0, 0.06).toFixed(3);
// Moved and scaled, not clipped: cutting a shape out of a playing video on every frame makes the page stall.
      const x = (box.left - out.left) * grow, y = (box.top - out.top) * grow, sx = 1 - ((box.left - out.left + out.right - box.right) * grow) / out.width, sy = 1 - ((box.top - out.top + out.bottom - box.bottom) * grow) / out.height;
      sky.current!.style.visibility = end ? "visible" : "hidden";
      sky.current!.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`;
      (sky.current!.firstElementChild as HTMLElement).style.transform = `scale(${(1 / sx).toFixed(4)}, ${(1 / sy).toFixed(4)}) translate(${(-x).toFixed(1)}px, ${(-y).toFixed(1)}px)`;
      deck.current!.style.visibility = end > 0.62 ? "hidden" : "visible";
      say(text[0], p, 0.04, 0.1, 0.18, 0.23);
      say(text[1], p, 0.25, 0.31, 0.62, 0.68);
      say(text[2], p, 0.78, 0.86);
    };
  });
  return (
    <section ref={root} id="cash" data-dark="0" className="motion-safe:h-[480vh]">
      <div className="motion-safe:sticky motion-safe:top-0 motion-safe:h-svh">
        <div ref={room} className="relative flex h-full flex-col items-center justify-center overflow-hidden bg-night text-white motion-reduce:py-28">
          <Footage ref={sky} name="sky" className="absolute inset-0 z-[5] origin-top-left overflow-hidden opacity-0 [&>video]:origin-top-left after:absolute after:inset-0 after:bg-[linear-gradient(rgb(11_23_56/.5),rgb(11_23_56/.12)_60%)] motion-reduce:hidden" />
          <div ref={words} className="absolute inset-x-0 top-[15%] z-10 grid place-items-center px-5 text-center motion-reduce:static motion-reduce:mb-14 motion-reduce:gap-8 [&>*]:col-start-1 [&>*]:row-start-1 motion-reduce:[&>*]:row-auto">
            <div><h2 className="t-title">{rs(STORE.cash)} in the till</h2><p className="mt-3 t-lead !text-white/70">Each bundle is {rs(NOTE)}. It feels like a good day.</p></div>
            <div className="motion-safe:invisible"><h2 className="t-title">Most of it is spoken for</h2></div>
            <div className="motion-safe:invisible"><h2 className="t-title">{rs(NOW.left)} is yours</h2><p className="mt-3 t-lead !text-white">Vyom means open sky. This is the open part of your cash.</p></div>
          </div>
          <div ref={deck} className="relative mt-[8vh] flex w-[min(1080px,88vw)] [transform-style:preserve-3d]">
            {LAYERS.map((l) => (
              <div key={l.name} className="relative flex will-change-transform" style={{ width: `${(l.n / STORE.cash) * 100}%` }}>
                {Array.from({ length: l.n / NOTE }, (_, i) => (
                  <span key={i} className="px-[0.75px] md:px-[1.5px]" style={{ width: `${(NOTE / l.n) * 100}%` }}><span className="relative block h-[clamp(70px,17vh,150px)] overflow-hidden rounded-[2px] bg-[#dfe6f5] md:rounded-[4px]"><i data-paint className="absolute inset-0 motion-safe:opacity-0" style={{ backgroundImage: `url(/film/${l.picture}.jpg)`, backgroundSize: `${(l.n / NOTE) * 100}% auto`, backgroundPosition: `${(i / (l.n / NOTE - 1)) * 100}% 45%` }} /><i className="absolute inset-x-0 top-[38%] h-[24%] bg-white/45" /><i className="absolute inset-y-0 right-0 w-[22%] bg-black/12" /></span></span>
                ))}
                <p data-label className="num absolute left-0 top-full mt-3 whitespace-nowrap text-[clamp(14px,1.5vw,22px)] font-semibold leading-tight motion-safe:opacity-0">{l.name}<br /><span className="font-normal text-white/70">{rs(l.n)}</span></p>
              </div>
            ))}
          </div>
          <p className="sr-only">{ALL} bundles in all.</p>
        </div>
      </div>
    </section>
  );
}
