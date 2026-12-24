"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { Step } from "@/lib/agent";
import { questions } from "@/lib/ask";
import type { Kind } from "@/lib/data";
import { Graph, Ways } from "./Graphs";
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

/** One question and its answer: the words, the picture they come from, and how it was worked out. Side by side where there is room. */
function Turn({ a, last }: { a: Asked; last: boolean }) {
  const { look, side } = useShop(), path = usePathname(), { q, got, done, table } = a, over = done > got.steps.length, [as, setAs] = useState<Kind | undefined>(got.view?.as), v = got.view && { ...got.view, as };
  return (
    <li data-last={last || undefined} className="@container space-y-3.5">
      <p className="enter ml-auto w-fit max-w-[88%] rounded-[18px] rounded-br-[5px] bg-go px-4 py-2.5 font-medium text-white">{q}</p>
      {!over ? <Steps steps={got.steps} done={done} /> : <div className={cx("enter grid gap-x-8 gap-y-3.5", v && table && "@min-[640px]:grid-cols-[minmax(0,4fr)_minmax(0,5fr)]")}>
        <div className="min-w-0 space-y-3">
          <p className="text-[17px] leading-[25px] @min-[640px]:text-[19px] @min-[640px]:leading-[28px]">{got.say}</p>
          {v ? <button type="button" onClick={() => look(v)} className="flex min-h-8 items-center gap-1.5 font-semibold text-go hover:underline">See it on the dashboard<Icon name="arrow" size={16} /></button> : got.steps.length > 0 && path !== "/shop/cash" && <Link href="/shop/cash" className="flex min-h-8 w-fit items-center gap-1.5 font-semibold text-go hover:underline">See it on Cash<Icon name="arrow" size={16} /></Link>}
          {got.steps.length > 0 && <details className="group text-[14px] leading-[20px]"><summary className="inline-flex min-h-8 list-none items-center gap-1 text-dim hover:text-ink [&::-webkit-details-marker]:hidden">How I got this<Icon name="fold" size={15} className="transition-transform group-open:rotate-180" /></summary><div className="pt-3"><Steps steps={got.steps} done={got.steps.length} /><p className="mt-3 text-dim">Vyom follows written rules here, not a language model, so the same question always gets the same answer.</p></div></details>}
        </div>
        {v && table && <div className="min-w-0 rounded-[18px] bg-white p-4 shadow-[0_0_0_1px_var(--color-line)]"><Ways table={table} view={v} set={setAs} className="mb-3 w-fit bg-wash" /><Graph table={table} view={v} small={side} max={5} /></div>}
      </div>}
    </li>
  );
}

const Tool = ({ label, on, children, ...rest }: { label: string; on?: boolean } & React.ButtonHTMLAttributes<HTMLButtonElement>) => <button type="button" aria-label={label} title={label} aria-pressed={on} className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-dim transition-colors hover:bg-ink/6 hover:text-ink" {...rest}>{children}</button>;

