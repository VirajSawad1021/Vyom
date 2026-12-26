"use client";

import { useMemo, useRef, useState } from "react";
import { importOrders, ordersCsv, type Imported } from "@/lib/csv";
import { addDays, type OrderLine, type Status } from "@/lib/engine";
import { count, date } from "@/lib/format";
import { Thumb } from "./Thumb";
import { Icon } from "./icons";
import { useShop } from "./store";
import { Btn, cx, Known, save, Sheet } from "./ui";

export type Adding = "order" | "payout" | "product";
const RESULT: Record<Status, [string, string]> = { kept: ["Stayed sold", "bg-good-soft text-good"], returned: ["Sent back", "bg-wash-2 text-dim"], cancelled: ["Cancelled", "bg-bad-soft text-bad"], open: ["Too early to say", "bg-sky text-go-2"] };
const ALL = Object.keys(RESULT) as Status[];

export function AddSheet({ kind, close }: { kind: Adding; close: () => void }) {
  const { store, act } = useShop(), today = store.today;
  if (kind === "order") return <Sheet title="Add an order" go="Add order" close={close} start={{ sku: store.products[0].sku, units: "1", channel: "Cash on delivery", date: today, status: "open" }}
    asks={[{ id: "sku", name: "Product", type: "select", options: store.products.map((p) => [p.sku, p.name]), wide: true }, { id: "units", name: "Pieces", type: "number", need: true, min: 1 }, { id: "date", name: "Date", type: "date", need: true, max: today }, { id: "channel", name: "Sold through", type: "select", options: [["Cash on delivery", "Cash on delivery"], ["In store", "In store"]] }, { id: "status", name: "How it ended", type: "select", options: ALL.map((s) => [s, RESULT[s][0]]) }]}
    save={(v) => { let n = store.orders.filter((o) => o.sku === v.sku).length + 1; const id = () => `${v.sku}-${String(n).padStart(3, "0")}`; while (store.orders.some((o) => o.orderId === id())) n++; const orderId = id(); act(`Order ${orderId} added.`, (s) => ({ ...s, orders: [...s.orders, { orderId, lineId: "1", sku: v.sku, units: Math.floor(Number(v.units)), date: v.date, channel: v.channel, status: v.status as Status }] })); }} />;
  if (kind === "payout") return <Sheet title="Money on its way" go="Add it" close={close} start={{ courier: "", net: "", due: addDays(today, 3), order: "" }}
    asks={[{ id: "courier", name: "Who owes it", need: true, wide: true, hint: "A customer, a courier or a card company." }, { id: "net", name: "Amount, Rs.", type: "number", need: true, min: 1, hint: "After any fee." }, { id: "due", name: "Expected on", type: "date", need: true }, { id: "order", name: "Order number", hint: "Optional.", wide: true }]}
    save={(v) => { const n = 1 + Math.max(0, ...store.payouts.map((p) => Number(p.id.replace(/\D/g, "")))); act(`${v.courier.trim()} added.`, (s) => ({ ...s, payouts: [...s.payouts, { id: `C-${n}`, courier: v.courier.trim(), due: v.due, received: 0, orders: [{ orderId: v.order.trim() || "Not given", net: Math.floor(Number(v.net)) }] }] })); }} />;
  return <Sheet title="Add a product" go="Add product" close={close} start={{ name: "", sku: "", supplier: "", cost: "", contribution: "", stock: "", pack: "1" }}
    asks={[{ id: "name", name: "Name", need: true, wide: true }, { id: "sku", name: "Short code", need: true, hint: "For example HDY." }, { id: "supplier", name: "Supplier" }, { id: "cost", name: "Costs you, Rs.", type: "number", min: 0 }, { id: "contribution", name: "Earns you, Rs.", type: "number", min: 0, hint: "What is left after costs." }, { id: "stock", name: "On the shelf", type: "number", min: 0 }, { id: "pack", name: "Sold in packs of", type: "number", need: true, min: 1 }]}
    check={(v) => (store.products.some((p) => p.sku.toLowerCase() === v.sku.trim().toLowerCase()) ? `The code ${v.sku.trim()} is already used.` : null)}
    save={(v) => { const n = (x: string) => (x === "" ? null : Math.floor(Number(x))); act(`${v.name.trim()} added.`, (s) => ({ ...s, products: [...s.products, { sku: v.sku.trim().toUpperCase(), name: v.name.trim(), supplier: v.supplier.trim(), cost: n(v.cost), contribution: n(v.contribution), stock: n(v.stock), pack: n(v.pack)! }] })); }} />;
}

