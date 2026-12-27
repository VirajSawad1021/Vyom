"use client";

import { useRef, useState } from "react";
import { DAY, fits } from "@/lib/charts";
import { groupsOf, measures, type Kind, type Table, type View } from "@/lib/data";
import { Chips, Composer, Thread, useStarts } from "./Answer";
import { Card, Graph, Ways, chartName } from "./Graphs";
import { Empty } from "./Insights";
import { Grip, useKept } from "./Grip";
import { Icon } from "./icons";
import { Face } from "./Orb";
import { useShop } from "./store";
import { cx } from "./ui";
import { Languages } from "./voice";

/** A few pictures to start from, before anything has been asked. */
function starters(t: Table): { title: string; view: View }[] {
  const m = measures(t)[0], groups = groupsOf(t).filter((c) => c.kind === "group"), [a, b] = groups.filter((c) => !c.made && !measures(t).some((x) => x.how === "share" && x.column === c.name)), out: { title: string; view: View }[] = [];
  if (a) { const v = { measure: m.key, by: a.name }, can = fits(t, v); for (const as of ["river", "bubbles", "race"] as const) if (can.includes(as) && out.length < 2) out.push({ title: `${m.name} by ${a.name.toLowerCase()}`, view: { ...v, as } }); if (!out.length) out.push({ title: `${m.name} by ${a.name.toLowerCase()}`, view: v }); }
  if (b) out.push({ title: `${m.name} by ${b.name.toLowerCase()}`, view: { measure: m.key, by: b.name } });
  if (groups.some((c) => c.name === DAY)) out.push({ title: `${m.name} by day of the week`, view: { measure: m.key, by: DAY } });
  return out;
}

const Small = ({ label, on, children, ...rest }: { label: string; on?: boolean } & React.ButtonHTMLAttributes<HTMLButtonElement>) => <button type="button" aria-pressed={on} className={cx("flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[14px] font-semibold transition-colors", on ? "bg-go text-white hover:bg-go-2" : "bg-wash-2/70 hover:bg-sky")} {...rest}>{children}{label}</button>;
const Pin = () => <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.600" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M5.500 2h5l-.6 4.200L12.500 9h-9l2.600-2.800zM8 9v5" /></svg>;

/** The page to ask from. Before the first question it is all one big question; after that the talk is on one side and its charts on the other. */
export function Workspace() {
  const { data, log } = useShop();
  return !data ? <Empty /> : log.length ? <Room t={data} /> : <Start t={data} />;
}

function Start({ t }: { t: Table }) {
  const list = starters(t).slice(0, 3);
  return (
    <div className="flex min-h-full flex-col px-4 pb-8 md:px-8">
      <section aria-label="Ask Vyom" className="mx-auto flex w-full max-w-[860px] flex-1 flex-col items-center justify-center py-8 text-center">
        <Face size={76} follow />
        <h1 className="mt-5 max-w-[24ch] text-[clamp(28px,3.2vw,46px)] font-semibold leading-[1.08] tracking-[-0.024em]">What do you want to know about {t.name}?</h1>
        <div className="mt-7 w-full max-w-[720px] text-left"><Composer focus /></div>
        <div className="mt-5"><Chips list={useStarts()} middle /></div>
        <Languages className="mt-5" />
      </section>
      {list.length > 0 && <section aria-labelledby="glance" className="mx-auto w-full max-w-[1320px]"><h2 id="glance" className="mb-3 px-1 text-[18px] font-semibold tracking-[-0.012em]">At a glance</h2><div className="grid gap-4 @min-[720px]:grid-cols-2 @min-[1080px]:grid-cols-3">{list.map((s) => <Card key={`${t.name} ${s.title} ${s.view.as}`} title={s.title} first={s.view.as} table={t} view={s.view} />)}</div></section>}
    </div>
  );
}

