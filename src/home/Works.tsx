"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import office from "../../public/office.jpg";
import { askData } from "@/lib/ask";
import { runData } from "@/lib/explore";
import { shopTable } from "@/lib/shops";
import { Icon, type IconName } from "@/office/icons";
import { cx } from "@/office/ui";
import { calm } from "./scroll";

const T = shopTable("grocery"), COLS = ["Item", "Customer", "Sales"], ROWS = T.rows.slice(0, 7);
const WAYS: { name: string; icon: IconName; ask: string; got: string }[] = [
  { name: "Type it", icon: "spark", ask: "Which item brings the most profit?", got: askData(T, "Which item brings the most profit?")!.say.split(". Next")[0] + "." },
  { name: "Say it", icon: "mic", ask: "Which day is the busiest?", got: askData(T, "Which day is the busiest?")!.say.split(". Next")[0] + "." },
  { name: "Ask from your own AI", icon: "plug", ask: 'find_insights({ shop: "grocery" })', got: runData("find_insights", { shop: "grocery" }).said.split(". ")[0] },
];

/** How it works, as a small film: rows go in on the left, a question comes in from the right, and the answer comes out of the screen. */
export function Works() {
  const root = useRef<HTMLDivElement>(null), [at, setAt] = useState(0), [live, setLive] = useState(false), held = useRef(false);
  useEffect(() => {
    if (calm()) return;
    let on = false;
    const io = new IntersectionObserver(([e]) => { on = e.isIntersecting; setLive(on); }, { threshold: 0.35 }), t = setInterval(() => { if (on && !held.current && !document.hidden) setAt((n) => (n + 1) % 3); }, 4600);
    io.observe(root.current!);
    return () => { io.disconnect(); clearInterval(t); };
  }, []);
  return (
    <section id="how" className="overflow-hidden bg-raise px-5 py-28 md:px-10 md:py-36">
      <div className="mx-auto max-w-[1400px]">
        <div className="mx-auto max-w-[820px] text-center"><h2 data-split className="t-title">Your file goes in, answers come out</h2><p className="mx-auto mt-5 max-w-[46ch] t-lead">Type a question, say it out loud, or let the AI you already use ask Vyom through MCP.</p></div>
        <div ref={root} data-live={live} className="works relative mt-16 grid items-center gap-6 lg:aspect-[1400/640] lg:grid-cols-[23%_minmax(0,1fr)_25%] lg:gap-[7%]">
          <svg aria-hidden viewBox="0 0 1400 640" preserveAspectRatio="none" className="absolute inset-0 h-full w-full max-lg:hidden" fill="none">
            {["M300 320 H470", "M1070 320 C 1010 320, 1010 105, 1060 105 H1100", "M1000 320 H1100", "M1070 320 C 1010 320, 1010 535, 1060 535 H1100"].map((d, i) => <g key={d}><path d={d} stroke="#c6d1e8" strokeWidth="2" vectorEffect="non-scaling-stroke" /><path key={i ? at : "in"} d={d} pathLength={100} stroke="#1d4fe0" strokeWidth="4" strokeLinecap="round" vectorEffect="non-scaling-stroke" className={i === 0 ? "pulse-in" : i === at + 1 ? "pulse-ask" : "opacity-0"} /></g>)}
          </svg>
          <div className="relative overflow-hidden rounded-[16px] bg-white p-4 shadow-[0_18px_50px_-18px_rgb(11_23_56/.3)]" aria-hidden>
            <p className="mb-2 flex items-center gap-2 text-[15px] font-semibold"><Icon name="list" size={18} className="text-go" />grocery-sales.csv</p>
            <div className="grid grid-cols-[1fr_auto_auto] gap-x-3 border-b border-line pb-1.5 text-[13px] text-dim">{COLS.map((c) => <span key={c} className={c === "Sales" ? "text-right" : ""}>{c}</span>)}</div>
            <div className="relative h-[210px] overflow-hidden max-lg:h-[120px]"><div className="works-rows">{[...ROWS, ...ROWS].map((r, i) => <div key={i} className="num grid h-[30px] grid-cols-[1fr_auto_auto] items-center gap-x-3 border-b border-line text-[13px]"><span className="truncate">{r.Item}</span><span>{r.Customer}</span><span className="w-[52px] text-right font-semibold">{r.Sales}</span></div>)}</div></div>
          </div>
          <div className="relative">
            <div data-tilt className="overflow-hidden rounded-[14px] bg-white shadow-[0_0_0_1px_rgb(11_23_56/.08),0_40px_90px_-24px_rgb(11_23_56/.45)]"><Image src={office} alt="The Vyom screen for the sample café: its sales day by day, the next seven days and what stands out" sizes="(max-width: 1024px) 94vw, 640px" quality={90} className="block h-auto w-full" /></div>
            <div key={at} className="works-answer relative z-10 mx-auto -mt-10 w-[92%] rounded-[14px] bg-night p-4 text-white shadow-[0_24px_60px_-12px_rgb(11_23_56/.6)] md:p-5" aria-live="off"><p className="text-[14px] text-white/65">{WAYS[at].name}</p><p className="mt-1 text-[clamp(16px,1.35vw,20px)] font-semibold leading-[1.35]">{WAYS[at].got}</p></div>
          </div>
          <div className="relative flex flex-col justify-between gap-3 lg:h-full lg:py-[3%]">
            {WAYS.map((w, i) => <button key={w.name} type="button" aria-pressed={i === at} onClick={() => { held.current = true; setAt(i); }} className={cx("flex flex-col justify-center rounded-[16px] p-4 text-left transition-[background-color,box-shadow,transform] duration-500 md:p-5 lg:min-h-[27%]", i === at ? "bg-white shadow-[0_18px_50px_-18px_rgb(11_23_56/.35)] lg:-translate-x-2" : "bg-white/55 hover:bg-white")}>
              <span className="flex items-center gap-2.5 text-[17px] font-semibold"><span className={cx("grid h-9 w-9 shrink-0 place-items-center rounded-[9px] transition-colors", i === at ? "bg-go text-white" : "bg-sky text-go")}><Icon name={w.icon} size={19} /></span>{w.name}</span>
              <span className={cx("mt-2.5 flex items-center gap-2.5 text-[15px] leading-[21px] text-dim", i === 2 && "font-mono !text-[13px]")}>{i === 1 && <span aria-hidden className={cx("flex h-5 shrink-0 items-center gap-[3px]", i === at && "speaking")}>{[8, 16, 11, 19, 9, 14].map((h, k) => <i key={k} className="w-[3px] rounded-full bg-go" style={{ height: h, animationDelay: `${k * -0.17}s` }} />)}</span>}<span className="min-w-0 break-words">{w.ask}</span></span>
            </button>)}
          </div>
        </div>
      </div>
    </section>
  );
}
