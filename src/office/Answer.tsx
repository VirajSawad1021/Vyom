"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { Step } from "@/lib/agent";
import { questions } from "@/lib/ask";
import { dayOf } from "@/lib/board";
import { SplitChart } from "./Chart";
import { Daily } from "./Daily";
import { Icon, Mark } from "./icons";
import { useShop, type Asked } from "./store";
import { cx } from "./ui";
import { Mic } from "./voice";

const MONEY = ["What should I buy?", "What if the courier pays on Thursday?", "Who owes me money?"], OWN_MONEY = ["What can I spend today?", "What should I buy?", "Who owes me money?"];

/** What Vyom did, one line at a time. The tool's own words appear once it has answered. */
export function Steps({ steps, done, dark }: { steps: Step[]; done: number; dark?: boolean }) {
  return (
    <ol className="space-y-2.5">
      {steps.slice(0, done + 1).map((s, i) => (
        <li key={i} className="enter flex gap-2.5">
          <span className={cx("mt-[3px] grid h-4 w-4 shrink-0 place-items-center rounded-full", i < done ? (dark ? "bg-lit text-white" : "bg-go text-white") : dark ? "border-2 border-white/25 border-t-white motion-safe:animate-spin" : "border-2 border-line-2 border-t-go motion-safe:animate-spin")}>{i < done && <Icon name="check" size={11} />}</span>
          <span className="min-w-0"><span className="font-semibold">{s.doing}</span>{i < done && <span className={cx("enter block", dark ? "text-white/65" : "text-dim")}>{s.found}</span>}</span>
        </li>
      ))}
    </ol>
  );
}

/** One question and its answer: the words, the picture they come from, and how it was worked out. */
function Turn({ a, last }: { a: Asked; last: boolean }) {
  const { look } = useShop(), path = usePathname(), { q, got, done, table } = a, over = done > got.steps.length, v = got.view, days = !!v && !!table && v.by === dayOf(table);
  return (
    <li data-last={last || undefined} className="space-y-3">
      <p className="enter ml-auto w-fit max-w-[88%] rounded-[16px] rounded-br-[5px] bg-ink px-4 py-2.5 font-medium text-white">{q}</p>
      {!over ? <Steps steps={got.steps} done={done} /> : <div className="enter space-y-3">
        <p className="text-[16px] leading-[24px]">{got.say}</p>
        {v && table && <div className="rounded-[16px] bg-wash p-3.5">{days ? <Daily table={table} measure={v.measure} only={v.only} small /> : <SplitChart table={table} view={v} max={5} />}</div>}
        {v ? <button type="button" onClick={() => look(v)} className="flex items-center gap-1.5 font-semibold text-go hover:underline">See it on the dashboard<Icon name="arrow" size={16} /></button> : got.steps.length > 0 && path !== "/shop/cash" && <Link href="/shop/cash" className="flex w-fit items-center gap-1.5 font-semibold text-go hover:underline">See it on Cash<Icon name="arrow" size={16} /></Link>}
        {got.steps.length > 0 && <details className="group text-[14px] leading-[20px]"><summary className="inline-flex list-none items-center gap-1 text-dim hover:text-ink [&::-webkit-details-marker]:hidden">How I got this<Icon name="fold" size={15} className="transition-transform group-open:rotate-180" /></summary><div className="pt-3"><Steps steps={got.steps} done={got.steps.length} /><p className="mt-3 text-dim">Vyom follows written rules here, not a language model, so the same question always gets the same answer.</p></div></details>}
      </div>}
    </li>
  );
}

