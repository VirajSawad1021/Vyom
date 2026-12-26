"use client";

import { useState } from "react";
import { DAY, fits } from "@/lib/charts";
import { groupsOf, measures, type Kind, type Table, type View } from "@/lib/data";
import { byDay, type Talk } from "@/lib/chats";
import { Composer, Thread, tool } from "./Answer";
import { Card, Graph, Ways } from "./Graphs";
import { Empty } from "./Insights";
import { Icon } from "./icons";
import { useShop } from "./store";
import { cx, Sheet } from "./ui";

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

/** Older conversations. Beside the chat on a wide screen, and in its place on a smaller one. */
function History({ picked }: { picked: () => void }) {
  const { talks, talk, openTalk, dropTalk, nameTalk, space } = useShop(), [naming, setNaming] = useState<Talk | null>(null), [now] = useState(() => Date.now()), loose = !space.sample && !space.file;
  return (
    <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-3 [scrollbar-width:thin]">
      {!talks.length && <p className="px-2.5 pt-1 text-[15px] leading-[21px] text-dim">Your chats are kept here, so you can come back to them.</p>}
      {byDay(talks, now).map((g) => <div key={g.when} className="mb-3"><h3 className="px-2.5 pb-1 pt-2 text-[13px] font-medium text-dim">{g.when}</h3><ul>{g.talks.map((c) => <li key={c.id} className={cx("group flex items-center rounded-[12px]", c.id === talk ? "bg-sky" : "hover:bg-ink/5")}>
        <button type="button" aria-current={c.id === talk || undefined} onClick={() => { picked(); void openTalk(c); }} className="min-w-0 flex-1 px-2.5 py-2 text-left"><span className="block truncate text-[15px] font-medium leading-[20px]">{c.title ?? c.turns[0].q}</span><span className="block truncate text-[13px] leading-[18px] text-dim">{c.name}</span></button>
        {/* On a computer these take their room only when the row is pointed at or reached by keyboard. */}
        <span className="mr-1 flex shrink-0 [@media(hover:hover)]:w-0 [@media(hover:hover)]:overflow-hidden [@media(hover:hover)]:group-focus-within:w-auto [@media(hover:hover)]:group-hover:w-auto"><button type="button" aria-label={`Rename the chat ${c.title ?? c.turns[0].q}`} title="Rename" onClick={() => setNaming(c)} className="grid h-9 w-8 place-items-center rounded-full text-dim hover:text-ink"><Icon name="pen" size={16} /></button><button type="button" aria-label={`Delete the chat ${c.title ?? c.turns[0].q}`} title="Delete" onClick={() => dropTalk(c)} className="grid h-9 w-8 place-items-center rounded-full text-dim hover:text-bad"><Icon name="bin" size={16} /></button></span>
      </li>)}</ul></div>)}
      <p className="px-2.5 pt-1 text-[13px] leading-[18px] text-dim">{loose ? "This file isn't saved, so its chat is gone when you leave." : talks.length ? "Kept in this browser only." : ""}</p>
      {naming && <Sheet title="Rename chat" go="Save" close={() => setNaming(null)} start={{ name: naming.title ?? naming.turns[0].q }} asks={[{ id: "name", name: "Name", need: true, wide: true }]} save={(v) => nameTalk(naming, v.name.trim())} />}
    </div>
  );
}

/** Talk on one side, charts on the other. The newest answer is drawn large, and any chart can be pinned under it. */
export function Workspace() {
  const { data } = useShop();
  return data ? <Room t={data} /> : <Empty />;
}

