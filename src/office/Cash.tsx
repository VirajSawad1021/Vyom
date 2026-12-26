"use client";

import { BACKEND } from "@/lib/edition";
import { Fragment, useState } from "react";
import { toCsv } from "@/lib/csv";
import { addDays, daysBetween, nextPayout, owed, type Line, type Payout, type Store } from "@/lib/engine";
import { count, date, rs, weekday } from "@/lib/format";
import { lower, reason, reminder, sentence } from "@/lib/say";
import { AddSheet, Orders, Products, type Adding } from "./Stock";
import { Thumb } from "./Thumb";
import { Icon } from "./icons";
import { CashChart, PayoutSwitch, Working } from "./money";
import { useShop } from "./store";
import { Btn, Count, cx, save, Sheet, Split, SPLIT } from "./ui";

/** A number inside a sentence, wide enough for what is in it. */
const Fill = ({ value, set, label }: { value: number; set: (n: number) => void; label: string }) => { const s = value.toLocaleString("en-IN"); return <span className="fill inline-flex items-center px-3">Rs.&nbsp;<input inputMode="numeric" aria-label={label} className="num bg-transparent font-semibold outline-none" style={{ width: `${Math.max(1.4, s.length - 0.2)}ch` }} value={value ? s : ""} placeholder="0" onChange={(e) => set(Number(e.target.value.replace(/\D/g, "").slice(0, 8)))} onFocus={(e) => e.target.select()} /></span>; };
const Part = ({ id, title, more, children }: { id?: string; title: string; more?: React.ReactNode; children: React.ReactNode }) => <section id={id} className="min-w-0 scroll-mt-6"><div className="mb-1 flex min-h-10 items-center justify-between gap-3"><h2 className="text-[22px] font-semibold tracking-[-0.014em]">{title}</h2>{more}</div>{children}</section>;
const link = "text-[15px] font-semibold text-go hover:underline";

function Why({ line }: { line: Line }) {
  const { product: p, demand: d, held } = line;
  return (
    <div className="enter space-y-3 pb-5 pl-[64px] text-[15px] leading-[22px]">
      <div><Split of={d} className="h-3" /><p className="num mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[14px]">{SPLIT.map(([k, name, look]) => <span key={k} className="flex items-center gap-1.5"><i className={cx("h-2.5 w-2.5 rounded-[2px]", look)} />{d[k]} {name.toLowerCase()}</span>)}</p></div>
      <p>{d.ordered} ordered. {p.stock === null ? `About ${d.kept} will stay sold. Add a stock count to see how many you need.` : `About ${d.kept} will stay sold. You have ${p.stock} on the shelf, so you need ${d.gap}.`}{held && (held.swaps.length ? ` Buying ${held.units} more means buying ${held.swaps.map((s) => `${s.units} fewer ${lower(s.name)}`).join(" and ")}, which would earn ${rs(held.loses)} less.` : ` There is money for ${held.units} more, but they would not earn you anything.`)}</p>
      {d.cancelled !== d.observedCancelled && <p className="text-warn">You are testing {d.cancelled} cancelled. Your records show {d.observedCancelled}.</p>}
      {d.open > 0 && <p className="text-dim">{count(d.open, "newer piece")} can still come back, so {d.open === 1 ? "it is" : "they are"} not counted.</p>}
      {d.ordered > 0 && d.ordered < 20 && <p className="text-dim">Only {count(d.ordered, "piece")} on record, so this is a rough guess.</p>}
    </div>
  );
}

