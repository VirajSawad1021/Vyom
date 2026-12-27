"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { Step } from "@/lib/agent";
import { questions } from "@/lib/ask";
import type { Kind } from "@/lib/data";
import { Graph, Ways, chartName } from "./Graphs";
import { Icon } from "./icons";
import { Face, Orb } from "./Orb";
import { useShop, type Asked } from "./store";
import { cx } from "./ui";
import { Aloud, Languages, Mic } from "./voice";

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
function Turn({ a, last, split, wide, on, show }: { a: Asked; last: boolean; split?: boolean; wide?: boolean; on?: boolean; show?: (id: number) => void }) {
  const { look } = useShop(), path = usePathname(), { q, got, done, table } = a, over = done > got.steps.length, [as, setAs] = useState<Kind | undefined>(got.view?.as), v = got.view && { ...got.view, as };
  return (
    <li data-last={last || undefined} className="space-y-3.5">
      <p className="enter ml-auto w-fit max-w-[88%] rounded-[18px] rounded-br-[5px] bg-go px-4 py-2.5 font-medium text-white">{q}</p>
      {!over ? <Steps steps={got.steps} done={done} /> : <div className="enter space-y-3.5">
        <div className="min-w-0 space-y-3">
          <p className="text-[16px] leading-[24px]">{got.say}</p>
          <Aloud text={got.say} />
          {v && split && <button type="button" aria-pressed={on} onClick={() => show?.(a.id)} className={cx("flex h-9 items-center gap-1.5 rounded-full px-3.5 text-[14px] font-semibold transition-colors max-lg:hidden", on ? "bg-sky text-go-2" : "bg-wash-2/70 hover:bg-sky")}><Icon name="chart" size={16} />{on ? "On show" : "Show its chart"}</button>}
          {v ? <button type="button" onClick={() => look(v)} className={cx(split && "lg:hidden", "flex min-h-8 items-center gap-1.5 font-semibold text-go hover:underline")}>See it on the dashboard<Icon name="arrow" size={16} /></button> : got.steps.length > 0 && path !== "/shop/cash" && <Link href="/shop/cash" className="flex min-h-8 w-fit items-center gap-1.5 font-semibold text-go hover:underline">See it on Cash<Icon name="arrow" size={16} /></Link>}
          {got.steps.length > 0 && <details className="group text-[14px] leading-[20px]"><summary className="inline-flex min-h-8 list-none items-center gap-1 text-dim hover:text-ink [&::-webkit-details-marker]:hidden">How I got this<Icon name="fold" size={15} className="transition-transform group-open:rotate-180" /></summary><div className="pt-3"><Steps steps={got.steps} done={got.steps.length} /><p className="mt-3 text-dim">{got.nepali ? "A language model on Hugging Face translated your question and the answer. The figures were taken out first, and put back after. They come from Vyom's written rules." : got.guessed ? "A language model on Hugging Face put your question in simpler words. It saw your column names, not your sales. The figures come from Vyom's written rules." : "Vyom follows written rules here, not a language model, so the same question always gets the same answer."}</p></div></details>}
        </div>
        {v && table && <div className={cx("min-w-0 rounded-[18px] bg-white p-3.5 shadow-[0_0_0_1px_var(--color-line)]", split && "lg:hidden")}><Ways table={table} view={v} set={setAs} title={chartName(table, v)} className="mb-3 w-fit bg-wash" /><Graph table={table} view={v} small={!wide} max={wide ? 8 : 5} /></div>}
      </div>}
    </li>
  );
}

const chip = "rounded-full bg-white px-4 py-2.5 text-left text-[15px] font-medium leading-[20px] shadow-[0_0_0_1px_var(--color-line)] transition-[background-color,box-shadow] hover:bg-sky hover:shadow-none";
const idle = (log: Asked[]) => { const last = log.at(-1); return !last || last.done > last.got.steps.length; };