const COLS = [["stock", "On the shelf"], ["cost", "Costs you, Rs."], ["contribution", "Earns you, Rs."], ["pack", "Pack of"]] as const;
export function Products({ add }: { add: () => void }) {
  const { store, edit, act } = useShop();
  const set = (sku: string, k: (typeof COLS)[number][0], v: number | null) => edit((s) => ({ ...s, products: s.products.map((p) => (p.sku === sku ? { ...p, [k]: v } : p)) }));
  const drop = (sku: string, name: string) => act(`${name} removed, with its orders.`, (s) => ({ ...s, products: s.products.filter((p) => p.sku !== sku), orders: s.orders.filter((o) => o.sku !== sku), committed: Object.fromEntries(Object.entries(s.committed).filter(([k]) => k !== sku)) }));
  return (
    <div className="text-[15px] leading-[21px]">
      <ul className="space-y-6">{store.products.map((p) => (
        <li key={p.sku} className="grid items-end gap-x-6 gap-y-3 md:grid-cols-[minmax(180px,1fr)_auto]">
          <span className="flex items-center gap-3"><Thumb sku={p.sku} size={44} /><span className="min-w-0 flex-1"><b className="block text-[17px] font-semibold">{p.name}</b><span className="block truncate text-dim">{p.supplier || p.sku}</span></span><button type="button" aria-label={`Remove ${p.name}`} title="Remove" onClick={() => drop(p.sku, p.name)} className="grid h-10 w-10 place-items-center rounded-full text-dim hover:bg-bad-soft hover:text-bad md:hidden"><Icon name="bin" size={18} /></button></span>
          <span className="grid grid-cols-2 gap-3 sm:grid-cols-4 md:flex md:items-end">{COLS.map(([k, n]) => <label key={k} className="block"><span className="mb-1 block text-[14px] text-dim">{n}</span><Known label={`${p.name}: ${n}`} min={k === "pack" ? 1 : 0} value={p[k]} set={(v) => set(p.sku, k, k === "pack" ? v ?? 1 : v)} /></label>)}<button type="button" aria-label={`Remove ${p.name}`} title="Remove" onClick={() => drop(p.sku, p.name)} className="grid h-10 w-10 place-items-center rounded-full text-dim hover:bg-bad-soft hover:text-bad max-md:hidden"><Icon name="bin" size={18} /></button></span>
        </li>
      ))}</ul>
      <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-3"><Btn icon="plus" className="big" onClick={add}>Add a product</Btn><p className="max-w-[62ch] flex-1 basis-[280px] text-dim">&ldquo;Earns you&rdquo; is what is left from one sale after the product, delivery and packing are paid. Leave a box empty if you don&rsquo;t know it yet.</p></div>
    </div>
  );
}