/** The chat. Beside the page on a wide screen; on a small one, a box at the bottom that opens over it. */
export function Chat() {
  const { data, log, ask, plan, chat, setChat, clear } = useShop(), path = usePathname(), [text, setText] = useState(""), [trouble, setTrouble] = useState(""), field = useRef<HTMLInputElement>(null), feed = useRef<HTMLDivElement>(null);
  const last = log.at(-1), over = !last || last.done > last.got.steps.length, cash = path === "/shop/cash", start = cash ? (plan === "sample" ? MONEY : plan ? OWN_MONEY : []) : data ? questions(data) : [];
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "/" && !/INPUT|SELECT|TEXTAREA/.test((e.target as HTMLElement).tagName) && !document.querySelector("dialog[open]")) { e.preventDefault(); field.current?.focus(); } if (e.key === "Escape") setChat(false); };
    addEventListener("keydown", k);
    return () => removeEventListener("keydown", k);
  }, [setChat]);
  // The newest question stays at the top of the chat, so its answer is read from the start.
  useEffect(() => { const box = feed.current, turn = box?.querySelector<HTMLElement>("li[data-last]"); if (box && turn) box.scrollTo({ top: turn.offsetTop - 16 }); }, [log.length, chat]);
  const send = (q: string, aloud?: boolean) => { if (!over) return; setText(""); setTrouble(""); void ask(q, aloud); };
  const chip = "rounded-[14px] bg-wash-2/70 px-4 py-2.5 text-left text-[15px] font-medium leading-[20px] transition-colors hover:bg-sky";
  return (
    <section aria-label="Ask Vyom" className={cx("flex shrink-0 flex-col bg-white xl:w-[384px] xl:border-l xl:border-line", chat && "max-xl:fixed max-xl:inset-y-0 max-xl:right-0 max-xl:z-[45] max-xl:w-full max-xl:shadow-[0_0_80px_rgb(11_23_56/.35)] sm:max-xl:w-[440px]")}>
      <div className={cx("flex h-15 shrink-0 items-center gap-2.5 border-b border-line px-5", !chat && "max-xl:hidden")}><Mark size={20} /><h2 className="flex-1 text-[16px] font-semibold">Ask Vyom</h2>{log.length > 0 && <button type="button" onClick={clear} className="h-9 rounded-full px-3 text-[14px] font-semibold text-dim hover:bg-wash hover:text-ink">Start fresh</button>}<button type="button" aria-label="Close the chat" onClick={() => setChat(false)} className="grid h-10 w-10 place-items-center rounded-full hover:bg-wash xl:hidden"><Icon name="x" size={19} /></button></div>
      <div ref={feed} className={cx("relative min-h-0 flex-1 overflow-y-auto px-5 py-5 text-[15px] leading-[21px] [scrollbar-width:thin]", !chat && "max-xl:hidden")} aria-live="polite">
        {!log.length ? <div className="flex min-h-full flex-col justify-end"><p className="text-[22px] font-semibold leading-[28px] tracking-[-0.014em]">{cash ? "Ask about your money" : data ? `Ask anything about ${data.name}` : "Add a sales file, then ask away"}</p>{start.length > 0 && <><p className="mt-2 text-dim">Type it or say it. For example:</p><div className="mt-4 flex flex-col items-start gap-2">{start.map((q) => <button key={q} type="button" onClick={() => send(q)} className={chip}>{q}</button>)}</div></>}</div>
          : <ul className="space-y-8">{log.map((a, i) => <Turn key={a.id} a={a} last={i === log.length - 1} />)}</ul>}
        {last && over && last.got.next.length > 0 && <div className="enter mt-6 flex flex-col items-start gap-2">{last.got.next.slice(0, 3).map((q) => <button key={q} type="button" onClick={() => send(q)} className={chip}>{q}</button>)}</div>}
      </div>
      <div className="shrink-0 px-4 pb-4 pt-2 max-xl:mx-auto max-xl:w-full max-xl:max-w-[760px]">
        {trouble && <p role="alert" className="enter mb-2 text-center text-[15px] text-bad">{trouble}</p>}
        <form onSubmit={(e) => { e.preventDefault(); if (text.trim()) send(text.trim()); }} className="ask flex h-14 items-center gap-1 rounded-full bg-white pl-5 pr-1.5">
          <input ref={field} value={text} onChange={(e) => setText(e.target.value)} maxLength={200} aria-label="Ask Vyom" placeholder={cash ? "Ask about your money" : data ? `Ask about ${data.name}` : "Ask Vyom"} className="h-full min-w-0 flex-1 bg-transparent text-[16px] outline-none placeholder:text-faint" />
          {!chat && log.length > 0 && <button type="button" onClick={() => setChat(true)} className="h-10 shrink-0 rounded-full px-3 text-[14px] font-semibold text-go hover:bg-wash xl:hidden">Open chat</button>}
          <Mic disabled={!over} words={setText} say={setTrouble} done={(t) => send(t, true)} />
          <button aria-label="Ask" disabled={!text.trim() || !over} className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-go text-white transition-[background-color,transform] hover:bg-go-2 active:scale-95 disabled:bg-wash-2 disabled:text-faint"><Icon name="arrow" size={20} /></button>
        </form>
      </div>
    </section>
  );
}