/** Somewhere to start, for what is open. */
export function useStarts() {
  const { data, plan } = useShop(), path = usePathname();
  return path === "/shop/cash" ? (plan === "sample" ? MONEY : plan ? OWN_MONEY : []) : data ? [...questions(data), ...(path === "/shop/ask" && plan === "sample" ? [MONEY[0]] : [])] : [];
}
export const Chips = ({ list, middle }: { list: string[]; middle?: boolean }) => { const { log, ask } = useShop(), over = idle(log); return <div className={cx("flex flex-wrap gap-2", middle && "justify-center")}>{list.map((q) => <button key={q} type="button" disabled={!over} onClick={() => void ask(q)} className={chip}>{q}</button>)}</div>; };

/** Everything asked so far, or somewhere to start. `page` is the workspace, and `split` means its charts are drawn beside it. */
export function Thread({ page, split, shown, show }: { page?: boolean; split?: boolean; shown?: number; show?: (id: number) => void }) {
  const { data, log, side } = useShop(), cash = usePathname() === "/shop/cash", feed = useRef<HTMLDivElement>(null), last = log.at(-1), over = idle(log), small = !page && !side, start = useStarts();
  // The newest question stays at the top, so its answer is read from the start.
  useEffect(() => { const box = feed.current, turn = box?.querySelector<HTMLElement>("li[data-last]"); if (box && turn) box.scrollTo({ top: turn.offsetTop - 16 }); }, [log.length, over]);
  return (
    <div ref={feed} className={cx("relative min-h-0 flex-1 overflow-y-auto pb-3 pt-4 text-[15px] leading-[21px] [scrollbar-width:thin]", page ? "px-4 md:px-7" : "px-4.5")} aria-live="polite">
      <div className={cx(page && "mx-auto max-w-[760px]", !log.length && !small && "flex min-h-full flex-col justify-end")}>
        {!log.length ? <><p className={cx("font-semibold tracking-[-0.016em]", small ? "text-[19px] leading-[25px]" : "text-[26px] leading-[32px]")}>{cash ? "Ask about your money" : data ? `Ask anything about ${data.name}` : "Add a sales file, then ask away"}</p>{start.length > 0 && <><p className="mb-3.5 mt-1 text-dim">Type it, say it, or start with one of these.</p><Chips list={small ? start.slice(0, 4) : start} /></>}<Languages className="mt-5" /></>
          : <ul className="space-y-8">{log.map((a, i) => <Turn key={a.id} a={a} last={i === log.length - 1} split={split} wide={page} on={shown === a.id} show={show} />)}</ul>}
        {last && over && last.got.next.length > 0 && <div className="enter mt-5"><Chips list={last.got.next.slice(0, small ? 2 : 3)} /></div>}
      </div>
    </div>
  );
}

/** Where a question is typed or spoken. */
export function Composer({ focus }: { focus?: boolean }) {
  const { data, log, ask, setCalling } = useShop(), path = usePathname(), [text, setText] = useState(""), [trouble, setTrouble] = useState(""), field = useRef<HTMLInputElement>(null), over = idle(log), send = (q: string, aloud?: boolean) => { if (!over) return; setText(""); setTrouble(""); void ask(q, aloud); };
  useEffect(() => { if (focus && matchMedia("(pointer: fine)").matches) field.current?.focus(); }, [focus]);
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === "/" && !/INPUT|SELECT|TEXTAREA/.test((e.target as HTMLElement).tagName) && !document.querySelector("dialog[open]")) { e.preventDefault(); field.current?.focus(); } }; addEventListener("keydown", k); return () => removeEventListener("keydown", k); }, []);
  return (
    <>
      {trouble && <p role="alert" className="enter mb-2 px-2 text-[15px] text-bad">{trouble}</p>}
      <form onSubmit={(e) => { e.preventDefault(); if (text.trim()) send(text.trim()); }} className="ask flex h-14 items-center gap-1 rounded-full bg-white pl-5 pr-1.5">
        <input ref={field} value={text} onChange={(e) => setText(e.target.value)} maxLength={200} aria-label="Ask Vyom" placeholder={path === "/shop/cash" ? "Ask about your money" : data ? `Ask about ${data.name}` : "Ask Vyom"} className="h-full min-w-0 flex-1 bg-transparent text-[16px] outline-none placeholder:text-faint" />
        <Mic disabled={!over} words={setText} say={setTrouble} done={(t) => send(t, true)} />
        {!text.trim() && data ? <button type="button" onClick={() => setCalling(true)} disabled={!over} className="flex h-11 shrink-0 items-center gap-1.5 rounded-full bg-go pl-3 pr-4 text-[15px] font-semibold text-white transition-[background-color,transform] hover:bg-go-2 active:scale-95 disabled:bg-wash-2 disabled:text-faint"><Icon name="wave" size={20} />Talk</button> : <button aria-label="Ask" disabled={!text.trim() || !over} className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-go text-white transition-[background-color,transform] hover:bg-go-2 active:scale-95 disabled:bg-wash-2 disabled:text-faint"><Icon name="arrow" size={20} /></button>}
      </form>
    </>
  );
}