function List({ add }: { add: (k: Adding) => void }) {
  const { store, now, pieces, guess, order, arrive, imagine } = useShop(), [open, setOpen] = useState<string | null>(null), ordered = now.lines.filter((l) => l.committed);
  const download = () => save("vyom-buying-list.csv", toCsv([["status", "supplier", "sku", "product", "quantity", "unit_cost_npr", "total_npr"], ...now.lines.filter((l) => l.add).map((l) => ["draft", l.product.supplier, l.product.sku, l.product.name, l.add, l.product.cost!, l.add * l.product.cost!])]));
  return (
    <Part id="buy" title={pieces ? "What to buy with it" : ordered.length ? "Your order is placed" : now.lines.length ? (store.orders.length ? "Nothing to buy today" : "What did you sell?") : "What do you sell?"} more={pieces > 0 && <button type="button" className={link} onClick={download}>Download list</button>}>
      {!now.lines.length && <div className="py-2 text-[16px] leading-[24px]"><p className="max-w-[46ch] text-dim">Add your products, with what each costs and earns you. Vyom then works out what to restock with the money that is safe.</p><Btn go icon="plus" className="big mt-4" onClick={() => add("product")}>Add a product</Btn></div>}
      {now.lines.length > 0 && !store.orders.length && <div className="pb-4 pt-2 text-[16px] leading-[24px]"><p className="max-w-[46ch] text-dim">Vyom needs your orders to see what stays sold. Add them one by one, or upload a list under Orders below.</p><Btn go icon="plus" className="big mt-4" onClick={() => add("order")}>Add an order</Btn></div>}
      <ul>{now.lines.map((l) => {
        const { product: p, add: n } = l, on = open === p.sku;
        return <Fragment key={p.sku}><li className="border-t border-line first:border-0"><button type="button" aria-expanded={on} onClick={() => setOpen(on ? null : p.sku)} className="-mx-3 flex w-[calc(100%+24px)] items-center gap-4 rounded-[12px] px-3 py-3.5 text-left hover:bg-wash"><Thumb sku={p.sku} size={48} /><span className="min-w-0 flex-1"><span className={cx("block text-[18px] font-semibold leading-[24px]", !n && "text-dim")}>{n ? <><span key={n} className="flash num rounded-[5px] text-go">{n}</span> {lower(p.name)}</> : p.name}</span><span className="block text-[15px] leading-[20px] text-dim">{!n && !l.committed && !l.missing.length && l.demand.gap! >= p.pack && now.left < p.pack * p.cost! ? `You need ${l.demand.gap}, once there is money for it` : reason(l)}</span></span>{n > 0 && <span className="num text-[17px] font-semibold">{rs(n * p.cost!)}</span>}<Icon name="fold" size={18} className={cx("shrink-0 text-dim transition-transform", on && "rotate-180")} /></button>{on && <Why line={l} />}</li></Fragment>;
      })}</ul>
      {pieces > 0 && <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-[15px]">{guess ? <p className="text-warn">This counts a payout that has not arrived, so you can&rsquo;t order it yet. <button type="button" className="font-semibold underline underline-offset-3" onClick={() => imagine({ payoutOn: null })}>Stop counting it</button></p> : <><Btn go className="big" onClick={order}>Mark as ordered</Btn><p className="text-dim">{rs(now.add.spend)} in all. It should earn {rs(now.add.gain)}.</p></>}</div>}
      {ordered.length > 0 && <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-[15px]"><Btn className="big" onClick={arrive}>It&rsquo;s here and paid for</Btn><p className="text-dim">Puts {ordered.map((l) => `${l.committed} ${lower(l.product.name)}`).join(" and ")} on your shelf.</p></div>}
    </Part>
  );
}

/** A message to copy. The owner sends it, in whichever app they talk to that person. */
function Remind({ p }: { p: Payout }) {
  const { store, tell } = useShop(), [text, setText] = useState(() => reminder(p, store));
  return <div className="enter pb-4"><textarea aria-label={`Reminder for ${p.courier}`} value={text} onChange={(e) => setText(e.target.value)} className="field-sizing-content min-h-24 w-full resize-none rounded-[14px] border border-line-2 bg-white p-3.5 text-[16px] leading-[24px]" /><div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1"><Btn onClick={() => navigator.clipboard.writeText(text).then(() => tell("The message is copied. Paste it where you talk to them."), () => tell("It could not be copied. Select the words and copy them yourself.", { bad: true }))}>Copy message</Btn><span className="text-[14px] text-dim">Vyom doesn&rsquo;t send it.</span></div></div>;
}

function Waiting({ add }: { add: (k: Adding) => void }) {
  const { store, receive } = useShop(), [part, setPart] = useState<Payout | null>(null), [remind, setRemind] = useState(""), list = store.payouts.filter((p) => owed(p) > 0).sort((a, b) => a.due.localeCompare(b.due));
  return (
    <Part id="owed" title="Money on its way" more={<button type="button" className={link} onClick={() => add("payout")}>Add one</button>}>
      <ul>{list.map((p) => { const late = daysBetween(p.due, store.today); return <li key={p.id} className="border-t border-line first:border-0"><div className="flex min-h-[68px] items-center gap-4 py-2.5"><span className="min-w-0 flex-1"><b className="block text-[17px] font-semibold leading-[23px]">{p.courier}</b><span className={cx("text-[15px]", late > 0 ? "text-warn" : "text-dim")}>{late > 0 ? `${count(late, "day")} late` : late ? `Due ${weekday(p.due)}` : "Due today"} <span className="text-dim">{p.id}</span></span><span className="flex flex-wrap gap-x-4"><button type="button" className="min-h-8 text-[14px] font-semibold text-go hover:underline" aria-label={`Part of ${p.id} was paid`} onClick={() => setPart(p)}>Part was paid</button><button type="button" className="min-h-8 text-[14px] font-semibold text-go hover:underline" aria-expanded={remind === p.id} aria-label={`Write a reminder to ${p.courier} about ${p.id}`} onClick={() => setRemind(remind === p.id ? "" : p.id)}>Write a reminder</button></span></span><span className="num text-right text-[17px] font-semibold">{rs(owed(p))}{p.received > 0 && <span className="block text-[13px] font-normal text-dim">{rs(p.received)} paid</span>}</span><Btn className="big" aria-label={`Payout ${p.id} arrived`} onClick={() => receive(p)}>It arrived</Btn></div>{remind === p.id && <Remind p={p} />}</li>; })}</ul>
      {part && <Sheet title={`Part paid by ${part.courier}`} go="Add to cash" close={() => setPart(null)} start={{ paid: "" }} note={`${rs(owed(part))} is still owed.`} asks={[{ id: "paid", name: "Paid now, Rs.", type: "number", need: true, min: 1, wide: true }]} check={(v) => Number(v.paid) > owed(part) ? `That is more than the ${rs(owed(part))} still owed.` : null} save={(v) => receive(part, Math.floor(Number(v.paid)))} />}
      {!list.length && <p className="max-w-[46ch] py-2 text-[16px] leading-[24px] text-dim">Money a courier, a card machine or a customer still owes you. It counts as cash only once you say it arrived.</p>}
    </Part>
  );
}

/** What is behind the plan, closed until it is wanted. */
function Fold({ title, note, children }: { title: string; note: string; children: React.ReactNode }) {
  const [on, setOn] = useState(false);
  return <section className="border-t border-line"><button type="button" aria-expanded={on} onClick={() => setOn(!on)} className="flex min-h-[72px] w-full items-center gap-4 text-left"><span className="flex-1"><b className="block text-[18px] font-semibold leading-[24px]">{title}</b><span className="text-[15px] text-dim">{note}</span></span><Icon name="fold" size={22} className={cx("shrink-0 text-dim transition-transform", on && "rotate-180")} /></button>{on && <div className="enter pb-8">{children}</div>}</section>;
}

function Behind() {
  const { store, scenario, now, imagine } = useShop(), [sku, setSku] = useState(""), test = now.lines.find((l) => l.product.sku === sku) ?? now.lines[0], best = Math.max(1, now.basket.gain, now.baseline.gain);
  const cancel = (n: number) => { const next = { ...scenario.cancelled }; if (n === test.demand.observedCancelled) delete next[test.product.sku]; else next[test.product.sku] = n; imagine({ cancelled: next }); };
  return (
    <div className="grid gap-x-16 gap-y-10 text-[15px] leading-[22px] md:grid-cols-2">
      <Working store={store} now={now} />
      {test && <div className="space-y-8">
        <div><p className="mb-3 font-semibold">What each way of buying would earn</p>{([["This list", now.basket.gain, "bg-go"], ["Buying whatever was ordered most", now.baseline.gain, "bg-[#93a7cf]"]] as const).map(([name, n, look]) => <div key={name} className="mb-3"><p className="mb-1 flex justify-between gap-4"><span>{name}</span><b className="font-semibold"><Count value={n} /></b></p><span className={cx("bar-out block h-3 rounded-[4px] transition-[width] duration-500 ease-settle", look)} style={{ width: `${(n / best) * 100}%` }} /></div>)}<p className="text-dim">Vyom checks every mix of packs that fits the money, and keeps the one that earns most.</p></div>
        <div><label>What if <b className="num font-semibold">{test.demand.cancelled} of {test.demand.ordered}</b> <select className="pick mx-1 !h-9 !text-[15px]" aria-label="Product to test" value={test.product.sku} onChange={(e) => setSku(e.target.value)}>{now.lines.map((l) => <option key={l.product.sku} value={l.product.sku}>{lower(l.product.name)}</option>)}</select> get cancelled?</label>
          <input type="range" className="slide mt-3" min={0} max={Math.max(1, test.demand.ordered)} disabled={!test.demand.ordered} value={test.demand.cancelled} style={{ "--at": `${(test.demand.cancelled / Math.max(1, test.demand.ordered)) * 100}%` } as React.CSSProperties} aria-label={`Cancelled ${lower(test.product.name)}`} aria-valuetext={`${test.demand.cancelled} of ${test.demand.ordered}`} onChange={(e) => cancel(Number(e.target.value))} />
          <p className="min-h-6 text-dim">{test.demand.cancelled === test.demand.observedCancelled ? "This is what your records show." : <>Your records show {test.demand.observedCancelled}. <button type="button" className="font-semibold text-go hover:underline" onClick={() => cancel(test.demand.observedCancelled)}>Go back</button></>}</p></div>
      </div>}
    </div>
  );
}

/** One page for money: what is safe today, what to buy with it, and what is still to come. */
export function Cash() {
  const { plan, store, scenario, now, edit, imagine, home, saved, openSample, openOwn, setSigning, restart, guess } = useShop(), payout = nextPayout(store), [adding, setAdding] = useState<Adding | null>(null);
  if (!plan) return (
    <div className="mx-auto flex min-h-full max-w-[640px] flex-col items-center justify-center px-5 py-10 text-center">
      <h1 className="text-[clamp(30px,3.6vw,46px)] font-semibold leading-[1.08] tracking-[-0.02em]">This sample only has sales</h1>
      <p className="mt-4 max-w-[46ch] text-[18px] leading-[26px] text-dim">Cash needs three numbers: what you have, your next bill, and what you never want to touch. See it filled in for a clothes shop, or try it with your own.</p>
      <div className="mt-7 flex flex-wrap justify-center gap-3"><Btn go className="big" onClick={() => openSample("clothes")}>Open the clothes shop</Btn><Btn className="big" onClick={openOwn}>Use my own numbers</Btn></div>
    </div>
  );
  const set = (s: Partial<Store>) => edit((o) => ({ ...o, ...s })), short = now.room - now.committedSpend, start = !store.cash && !store.bill.amount && !store.products.length;
  return (
    <div className="mx-auto max-w-[1160px] px-5 pb-12 pt-6 md:px-8 md:pt-10">
      <div>
        {start ? <p className="text-[clamp(32px,4.6vw,64px)] font-semibold leading-[1.04] tracking-[-0.026em]">How much cash do you have today?</p>
          : <p className="text-[clamp(32px,4.6vw,64px)] font-semibold leading-[1.04] tracking-[-0.026em]" role="heading" aria-level={1}>{short < 0 ? <>You are <span className="text-bad"><Count value={-short} /></span> short</> : <><span className="text-go"><Count value={now.left} /></span>{guess && payout ? ` to spend, if ${payout.courier} pays` : " is safe to spend today"}</>}</p>}
        <p className="mt-6 flex flex-wrap items-center gap-x-2 gap-y-2.5 text-[18px] leading-[26px]">You have<Fill label="Cash today" value={store.cash} set={(cash) => set({ cash })} />in cash. A bill of<Fill label="Next bill" value={store.bill.amount} set={(amount) => set({ bill: { ...store.bill, amount } })} />is due<span className="whitespace-nowrap"><select className="pick !h-11 !rounded-[10px] !bg-sky !text-[18px] !text-go-2" aria-label="Bill is due" value={store.bill.due < store.today ? store.today : store.bill.due} onChange={(e) => set({ bill: { ...store.bill, due: e.target.value } })}>{Array.from({ length: 15 }, (_, i) => addDays(store.today, i)).map((d, i) => <option key={d} value={d}>{i ? `${weekday(d)} ${date(d)}` : "today"}</option>)}</select>.</span>Always keep<Fill label="Always keep aside" value={store.reserve} set={(reserve) => set({ reserve })} />aside.</p>
        <p className="mt-4 text-[16px] leading-[24px] text-dim" aria-live="polite">{start ? "Fill in the three numbers above. You can change them any time." : sentence(store, scenario, now)} {plan === "sample" ? <>This business is made up. <button type="button" className="font-semibold text-go hover:underline" onClick={restart}>Start it again</button></> : !home ? BACKEND && <button type="button" className="font-semibold text-go hover:underline" onClick={() => setSigning("new")}>Save it to my account</button> : saved === "failed" ? <span className="font-semibold text-bad">Not saved. Vyom&rsquo;s server did not answer. Your next change tries again.</span> : saved ? <span>{saved === "saving" ? "Saving" : "Saved."}</span> : null}</p>
      </div>
      <div className="mt-12 grid gap-x-16 gap-y-12 @min-[860px]:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <div className="space-y-14"><List add={setAdding} /><Waiting add={setAdding} /></div>
        <div>
          {!start && <Part title="Your next eight days"><CashChart store={store} now={now} /><div className="mt-5"><PayoutSwitch store={store} scenario={scenario} imagine={imagine} /></div></Part>}
        </div>
      </div>
      <div className="mt-14 border-b border-line">
        <Fold title="Products, prices and stock" note={store.products.length ? `${count(store.products.length, "product")}. Count your shelf and check your prices.` : "Nothing here yet."}><Products add={() => setAdding("product")} /></Fold>
        <Fold title="Orders" note={store.orders.length ? `${count(store.orders.length, "order")}, and how each one ended.` : "Upload a list, or add them one by one."}><Orders add={() => setAdding("order")} /></Fold>
        <Fold title="How this adds up" note="The sum behind the number, and why this list."><Behind /></Fold>
      </div>
      {adding && <AddSheet kind={adding} close={() => setAdding(null)} />}
    </div>
  );
}
