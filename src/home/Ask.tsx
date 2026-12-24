"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import type { View } from "@/lib/data";
import { decide } from "@/lib/engine";
import { reply } from "@/lib/reply";
import { SHOPS, shopTable, type ShopId } from "@/lib/shops";
import { changed } from "@/lib/tools";
import { Steps } from "@/office/Answer";
import { Icon } from "@/office/icons";
import { SplitChart } from "@/office/Chart";
import { CashChart } from "@/office/money";
import { Thumb } from "@/office/Thumb";
import { Count, cx } from "@/office/ui";
import { STORE } from "./facts";
import { Footage } from "./Footage";
import { calm } from "./scroll";

const NONE = { payoutOn: null, cancelled: {} };
const ASKS: [ShopId, string][] = [["cafe", "When is cancelled most common?"], ["grocery", "Who are my best customers?"], ["salon", "Which stylist has the most no-shows?"], ["clothes", "What should I buy?"], ["clothes", "What if the courier pays on Thursday?"]];
const START: Record<ShopId, View> = { cafe: { measure: "count", by: "Dish" }, grocery: { measure: "count", by: "Category" }, salon: { measure: "count", by: "Service" }, clothes: { measure: "count", by: "Product" } };

/** The app's own agent on the sample shop. Every step is worked out when you ask, not recorded. */
export function Ask() {
  const root = useRef<HTMLDivElement>(null), [shop, setShop] = useState<ShopId>("cafe"), [q, setQ] = useState(""), [run, setRun] = useState(0), [done, setDone] = useState(0), [text, setText] = useState("");
  const got = useMemo(() => (q ? reply(STORE, NONE, shopTable(shop), q, shop === "clothes" ? "sample" : null) : null), [q, shop]), over = !!got && done >= got.steps.length;
  const [store, scenario] = over && got.tested ? changed(STORE, NONE, got.tested) : [STORE, NONE], now = decide(store, scenario), list = now.lines.filter((l) => l.add);
  const table = shopTable(shop), view = got?.view, cash = shop === "clothes" && !!got && !view;
  const ask = (x: string, s = shop) => { setShop(s); setQ(x); setDone(0); setRun((n) => n + 1); };
  useEffect(() => {
    // The first question asks itself, once, when the panel comes into view.
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { io.disconnect(); setQ((old) => old || ASKS[0][1]); setRun((n) => n || 1); } }, { threshold: 0.45 });
    io.observe(root.current!);
    return () => io.disconnect();
  }, []);
  useEffect(() => {
    if (!got || done >= got.steps.length) return;
    const t = setTimeout(() => setDone(done + 1), calm() ? 0 : 900);
    return () => clearTimeout(t);
  }, [got, done, run]);
  return (
    <section id="ask" className="mx-auto max-w-[1400px] px-4 py-28 md:px-8 md:py-40">
      <div className="mx-auto max-w-[1240px]"><h2 data-split className="max-w-[16ch] t-title">Ask, and watch it work it out</h2><p className="mt-5 max-w-[46ch] t-lead">The agent finds the right columns, compares them, and shows every step. It knows four sample businesses here, and in the app it can work on yours.</p></div>
      <div ref={root} data-tilt className="relative mt-12 overflow-hidden rounded-[28px] bg-night px-3 py-10 md:px-10 md:py-16">
        <Footage name="dawn" className="absolute inset-0" />
        <div className="relative mx-auto grid max-w-[1080px] overflow-hidden rounded-[16px] bg-page shadow-[0_40px_120px_-20px_rgb(4_12_36/.7)] lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
          <div className="flex min-h-[400px] lg:min-h-[520px] flex-col p-5 md:p-7">
            <div className="flex-1 text-[16px] leading-[22px]" aria-live="polite">{got && <div key={run} className="space-y-4"><p className="enter ml-auto w-fit max-w-[88%] rounded-[12px] rounded-br-[4px] bg-ink px-4 py-2.5 font-medium text-white">{q}</p><Steps steps={got.steps} done={done} />{over && <p className="enter text-[17px] leading-[24px]">{got.say}</p>}</div>}</div>
            <form className="mt-6 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (text.trim()) { ask(text.trim()); setText(""); } }}><input className="input !h-12 min-w-0 flex-1 !text-[16px]" value={text} maxLength={200} onChange={(e) => setText(e.target.value)} aria-label={`Ask ${table.name}`} placeholder={`Ask ${table.name} anything`} /><button aria-label="Ask" className="btn btn-go !h-12 w-12 !px-0" disabled={!text.trim()}><Icon name="arrow" size={18} /></button></form>
          </div>
          <div className="border-line bg-wash p-5 max-lg:border-t md:p-7 lg:border-l">
{cash ? <>
            <p className="font-medium text-dim">Safe to spend</p><p className="text-[44px] font-semibold leading-[50px] tracking-[-0.024em] text-go"><Count value={now.left} /></p>
            <ul className="mt-4 flex min-h-[44px] flex-wrap gap-x-5 gap-y-2">{list.map((l) => <li key={l.product.sku} className="flex items-center gap-2.5"><Thumb sku={l.product.sku} size={40} /><span className="num text-[16px]"><b key={l.add} className="flash rounded-[4px] font-semibold">{l.add}</b> {l.product.name}</span></li>)}{!list.length && <li className="text-dim">Buy nothing today.</li>}</ul>
            <CashChart store={store} now={now} />
            </> : <div key={`${shop} ${over ? q : ""}`} className="enter"><p className="font-medium text-dim">{table.name}</p><p className="mb-5 mt-1 text-[20px] font-semibold leading-[26px]">{over && view ? "This is where the answer comes from" : `${table.rows.length} ${table.what}`}</p><SplitChart table={table} view={over && view ? view : START[shop]} max={8} /></div>}
          </div>
        </div>
      </div>
      <div className="mx-auto mt-6 flex max-w-[1240px] flex-wrap items-center gap-2">{ASKS.map(([s, x]) => <button key={x} type="button" aria-pressed={x === q} onClick={() => ask(x, s)} className={cx("min-h-11 rounded-[22px] px-5 py-1.5 text-left text-[15px] font-medium leading-[19px] transition-colors", x === q ? "bg-ink text-white" : "bg-raise hover:bg-raise-2")}>{x} <span className={x === q ? "text-white/65" : "text-dim"}>{SHOPS.find((y) => y.id === s)!.kind}</span></button>)}<Link href="/shop" className="ml-auto inline-flex items-center gap-1.5 text-[16px] font-semibold hover:underline max-lg:ml-1 max-lg:mt-3">Use it on your own file<Icon name="arrow" size={18} /></Link></div>
      <p className="mx-auto mt-5 max-w-[1240px] text-[14px] text-dim">This agent follows written rules, not a language model, so the same question always gets the same answer.</p>
    </section>
  );
}
