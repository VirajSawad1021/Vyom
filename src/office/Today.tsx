"use client";

import Link from "next/link";
import { useEffect, useMemo, useSyncExternalStore } from "react";
import { ahead as coming, learn, learned, watch } from "@/lib/ahead";
import { daily, range } from "@/lib/board";
import { findings, show, type View } from "@/lib/data";
import { addDays, daysBetween, decide } from "@/lib/engine";
import { count, date, plural, rs, weekday } from "@/lib/format";
import { RECORDS } from "@/lib/records";
import { lower } from "@/lib/say";
import { agenda, filled, latest, lead, main, nameDay, ranks, type Todo } from "@/lib/today";
import { Daily } from "./Daily";
import { Empty } from "./Insights";
import { Ranks } from "./Ranks";
import { Icon, type IconName } from "./icons";
import { useShop } from "./store";
import { Wallets } from "./Wallets";
import { cx } from "./ui";

const SIGN: Record<Todo["id"], IconName> = { short: "cash", late: "undo", due: "down", bill: "cash", approve: "check", order: "bag", arrive: "truck", missing: "pen", stale: "up", start: "cash", look: "search" };
const TONE = { bad: "bg-bad-soft text-bad", warn: "bg-warn-soft text-warn", go: "bg-sky text-go-2" };
const card = "min-w-0 rounded-[20px] bg-white p-5 shadow-[0_0_0_1px_var(--color-line)]";
const more = "flex min-h-9 shrink-0 items-center gap-1 text-[15px] font-semibold text-go hover:underline";

function Row({ x }: { x: Todo }) {
  const { look } = useShop(), style = "group flex w-full items-center gap-3.5 rounded-[14px] px-3 py-3 text-left transition-colors hover:bg-wash";
  const inside = <><span className={cx("grid h-10 w-10 shrink-0 place-items-center rounded-[12px]", TONE[x.tone])}><Icon name={SIGN[x.id]} size={20} /></span><span className="min-w-0 flex-1"><b className="block text-[16px] font-semibold leading-[22px] tracking-[-0.006em]">{x.title}</b><span className="block text-[14px] leading-[20px] text-dim">{x.note}</span></span><span className="flex shrink-0 items-center gap-1 text-[14px] font-semibold text-go"><span className="hidden @min-[520px]/todo:inline">{x.go}</span><Icon name="arrow" size={17} className="transition-transform group-hover:translate-x-0.5" /></span></>;
  return x.to ? <Link href={x.to} className={style}>{inside}</Link> : <button type="button" className={style} onClick={() => (x.view ? look(x.view) : document.getElementById("sales-file")!.click())}>{inside}</button>;
}

type Fact = { name: string; n: string; sub: React.ReactNode; to: string; bad?: boolean };
/** The four numbers to know before opening the door. Each opens what is behind it. */
const Facts = ({ rows }: { rows: Fact[] }) => <ul className="grid grid-cols-2 gap-3 @min-[860px]:grid-cols-[repeat(var(--n),minmax(0,1fr))]" style={{ "--n": rows.length } as React.CSSProperties}>{rows.map((r, i) => <li key={r.name} className={cx("min-w-0", rows.length === 3 && i === 0 && "col-span-2 @min-[860px]:col-span-1")}><Link href={r.to} className={cx(card, "block h-full !p-4 transition-[box-shadow] hover:shadow-[0_0_0_1.5px_var(--color-lit)] sm:!p-5")}><span className="block text-[14px] font-medium leading-[20px] text-dim">{r.name}</span><b className={cx("num mt-1 block truncate text-[clamp(21px,2vw,28px)] font-semibold leading-[34px] tracking-[-0.022em]", r.bad && "text-bad")}>{r.n}</b><span className="block text-[14px] leading-[19px] text-dim">{r.sub}</span></Link></li>)}</ul>;
const turn = (now: number, was: number) => { const n = Math.round((now / was - 1) * 100); return n ? <><b className={cx("font-semibold", n > 0 ? "text-good" : "text-bad")}>{Math.abs(n)}% {n > 0 ? "more" : "less"}</b> than</> : <>The same as</>; };

