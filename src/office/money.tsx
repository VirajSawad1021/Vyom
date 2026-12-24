"use client";

import { useState } from "react";
import { addDays, nextPayout, owed, type Decision, type Scenario, type Store } from "@/lib/engine";
import { date, day3, rs, short, weekday } from "@/lib/format";
import { Count, cx, Switch } from "./ui";

/** Cash left each day: solid is what stays with you, the outline on top is what the buying list would take. */
export function CashChart({ store, now, tall, dark }: { store: Store; now: Decision; tall?: boolean; dark?: boolean }) {
  const [on, setOn] = useState<number | null>(null);
  const days = now.days.slice(0, 8), spend = now.add.spend;
  const top = Math.max(1, store.reserve * 1.2, ...days.map((d) => d.after + spend));
  const show = on === null ? days.find((d) => d.date === now.tightest) ?? days[0] : days[on];
  const H = (n: number) => `${(Math.max(0, n) / top) * 100}%`;
  return (
    <div>
      <p className="mt-3 flex flex-wrap items-baseline gap-x-2" aria-live="polite"><b className={cx("num font-semibold leading-none tracking-[-0.022em]", tall ? "text-[34px]" : "text-[28px]", show.after < store.reserve && (dark ? "text-[#ff9d8f]" : "text-bad"))}>{rs(show.after)}</b><span className={dark ? "text-white/65" : "text-dim"}>left on {weekday(show.date)}{on === null && ", your lowest day"}</span></p>
      <div className={cx("relative mt-7 flex items-end gap-1", tall ? "h-[240px]" : "h-[132px]")} onMouseLeave={() => setOn(null)}>
        <div aria-hidden className={cx("pointer-events-none absolute inset-x-0 z-10 border-t border-dashed transition-[bottom] duration-500", dark ? "border-white/60" : "border-ink/55")} style={{ bottom: H(store.reserve) }} />
        {days.map((d, i) => (
          <button key={d.date} type="button" aria-label={`${weekday(d.date)}: ${rs(d.after)} left`} onMouseEnter={() => setOn(i)} onFocus={() => setOn(i)} onBlur={() => setOn(null)} className={cx("relative flex h-full flex-1 flex-col items-center justify-end gap-[2px] rounded-[4px]", on === i && (dark ? "bg-white/8" : "bg-wash"))}>
            {tall && <span className="num mb-1 text-[13px] font-semibold">{short(d.after)}</span>}
            {spend > 0 && <span className={cx("bar-up w-full rounded-t-[4px] transition-[height] duration-500 ease-settle", tall ? "max-w-[52px]" : "max-w-[30px]")} style={{ height: H(spend), boxShadow: `inset 0 0 0 1.5px ${dark ? "#8fb0ff" : "#3b74ff"}`, animationDelay: `${i * 40 + 160}ms` }} />}
            <span className={cx("bar-up w-full transition-[height] duration-500 ease-settle", tall ? "max-w-[52px]" : "max-w-[30px]", !spend && "rounded-t-[4px]", d.after < store.reserve ? "bg-[#d9483b]" : d.events.includes("bill") ? (dark ? "bg-white" : "bg-night") : dark ? "bg-[#6f86bd]" : "bg-[#93a7cf]")} style={{ height: H(d.after), animationDelay: `${i * 40}ms` }} />
          </button>
        ))}
      </div>
      <div className={cx("mt-1.5 flex gap-1 border-t pt-1.5", dark ? "border-white/25" : "border-line-2")}>{days.map((d, i) => <span key={d.date} className={cx("flex-1 text-center text-[13px] leading-[17px]", i === 0 ? "font-bold" : dark ? "text-white/65" : "text-dim")}>{day3(d.date)}{d.events.map((e) => <b key={e} className={cx("block text-[12px] font-semibold", dark ? "text-white" : "text-ink")}>{e === "bill" ? "Bill" : "Payout"}</b>)}</span>)}</div>
      <p className={cx("mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[13px]", dark ? "text-white/65" : "text-dim")}><span className="flex items-center gap-1.5"><i className={cx("h-2.5 w-2.5 rounded-[2px]", dark ? "bg-[#6f86bd]" : "bg-[#93a7cf]")} />Stays with you</span><span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-[2px] shadow-[inset_0_0_0_1.5px_#3b74ff]" />Goes on stock</span><span className="flex items-center gap-1.5"><i className={cx("w-3 border-t border-dashed", dark ? "border-white" : "border-ink")} />What you keep aside</span></p>
    </div>
  );
}

/** The sum behind the big number, one line at a time. */
export function Working({ store, now }: { store: Store; now: Decision }) {
  const hoped = Math.max(0, now.room - now.firm), short = now.room - now.committedSpend;
  const rows: [string, number][] = [["Cash you have today", store.cash], ...(hoped ? [["Payout you are counting on", hoped] as [string, number]] : []), [`${weekday(store.bill.due)}'s bill`, -store.bill.amount], ["Kept aside", -store.reserve], ...(now.committedSpend ? [["Stock already ordered", -now.committedSpend] as [string, number]] : [])];
  return (
    <dl className="text-[15px]">
      {rows.map(([k, n], i) => <div key={k} className="enter flex h-[40px] items-center justify-between border-b border-line"><dt className={cx(hoped > 0 && i === 1 && "font-semibold text-warn")}>{k}</dt><dd className="font-medium"><Count value={n} /></dd></div>)}
      <div className="flex h-[52px] items-center justify-between font-semibold"><dt>{short < 0 ? "Short by" : "Safe to spend"}</dt><dd className={cx("text-[22px] tracking-[-0.018em]", short < 0 ? "text-bad" : "text-go")}><Count value={Math.abs(short)} /></dd></div>
    </dl>
  );
}

export function PayoutSwitch({ store, scenario, imagine }: { store: Store; scenario: Scenario; imagine: (s: Partial<Scenario>) => void }) {
  const p = nextPayout(store);
  if (!p) return <p className="text-dim">No payout is on its way.</p>;
  return (
    <div className="flex items-center justify-between gap-4 rounded-[8px] bg-wash px-4 py-3">
      <div className="min-w-0"><p className="font-semibold">What if {p.courier} pays its {rs(owed(p))}?</p>
        {scenario.payoutOn ? <label className="mt-1 flex items-center gap-2 text-dim">It comes on<select className="input !h-8" value={scenario.payoutOn} onChange={(e) => imagine({ payoutOn: e.target.value })}>{Array.from({ length: 8 }, (_, i) => addDays(store.today, i)).map((d) => <option key={d} value={d}>{weekday(d)} {date(d)}</option>)}</select></label> : <p className="text-dim">Due {weekday(p.due)}. It has not arrived, so it is not counted.</p>}</div>
      <Switch on={!!scenario.payoutOn} set={(on) => imagine({ payoutOn: on ? p.due : null })} label={`Count the payout from ${p.courier}`} />
    </div>
  );
}