const USUAL = 44, clamp = (n: number) => Math.min(68, Math.max(28, n));
function Room({ t }: { t: Table }) {
  const { log, pins, pin, look, clear, talks, talk } = useShop(), [chosen, setChosen] = useState({ id: 0, newest: 0 }), [ways, setWays] = useState<Record<number, Kind>>({}), [share, setShare] = useKept("vyom-ask-split", String(USUAL)), [kept, setKept] = useKept("vyom-ask-charts", "yes"), room = useRef<HTMLDivElement>(null), pct = clamp(Number(share) || USUAL), pull = useRef(pct), beside = kept !== "no";
  const drawn = log.filter((a) => a.done > a.got.steps.length && a.got.view && a.table), newest = drawn.at(-1)?.id ?? 0;
  // An older answer stays on show until something newer has been asked.
  const now = drawn.find((a) => a.id === chosen.id && chosen.newest === newest) ?? drawn.at(-1), view = now && { ...now.got.view!, ...(ways[now.id] ? { as: ways[now.id] } : {}) }, others = pins.filter((p) => p.id !== now?.id);
  const draw = (n: number) => { pull.current = clamp(n); room.current!.style.setProperty("--talk", `${pull.current}%`); }, size = (n: number) => { draw(n); setShare(pull.current.toFixed(1)); };
  return (
    <div ref={room} className="flex h-full min-h-0" style={{ "--talk": `${pct}%` } as React.CSSProperties}>
      <section aria-label="Ask Vyom" className={cx("flex min-h-0 min-w-0 flex-1 flex-col bg-white", beside && "lg:w-(--talk) lg:flex-none")}>
        <div className="flex h-15 shrink-0 items-center gap-1 border-b border-line px-4 md:pl-7 md:pr-3"><h2 className="min-w-0 flex-1 truncate text-[16px] font-semibold">{talks.find((c) => c.id === talk)?.title ?? log[0]?.q}</h2><button type="button" onClick={clear} className="flex h-10 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[14px] font-semibold text-go hover:bg-wash"><Icon name="plus" size={17} />New chat</button><button type="button" aria-pressed={beside} title={beside ? "Hide the charts beside the chat" : "Show the charts beside the chat"} onClick={() => setKept(beside ? "no" : "yes")} className={cx("flex h-10 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[14px] font-semibold max-lg:hidden", beside ? "bg-sky text-go-2" : "text-dim hover:bg-wash hover:text-ink")}><Icon name="chart" size={17} />Charts</button></div>
        <Thread page split={beside} shown={now?.id} show={(id) => setChosen({ id, newest })} />
        <div className="shrink-0 px-3 pb-4 pt-1 md:px-7"><div className="mx-auto max-w-[760px]"><Composer focus /></div></div>
      </section>
      {beside && <><Grip label="Room for the chat" value={pct} min={28} max={68} className="-mx-1.5 hidden lg:block" to={(x) => { const r = room.current!.getBoundingClientRect(); draw(((x - r.left) / r.width) * 100); }} done={() => size(pull.current)} nudge={(way) => size(pct + way * 2)} reset={() => size(USUAL)} />
      <section aria-label="Charts" className="@container min-h-0 min-w-0 flex-1 overflow-y-auto border-l border-line p-4 pb-8 [scrollbar-width:thin] max-lg:hidden xl:p-6">
        {now && view ? <div key={now.id} className="enter rounded-[24px] bg-white p-5 shadow-[0_0_0_1px_var(--color-line)] xl:p-7">
          <div className="flex flex-wrap items-start justify-between gap-3"><h1 className="max-w-[26ch] text-[clamp(22px,2vw,30px)] font-semibold leading-[1.2] tracking-[-0.018em]">{now.q}</h1><div className="flex gap-2"><Small label={pins.some((p) => p.id === now.id) ? "Pinned" : "Pin"} on={pins.some((p) => p.id === now.id)} onClick={() => pin({ id: now.id, q: now.q, view })}><Pin /></Small><Small label="Open on the dashboard" onClick={() => look(view)} /></div></div>
          <Ways table={now.table!} view={view} set={(k) => { setWays({ ...ways, [now.id]: k }); }} title={chartName(now.table!, view)} className="mt-4 w-fit bg-wash" />
          <div className="mt-5"><Graph table={now.table!} view={view} big /></div>
        </div> : <><h1 className="px-1 pb-4 pt-2 text-[clamp(22px,2vw,30px)] font-semibold leading-[1.2] tracking-[-0.018em]">{t.name} at a glance<span className="mt-1.5 block text-[16px] font-normal leading-[22px] tracking-normal text-dim">Ask something, and its chart is drawn here.</span></h1><div className="grid gap-4 @min-[720px]:grid-cols-2">{starters(t).map((s) => <Card key={`${t.name} ${s.title} ${s.view.as}`} title={s.title} first={s.view.as} table={t} view={s.view} />)}</div></>}
        {now && !pins.length && <p className="px-1 pt-4 text-[15px] text-dim">Pin a chart to keep it here while you ask the next question.</p>}
        {others.length > 0 && <><h2 className="px-1 pb-3 pt-7 text-[18px] font-semibold tracking-[-0.012em]">Pinned</h2><ul className="grid gap-4 @min-[720px]:grid-cols-2">{others.map((p) => <li key={p.id} className="enter min-w-0 rounded-[20px] bg-white p-4 shadow-[0_0_0_1px_var(--color-line)] md:p-5"><div className="mb-3 flex items-start justify-between gap-3"><h3 className="text-[16px] font-semibold leading-[22px]">{p.q}</h3><button type="button" aria-label={`Unpin ${p.q}`} title="Unpin" onClick={() => pin(p)} className="-mr-1.5 -mt-1.5 grid h-9 w-9 shrink-0 place-items-center rounded-full text-dim hover:bg-wash hover:text-ink"><Icon name="x" size={17} /></button></div><Graph table={t} view={p.view} small /></li>)}</ul></>}
      </section></>}
    </div>
  );
}