/** The first page: what happened, what is waiting, and how the week is going. */
export function Today() {
  const { data: t, busy, home, space, plan, store, today, waiting } = useShop(), owner = !home || home.user.role === "owner", seen = useSyncExternalStore(watch, learned, () => 0);
  // What-ifs being tried on the Cash page stay there. This page only counts what is certain.
  const now = useMemo(() => decide(store, { payoutOn: null, cancelled: {} }), [store]), found = useMemo(() => (t ? findings(t) : []), [t]), money = owner && plan ? { store, now } : null, full = !!money && filled(store);
  const sold = useMemo(() => (t ? latest(t, today) : null), [t, today]), m = t && main(t), whole = useMemo(() => t && range(t), [t]);
  const next = useMemo(() => (t && whole ? coming(daily(t, main(t), whole), seen) : null), [t, whole, seen]);
  useEffect(() => { void learn(); }, [next]);
  const { view, best } = useMemo(() => { const by = t && lead(t), view: View | null = by ? { measure: main(t).key, by } : null; return { view, best: t && view ? ranks(t, view, sold?.span ?? null).rows.length : 0 }; }, [t, sold]);
  if (!t && !busy && !full && !waiting) return <Empty />;

  const list = agenda({ cash: money, waiting: owner || home?.user.role === "manager" ? waiting : 0, last: t && !t.sample && sold && whole && owner ? { day: whole.to, today, records: !space.sample && space.file === RECORDS } : null, found, table: t }), word = m && (m.how === "count" ? `${t!.what[0].toUpperCase()}${t!.what.slice(1)}` : m.name), safe = now.room - now.committedSpend;
  const facts: Fact[] = [];
  if (t && m && sold) {
    const day = sold.near === "yesterday" ? "yesterday" : sold.near === "today" ? "so far today" : `on ${date(sold.day)}`;
    facts.push({ name: `${word} ${day}`, n: show(t, m, sold.value), to: "/shop/insights", sub: sold.usual ? <>{turn(sold.value, sold.usual)} a usual {weekday(sold.day)}</> : sold.near ? weekday(sold.day) : `${weekday(sold.day)}, the last day in this file` });
    if (sold.week) facts.push({ name: sold.near ? "Last 7 days" : `7 days to ${date(sold.day)}`, n: show(t, m, sold.week.now), to: "/shop/insights", sub: sold.week.before ? <>{turn(sold.week.now, sold.week.before)} the 7 before</> : "Nothing in the 7 before" });
  } else if (t && m) facts.push({ name: `${word}, all of it`, n: show(t, m, ranks(t, view!).rows.reduce((s, r) => s + r.value, 0)), to: "/shop/insights", sub: "This file has no dates" });
  else if (busy) facts.push({ name: "Your sales", n: "…", to: "/shop/insights", sub: "Opening your file" });
  if (full) {
    facts.push(safe < 0 ? { name: "Short of money", n: rs(-safe), to: "/shop/cash", bad: true, sub: "Hold every order" } : { name: "Safe to spend", n: rs(now.left), to: "/shop/cash", sub: `of the ${rs(store.cash)} you have` });
    if (store.bill.amount > 0) facts.push({ name: "Next bill", n: rs(store.bill.amount), to: "/shop/cash", bad: now.room < 0, sub: `${daysBetween(store.today, store.bill.due) < 0 ? "Was due" : "Due"} ${nameDay(store.bill.due, store.today)}` });
  } else if (t && m && next) facts.push({ name: "Next 7 days", n: `About ${show(t, m, Math.round(next.days.reduce((s, d) => s + d.value, 0)))}`, to: "/shop/insights", sub: `Such guesses were off by ${Math.round(next.miss * 100)}% a day` });

  const things = list.length, only = list.every((x) => x.id === "look"), name = t?.sample ? t.name : home?.user.shop ?? t?.name ?? store.shop, days = whole && sold ? daysBetween(whole.from, sold.day) + 1 : 0;
  // It fills whichever side has room.
  const top = best > 1 && t && view && <section aria-labelledby="best" className={cx(card, "@container/rank")}>
            <h2 id="best" className="mb-3 text-[18px] font-semibold leading-[26px] tracking-[-0.012em]">Top {plural(lower(view.by))}{sold && (sold.near ? ", last 7 days" : `, 7 days to ${date(sold.day)}`)}</h2>
            <Ranks table={t} view={view} span={sold?.span} max={5} />
          </section>;
  return (
    <div className="mx-auto max-w-[1180px] px-4 pb-28 pt-5 md:px-8 lg:pt-9">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <h1 className="min-w-0"><span className="block text-[clamp(30px,3.4vw,46px)] font-semibold leading-[1.06] tracking-[-0.024em]">{!things ? "Nothing is waiting for you" : only ? `${count(things, "thing")} worth a look` : `${count(things, "thing")} for today`}</span><span className="mt-2 block text-[16px] leading-[22px] text-dim">{t?.sample ? <>{name}, a made-up business{full && `, on ${weekday(store.today)} ${date(store.today)}`}</> : `${name}, ${weekday(today)} ${date(today)}`}</span></h1>
        {(home || !t?.sample) && <Link href="/shop/records" className="btn btn-go big shrink-0"><Icon name="plus" size={17} />Add sales</Link>}
      </div>

      {facts.length > 0 && <section aria-label="Numbers for today" className="mt-6"><Facts rows={facts} /></section>}

      <div className="mt-4 grid items-start gap-4 @min-[860px]:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <div className="grid min-w-0 gap-4">
        <section aria-labelledby="todo" className={cx(card, "@container/todo")}>
          <h2 id="todo" className="mb-1.5 text-[18px] font-semibold leading-[26px] tracking-[-0.012em]">{only && things > 0 ? "Look into" : "To do"}</h2>
          {things ? <ul className="-mx-3 -mb-2">{list.map((x, i) => <li key={`${x.id} ${x.title}`} className="enter" style={{ animationDelay: `${i * 45}ms` }}><Row x={x} /></li>)}</ul> : <p className="pb-1 text-[15px] leading-[22px] text-dim">{full ? "No bill is due this week, nobody is late paying you, and there is nothing to approve or order." : "Bills, late payments, sales to approve and what to order show up here when there are any."}</p>}
        </section>
        {things <= 2 && top}
        {owner && <section aria-labelledby="wallets" className={card}>
          <h2 id="wallets" className="text-[18px] font-semibold leading-[26px] tracking-[-0.012em]">Paid by QR or wallet?</h2>
          <p className="mb-4 mt-1 text-[15px] leading-[22px] text-dim">Open a statement to see those payments here.</p>
          <Wallets />
        </section>}
        </div>
        {t && m && view && <div className="grid min-w-0 gap-4">
          {sold && days >= 7 && <section aria-labelledby="days" className={card}>
            <div className="mb-3 flex items-center justify-between gap-3"><h2 id="days" className="text-[18px] font-semibold leading-[26px] tracking-[-0.012em]">Day by day</h2><Link href="/shop/insights" className={more}>All insights<Icon name="arrow" size={16} /></Link></div>
            <Daily table={t} measure={m.key} span={{ from: addDays(whole!.to, -Math.min(13, daysBetween(whole!.from, whole!.to))), to: whole!.to }} small />
            {next && <p className="mt-2.5 text-[13px] leading-[18px] text-dim"><i className="mr-1.5 inline-block h-3 w-3 align-[-1px] rounded-[3px] border-[1.5px] border-dashed border-[#7f9cf0] bg-sky/70" />A guess at the next seven days. The thin line is how far off it may be.</p>}
          </section>}
          {things > 2 && top}
        </div>}
      </div>
    </div>
  );
}