function Room({ t }: { t: Table }) {
  const { log, pins, pin, look, clear, talks, talk } = useShop(), [list, setList] = useState<boolean | null>(null), [chosen, setChosen] = useState({ id: 0, newest: 0 }), [ways, setWays] = useState<Record<number, Kind>>({});
  const drawn = log.filter((a) => a.done > a.got.steps.length && a.got.view && a.table), newest = drawn.at(-1)?.id ?? 0;
  // An older answer stays on show until something newer has been asked.
  const now = drawn.find((a) => a.id === chosen.id && chosen.newest === newest) ?? drawn.at(-1), view = now && { ...now.got.view!, ...(ways[now.id] ? { as: ways[now.id] } : {}) }, others = pins.filter((p) => p.id !== now?.id);
  return (
    <div className="flex h-full min-h-0 gap-4 px-3 pb-3 md:px-5 md:pb-5">
      {/* Open by itself where there is room; on a smaller screen it opens over the chat. */}
      <nav aria-label="Older chats" className={cx("min-h-0 w-[232px] shrink-0 flex-col", list === false ? "hidden" : "hidden xl:flex")}><div className="flex h-14 shrink-0 items-center pl-4.5"><h2 className="text-[16px] font-semibold">Chats</h2></div><History picked={() => {}} /></nav>
      <section aria-label="Ask Vyom" className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-[24px] bg-white shadow-[0_0_0_1px_rgb(11_23_56/.07),0_18px_50px_-26px_rgb(11_23_56/.35)] lg:w-[clamp(360px,30%,470px)] lg:flex-none">
        <div className="flex h-14 shrink-0 items-center gap-1 px-2.5"><button type="button" aria-label="Older chats" title="Older chats" aria-expanded={list ?? undefined} onClick={() => setList(matchMedia("(min-width: 1280px)").matches ? list === false : !list)} className={tool}><Icon name="menu" size={20} /></button><h2 className="flex-1 truncate text-[16px] font-semibold">{list ? <span className="xl:hidden">Chats</span> : null}<span className={list ? "max-xl:hidden" : undefined}>{talks.find((c) => c.id === talk)?.title ?? log[0]?.q ?? "New chat"}</span></h2><button type="button" onClick={() => { clear(); if (list) setList(null); }} disabled={!log.length && !list} className="flex h-10 items-center gap-1.5 rounded-full px-3.5 text-[14px] font-semibold text-go hover:bg-wash disabled:text-faint disabled:hover:bg-transparent"><Icon name="plus" size={17} />New chat</button></div>
        {list && <div className="flex min-h-0 flex-1 flex-col xl:hidden"><History picked={() => setList(null)} /></div>}
        <div className={cx("flex min-h-0 flex-1 flex-col", list && "max-xl:hidden")}><Thread split shown={now?.id} show={(id) => setChosen({ id, newest })} />
        <div className="shrink-0 p-3"><Composer /></div></div>
      </section>
      <section aria-label="Charts" className="min-h-0 min-w-0 flex-1 overflow-y-auto pb-6 [scrollbar-width:thin] max-lg:hidden">
        {now && view ? <div key={now.id} className="enter rounded-[24px] bg-white p-5 shadow-[0_0_0_1px_var(--color-line)] xl:p-7">
          <div className="flex flex-wrap items-start justify-between gap-3"><h1 className="max-w-[26ch] text-[clamp(22px,2vw,30px)] font-semibold leading-[1.2] tracking-[-0.018em]">{now.q}</h1><div className="flex gap-2"><Small label={pins.some((p) => p.id === now.id) ? "Pinned" : "Pin"} on={pins.some((p) => p.id === now.id)} onClick={() => pin({ id: now.id, q: now.q, view })}><Pin /></Small><Small label="Open on the dashboard" onClick={() => look(view)} /></div></div>
          <Ways table={now.table!} view={view} set={(k) => { setWays({ ...ways, [now.id]: k }); }} className="mt-4 w-fit bg-wash" />
          <div className="mt-5"><Graph table={now.table!} view={view} big /></div>
        </div> : <><h1 className="px-1 pb-4 pt-2 text-[clamp(22px,2vw,30px)] font-semibold leading-[1.2] tracking-[-0.018em]">{t.name} at a glance<span className="mt-1.5 block text-[16px] font-normal leading-[22px] tracking-normal text-dim">Ask something, and its chart is drawn here.</span></h1><div className="grid gap-4 xl:grid-cols-2">{starters(t).map((s) => <Card key={`${t.name} ${s.title} ${s.view.as}`} title={s.title} first={s.view.as} table={t} view={s.view} />)}</div></>}
        {now && !pins.length && <p className="px-1 pt-4 text-[15px] text-dim">Pin a chart to keep it here while you ask the next question.</p>}
        {others.length > 0 && <><h2 className="px-1 pb-3 pt-7 text-[18px] font-semibold tracking-[-0.012em]">Pinned</h2><ul className="grid gap-4 xl:grid-cols-2">{others.map((p) => <li key={p.id} className="enter min-w-0 rounded-[20px] bg-white p-4 shadow-[0_0_0_1px_var(--color-line)] md:p-5"><div className="mb-3 flex items-start justify-between gap-3"><h3 className="text-[16px] font-semibold leading-[22px]">{p.q}</h3><button type="button" aria-label={`Unpin ${p.q}`} title="Unpin" onClick={() => pin(p)} className="-mr-1.5 -mt-1.5 grid h-9 w-9 shrink-0 place-items-center rounded-full text-dim hover:bg-wash hover:text-ink"><Icon name="x" size={17} /></button></div><Graph table={t} view={p.view} small /></li>)}</ul></>}
      </section>
    </div>
  );
}