export function Orders({ add }: { add: () => void }) {
  const { store, act, plan } = useShop(), file = useRef<HTMLInputElement>(null);
  const [find, setFind] = useState(""), [status, setStatus] = useState<Status | "">(""), [max, setMax] = useState(8), [report, setReport] = useState<Imported | null>(null), [error, setError] = useState("");
  const names = useMemo(() => new Map(store.products.map((p) => [p.sku, p.name])), [store.products]);
  const rows = store.orders.filter((o) => (!status || o.status === status) && find.toLowerCase().split(/\s+/).every((w) => `${o.orderId} ${names.get(o.sku)} ${o.channel}`.toLowerCase().includes(w))).sort((a, b) => b.date.localeCompare(a.date) || a.orderId.localeCompare(b.orderId));
  const change = (o: OrderLine, to: Status) => act(`${o.orderId} is now "${RESULT[to][0].toLowerCase()}".`, (s) => ({ ...s, orders: s.orders.map((x) => (x.orderId === o.orderId && x.lineId === o.lineId ? { ...x, status: to } : x)) }));
  const read = async (f?: File) => {
    if (!f) return;
    setReport(null);
    setError("");
    try {
      if (f.size > 5_000_000) throw new Error("This file is over 5 MB. Export a shorter period and try again.");
      const done = importOrders(store, await f.text());
      if (done.report.added || done.report.updated) act(`${count(done.report.added + done.report.updated, "order")} added or updated.`, () => done.store, { cancelled: {} });
      setReport(done.report);
    } catch (e) { setError(e instanceof Error ? e.message : "This file could not be read."); }
    file.current!.value = "";
  };
  return (
    <div className="text-[15px] leading-[21px]">
      <div className="flex flex-wrap items-center gap-2.5">
        <label className="relative min-w-[200px] flex-1"><Icon name="search" size={17} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-faint" /><input type="search" className="input !h-11 w-full !rounded-full !pl-10 !text-[16px]" placeholder="Find an order" aria-label="Find an order" value={find} onChange={(e) => { setFind(e.target.value); setMax(8); }} /></label>
        <select className="pick !h-11 !text-[15px]" aria-label="How it ended" value={status} onChange={(e) => { setStatus(e.target.value as Status | ""); setMax(8); }}><option value="">All of them</option>{ALL.map((s) => <option key={s} value={s}>{RESULT[s][0]}</option>)}</select>
        <input ref={file} type="file" accept=".csv,text/csv" className="sr-only" tabIndex={-1} aria-label="Orders file" onChange={(e) => void read(e.target.files?.[0])} />
        {store.products.length > 0 && <Btn className="big" icon="plus" onClick={add}>Add</Btn>}<Btn className="big" icon="up" onClick={() => file.current!.click()}>Upload</Btn>{rows.length > 0 && <Btn className="big" icon="down" onClick={() => save("vyom-orders.csv", ordersCsv(rows))}>Download</Btn>}
      </div>
      <div role="status">
        {error && <p className="enter mt-3 rounded-[12px] bg-bad-soft px-4 py-3 text-bad">{error}</p>}
        {report && <div className="enter mt-3 rounded-[12px] bg-wash px-4 py-3"><p className="font-semibold">{report.added} new, {report.updated} updated, {report.same} already here.</p>{report.newProducts.length > 0 && <p>New products: {report.newProducts.slice(0, 5).join(", ")}{report.newProducts.length > 5 && ` and ${report.newProducts.length - 5} more`}. Add their prices and stock above.</p>}{report.rejected.length > 0 && <p>{count(report.rejected.length, "row")} skipped. {report.rejected.slice(0, 3).map((r) => `Row ${r.row}: ${r.why}.`).join(" ")}</p>}</div>}
      </div>
      {!store.orders.length && <p className="mt-4 max-w-[64ch] text-dim">The file needs these headings: <span className="font-mono text-[14px]">order_id, line_id, date, sku, channel, units, status</span>. Status is kept, cancelled, returned or open.</p>}
      <ul className="mt-3">{rows.slice(0, max).map((o) => <li key={`${o.orderId} ${o.lineId}`} className="flex min-h-[60px] items-center gap-3 border-t border-line py-2 first:border-0"><Thumb sku={o.sku} size={38} /><span className="min-w-0 flex-1"><b className="font-semibold">{names.get(o.sku)}{o.units > 1 && `, ${o.units} pieces`}</b><span className="num block truncate text-[14px] text-dim">{o.orderId}, {date(o.date)}, {o.channel.toLowerCase()}</span></span><select aria-label={`How ${o.orderId} ended`} value={o.status} onChange={(e) => change(o, e.target.value as Status)} className={cx("h-9 appearance-none rounded-full px-4 text-[14px] font-semibold [&_option]:bg-white [&_option]:text-ink", RESULT[o.status][1])}>{ALL.map((s) => <option key={s} value={s}>{RESULT[s][0]}</option>)}</select></li>)}</ul>
      {!rows.length && store.orders.length > 0 && <p className="mt-4 text-dim">No orders match. <button type="button" className="font-semibold text-go hover:underline" onClick={() => { setFind(""); setStatus(""); }}>Show all</button></p>}
      {rows.length > max && <Btn className="big mt-4" onClick={() => setMax(max + 40)}>Show more of {rows.length}</Btn>}
      {plan === "sample" && store.orders.length > 0 && <p className="mt-4 text-dim">These orders are made up.</p>}
    </div>
  );
}