export const tool = "grid h-10 w-10 shrink-0 place-items-center rounded-full text-dim transition-colors hover:bg-ink/6 hover:text-ink";
/** The chat on every other page: an orb with a small window, or a panel kept beside the page so it covers nothing. */
export function Chat() {
  const { log, chat, setChat, clear, side, setSide } = useShop();
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") setChat(false); if (e.key === "/" && !/INPUT|SELECT|TEXTAREA/.test((e.target as HTMLElement).tagName) && !document.querySelector("dialog[open]")) { e.preventDefault(); setChat(true); } };
    addEventListener("keydown", k);
    return () => removeEventListener("keydown", k);
  }, [setChat]);
  const inside = <>
    <div className="flex h-14 shrink-0 items-center pl-4 pr-2">{side ? <Face size={30} follow /> : <span className="sm:hidden"><Face size={30} /></span>}<h2 className="ml-2 flex-1 text-[16px] font-semibold sm:ml-1">{side ? <span className="ml-1.5">Ask Vyom</span> : "Ask Vyom"}</h2>
      {log.length > 0 && <button type="button" onClick={clear} aria-label="New chat" title="New chat" className={tool}><Icon name="plus" size={19} /></button>}
      <Link href="/shop/ask" aria-label="Open the workspace" title="Open the workspace" className={tool}><svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.700" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M11 3h4v4M15 3l-5 5M7 15H3v-4M3 15l5-5" /></svg></Link>
      <button type="button" aria-label={side ? "Back to the orb" : "Keep the chat beside the page"} title={side ? "Back to the orb" : "Keep the chat beside the page"} onClick={() => { setSide(!side); setChat(!side ? false : true); }} className={cx(tool, "max-xl:hidden")}>{side ? <Icon name="x" size={18} /> : <svg width="19" height="19" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.700" strokeLinejoin="round" aria-hidden><rect x="2.500" y="3.500" width="15" height="13" rx="2.500" /><path d="M12 3.500v13" /></svg>}</button>
      {!side && <button type="button" aria-label="Close" title="Close" onClick={() => setChat(false)} className={tool}><Icon name="x" size={18} /></button>}
    </div>
    <Thread />
    <div className="shrink-0 p-3 pt-1.5"><Composer focus={!side} /></div>
  </>;
  if (side) return <section aria-label="Ask Vyom" className="mb-3 mr-3 flex w-[400px] shrink-0 flex-col overflow-hidden rounded-[24px] bg-[#f6f9ff] shadow-[0_0_0_1px_rgb(11_23_56/.07),0_18px_50px_-22px_rgb(11_23_56/.35)]">{inside}</section>;
  return <Orb open={chat} press={() => setChat(!chat)}><section aria-label="Ask Vyom" className="enter flex max-h-[56dvh] w-full flex-col overflow-hidden rounded-[24px] bg-[#f6f9ff] shadow-[0_0_0_1px_rgb(11_23_56/.08),0_26px_70px_-18px_rgb(11_23_56/.5)] sm:max-h-[min(470px,var(--room))] sm:w-[min(372px,50vw)]">{inside}</section></Orb>;
}