/** The chat. A bar along the bottom that opens upwards over the page, or a panel beside it. */
export function Chat() {
  const { data, log, ask, plan, chat, setChat, clear, side, setSide } = useShop(), path = usePathname(), [text, setText] = useState(""), [trouble, setTrouble] = useState(""), field = useRef<HTMLInputElement>(null), feed = useRef<HTMLDivElement>(null), room = useRef<HTMLElement>(null);
  const last = log.at(-1), over = !last || last.done > last.got.steps.length, cash = path === "/shop/cash", start = cash ? (plan === "sample" ? MONEY : plan ? OWN_MONEY : []) : data ? questions(data) : [], open = side || chat, hint = cash ? "Ask about your money" : data ? `Ask about ${data.name}` : "Ask Vyom";
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "/" && !/INPUT|SELECT|TEXTAREA/.test((e.target as HTMLElement).tagName) && !document.querySelector("dialog[open]")) { e.preventDefault(); field.current?.focus(); } if (e.key === "Escape") setChat(false); };
    // Along the bottom it covers part of the page, so a press on the page puts it away.
    const away = (e: PointerEvent) => { if (!room.current?.contains(e.target as Node)) setChat(false); };
    addEventListener("keydown", k); addEventListener("pointerdown", away);
    return () => { removeEventListener("keydown", k); removeEventListener("pointerdown", away); };
  }, [setChat]);
  // The newest question stays at the top of the chat, so its answer is read from the start.
  useEffect(() => { const box = feed.current, turn = box?.querySelector<HTMLElement>("li[data-last]"); if (box && turn) box.scrollTo({ top: turn.offsetTop - 16 }); }, [log.length, over, chat, side]);
  const send = (q: string, aloud?: boolean) => { if (!over) return; setText(""); setTrouble(""); void ask(q, aloud); };
  const chip = "rounded-full bg-white px-4 py-2.5 text-left text-[15px] font-medium leading-[20px] shadow-[0_0_0_1px_var(--color-line)] transition-[background-color,box-shadow] hover:bg-sky hover:shadow-none", chips = (l: string[]) => <div className={cx("flex gap-2", side ? "flex-col items-start" : "flex-wrap")}>{l.map((q) => <button key={q} type="button" onClick={() => send(q)} className={chip}>{q}</button>)}</div>;
  return (
    <section ref={room} aria-label="Ask Vyom" className={side ? "mb-3 mr-3 flex w-[430px] shrink-0 flex-col overflow-hidden rounded-[24px] bg-[#f6f9ff] shadow-[0_0_0_1px_rgb(11_23_56/.07),0_18px_50px_-22px_rgb(11_23_56/.35)]" : "relative z-30 shrink-0 px-3 pb-3 pt-2 sm:px-6 sm:pb-4"}>
      {open && <div className={side ? "flex min-h-0 flex-1 flex-col" : "enter absolute inset-x-3 bottom-[calc(100%-2px)] mx-auto flex max-h-[min(640px,calc(100dvh-210px))] max-w-[1080px] flex-col overflow-hidden rounded-[26px] bg-[#f6f9ff] shadow-[0_0_0_1px_rgb(11_23_56/.08),0_30px_90px_-20px_rgb(11_23_56/.5)] sm:inset-x-6"}>
        <div className="flex h-14 shrink-0 items-center gap-1 pl-5 pr-2.5"><Mark size={20} /><h2 className="ml-1.5 flex-1 text-[16px] font-semibold">Ask Vyom</h2>
          {log.length > 0 && <button type="button" onClick={clear} className="h-10 rounded-full px-3 text-[14px] font-semibold text-dim hover:bg-ink/6 hover:text-ink">Start fresh</button>}
          <Tool label={side ? "Move the chat to the bottom" : "Keep the chat beside the page"} onClick={() => { setSide(!side); setChat(true); }} className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-dim hover:bg-ink/6 hover:text-ink max-xl:hidden"><svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.700" strokeLinejoin="round" aria-hidden><rect x="2.500" y="3.500" width="15" height="13" rx="2.500" /><path d={side ? "M2.500 12h15" : "M12 3.500v13"} /></svg></Tool>
          {!side && <Tool label="Close the chat" onClick={() => setChat(false)}><Icon name="x" size={19} /></Tool>}
        </div>
        <div ref={feed} className="relative min-h-0 flex-1 overflow-y-auto px-5 pb-5 pt-1 text-[15px] leading-[21px] [scrollbar-width:thin]" aria-live="polite">
          {!log.length ? <div className={cx(side && "flex min-h-full flex-col justify-end")}><p className="text-[24px] font-semibold leading-[30px] tracking-[-0.016em]">{cash ? "Ask about your money" : data ? `Ask anything about ${data.name}` : "Add a sales file, then ask away"}</p>{start.length > 0 && <><p className="mb-4 mt-1.5 text-dim">Type it, say it, or start with one of these.</p>{chips(cash ? start : start)}</>}</div>
            : <ul className="space-y-9">{log.map((a, i) => <Turn key={a.id} a={a} last={i === log.length - 1} />)}</ul>}
          {last && over && last.got.next.length > 0 && <div className="enter mt-6">{chips(last.got.next.slice(0, 3))}</div>}
        </div>
      </div>}
      <div className={side ? "shrink-0 p-3" : "mx-auto max-w-[1080px]"}>
        {trouble && <p role="alert" className="enter mb-2 text-center text-[15px] text-bad">{trouble}</p>}
        <form onSubmit={(e) => { e.preventDefault(); if (text.trim()) send(text.trim()); }} className="ask flex h-15 items-center gap-1.5 rounded-full bg-white pl-5 pr-2">
          {!side && <span className="mr-1.5 shrink-0 max-sm:hidden"><Mark size={20} /></span>}
          <input ref={field} value={text} onFocus={() => setChat(true)} onClick={() => setChat(true)} onChange={(e) => { setText(e.target.value); setChat(true); }} maxLength={200} aria-label="Ask Vyom" placeholder={hint} className="h-full min-w-0 flex-1 bg-transparent text-[16px] outline-none placeholder:text-faint" />
          {!open && !log.length && <span className="flex gap-1.5 max-lg:hidden">{start.slice(0, 3).map((q, i) => <button key={q} type="button" onClick={() => send(q)} className={cx("h-10 max-w-[260px] truncate rounded-full bg-wash px-4 text-[14px] font-semibold text-dim transition-colors hover:bg-sky hover:text-ink", i > 1 && "max-xl:hidden")}>{q}</button>)}</span>}
          {!open && log.length > 0 && <button type="button" onClick={() => setChat(true)} className="h-10 shrink-0 rounded-full bg-wash px-4 text-[14px] font-semibold text-go hover:bg-sky">Open chat</button>}
          <Mic disabled={!over} words={setText} say={setTrouble} done={(t) => send(t, true)} />
          <button aria-label="Ask" disabled={!text.trim() || !over} className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-go text-white transition-[background-color,transform] hover:bg-go-2 active:scale-95 disabled:bg-wash-2 disabled:text-faint"><Icon name="arrow" size={20} /></button>
        </form>
      </div>
    </section>
  );
}
