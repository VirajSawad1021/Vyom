"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { toCsv } from "@/lib/csv";
import { count, date, rs } from "@/lib/format";
import type { FileInfo } from "@/lib/home";
import type { BillRead } from "@/lib/bill";
import { jot, type Jotted, type Known } from "@/lib/jot";
import { differs, ENOUGH_SALES, judges, told, total, type Book, type Counts, type Entry, type Event, type Person, type Sale, type State, type What } from "@/lib/records";
import { Icon } from "./icons";
import { call, useShop } from "./store";
import { Mic } from "./voice";
import { Btn, cx, save, Sheet, Tag, type Tone } from "./ui";

type Tab = "todo" | "back" | "approved" | "removed" | "history" | "team";
type Done = { entries: Entry[]; counts: Counts; file: FileInfo | null };
type Doing = { what: "edit" | "correct" | "remove" | "back"; e: Entry };
const LOOK: Record<State, [string, Tone]> = { waiting: ["Waiting", "warn"], back: ["Sent back", "bad"], approved: ["Approved", "good"], removed: ["Removed", "plain"] };
const when = (at: number) => new Date(at).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const shown = (key: keyof Sale, v: string | number) => (key === "day" ? date(String(v)) : key === "each" ? rs(Number(v)) : v === "" ? "not said" : String(v));
const today = () => new Date().toLocaleDateString("en-CA");
const many = (l: Entry[]) => l.reduce((s, e) => s + total(e.sale), 0);

/** Old and new values, side by side. */
const Diff = ({ a, b }: { a: Sale; b: Sale }) => <ul className="space-y-0.5">{differs(a, b).map((d) => <li key={d.key}><span className="text-dim">{d.name}:</span> <s className="text-dim">{shown(d.key, d.was)}</s> <Icon name="arrow" size={13} className="mx-0.5 inline text-dim" /> <b className="font-semibold">{shown(d.key, d.now)}</b></li>)}</ul>;

type Line = { item: string; units: string; each: string; way: string; doubt?: string; shared?: string };
const EMPTY: Line = { item: "", units: "1", each: "", way: "" };
/** A phone photo is far bigger than reading it needs, so it is made smaller before it is sent. */
async function shrink(f: File): Promise<string> {
  const p = await createImageBitmap(f, { imageOrientation: "from-image" }).catch(() => { throw new Error("That photo could not be opened. Use a JPG or PNG."); }), c = document.createElement("canvas");
  for (const [side, quality] of [[1800, 0.82], [1400, 0.75], [1100, 0.7]]) {
    const k = Math.min(1, side / Math.max(p.width, p.height)), g = (c.width = Math.max(1, Math.round(p.width * k)), c.height = Math.max(1, Math.round(p.height * k)), c.getContext("2d")!);
    g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(p, 0, 0, c.width, c.height);
    const s = c.toDataURL("image/jpeg", quality);
    if (s.length < 1_300_000) return s;
  }
  throw new Error("That photo is too big. Take it again, a little further away.");
}
/** The bill itself. Press it for a closer look. */
function Photo({ src }: { src: string }) {
  const [near, setNear] = useState(false);
  // eslint-disable-next-line @next/next/no-img-element -- It is a private photo held in the page, not a file with an address.
  return <button type="button" aria-label={near ? "Show the whole bill" : "Look closer at the bill"} onClick={() => setNear(!near)} className={cx("block w-full overflow-auto rounded-[14px] bg-wash-2", near ? "max-h-[60vh] cursor-zoom-out" : "cursor-zoom-in")}><img src={src} alt="The bill these sales came from" className={cx("mx-auto block", near ? "w-[180%] max-w-none" : "max-h-[240px] max-w-full object-contain")} /></button>;
}
/** Sales in a person's own words, spoken or typed, turned into lines. */
function Say({ name, known, found, say }: { name: string; known: Known[]; found: (l: Jotted[]) => void; say: (problem: string) => void }) {
  const id = useId(), [said, setSaid] = useState("");
  const go = (text: string) => {
    const got = jot(text, known);
    if (!got.length) return say("No sales were found in that. Try it like this: 5 tea at 20, 2 momo at 150.");
    say(""); setSaid(""); found(got);
  };
  return (
    <div className="mb-6"><label htmlFor={id} className="block text-[16px] font-semibold">{name}</label>
      <div className="mt-1.5 flex items-end gap-1 rounded-[18px] border border-line-2 bg-white p-1.5 focus-within:border-lit"><textarea id={id} rows={1} value={said} maxLength={2000} placeholder="5 tea at 20, 2 momo at 150" onChange={(e) => { say(""); setSaid(e.target.value); }} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); if (said.trim()) go(said); } }} className="field-sizing-content max-h-40 min-h-11 min-w-0 flex-1 resize-none bg-transparent px-3 py-2.5 text-[16px] leading-[24px] outline-none placeholder:text-dim" /><Mic label="Say what you sold" words={setSaid} done={go} say={say} />{said.trim() && <button type="button" onClick={() => go(said)} className="h-11 shrink-0 rounded-full bg-ink px-4 text-[15px] font-semibold text-white">Fill in</button>}</div></div>
  );
}
/** The same box for a visitor. Nothing typed here is kept. */
function Try() {
  const [lines, setLines] = useState<Jotted[]>([]), [bad, setBad] = useState(""), sum = lines.reduce((s, l) => s + Math.round(Number(l.units) * Number(l.each)), 0);
  return (
    <section aria-label="Try adding sales" className="mt-10 max-w-[620px] rounded-[22px] bg-white p-5 shadow-[0_24px_60px_-32px_rgb(11_23_56/.35)]">
      <Say name="No till? Say or type what you sold" known={lines.filter((l) => l.each).map((l) => ({ item: l.item, each: Number(l.each), way: l.way }))} found={(got) => setLines((l) => [...l, ...got].slice(-30))} say={setBad} />
      {bad && <p role="alert" className="-mt-3 mb-4 text-[15px] font-medium text-bad">{bad}</p>}
      {lines.length ? <><ul aria-live="polite">{lines.map((l, i) => <li key={i} className="enter border-t border-line py-2.5 text-[16px]"><span className="flex items-baseline justify-between gap-4"><b className="min-w-0 truncate font-semibold">{l.item}</b><span className="num shrink-0 text-dim">{l.units} at {l.each ? rs(Number(l.each)) : "?"}</span></span>{l.doubt && <span className="block text-[14px] leading-[20px] text-warn">{l.doubt}</span>}</li>)}</ul>
        <p className="flex flex-wrap items-baseline justify-between gap-x-4 border-t border-line pt-3 text-[15px] text-dim"><span>Only a try: nothing here is kept.</span><b className="num text-[20px] font-semibold text-ink">{rs(sum)}</b></p></>
        : <button type="button" onClick={() => setLines(jot("5 tea at 20, 2 momo at 150 and a coffee for 80"))} className="-mt-2 min-h-9 text-[15px] font-semibold text-go hover:underline">Show me an example</button>}
    </section>
  );
}
/** Several sales at once, the way they stand on a bill or in a notebook. */
function AddSales({ known, close, add, owner }: { known: Entry[]; owner: boolean; close: () => void; add: (sales: unknown[], photo: string | null) => Promise<void> }) {
  const ref = useRef<HTMLDialogElement>(null), id = useId(), [day, setDay] = useState(today), [lines, setLines] = useState<Line[]>([EMPTY]), [bad, setBad] = useState(""), [busy, setBusy] = useState(false), [photo, setPhoto] = useState<string | null>(null), [notes, setNotes] = useState<string[]>([]), [reading, setReading] = useState(false), turn = useRef(0);
  useEffect(() => { const d = ref.current!; if (!d.open) d.showModal(); }, []);
  const read = async (f?: File) => {
    if (!f) return;
    const n = ++turn.current;
    setBad(""); setNotes([]); setReading(true);
    try {
      const p = await shrink(f);
      if (n !== turn.current) return;
      setPhoto(p);
      const b = await call<BillRead>("POST", "bills", { photo: p });
      if (n !== turn.current) return;
      setLines((l) => [...l.filter((x) => x.item.trim() || x.each), ...b.lines.map((x) => ({ ...x, way: "" }))]); setDay(b.day ?? ""); setNotes(b.notes);
    } catch (e) { if (n !== turn.current) return; const why = (e as Error).message; if (why.includes("already added")) setPhoto(null); setBad(why); }
    setReading(false);
  };
  const drop = () => { turn.current++; setPhoto(null); setNotes([]); setReading(false); setBad(""); };
  const items = useMemo(() => new Map([...known].reverse().map((e) => [e.sale.item, e.sale])), [known]), ways = useMemo(() => [...new Set(known.map((e) => e.sale.way).filter(Boolean))], [known]);
  const set = (i: number, x: Partial<Line>) => { setBad(""); setLines((l) => l.map((o, j) => (j === i ? { ...o, ...x, doubt: "" } : o))); };
  // An item sold before brings its last price along.
  const name = (i: number, item: string) => { const had = items.get(item); set(i, { item, ...(had && !lines[i].each ? { each: String(had.each) } : {}), ...(had && !lines[i].way ? { way: had.way } : {}) }); };
  const full = lines.filter((l) => l.item.trim() || l.each), sum = full.reduce((s, l) => s + (Math.round(Number(l.units) * Number(l.each)) || 0), 0);
  const more = () => { setLines((l) => [...l, { ...EMPTY, way: l.at(-1)?.way ?? "" }]); setTimeout(() => ref.current?.querySelectorAll<HTMLInputElement>("[data-item]").item(lines.length)?.focus()); };
  const go = async (e: React.FormEvent) => { e.preventDefault(); setBusy(true); try { await add(full.map(({ item, units, each, way }) => ({ item, units, each, way, day })), photo); close(); } catch (x) { setBad((x as Error).message); setBusy(false); } };
  return (
    <dialog ref={ref} onClose={close} aria-label="Add sales" className="office sheet fixed inset-y-0 left-auto right-0 h-dvh w-full bg-page shadow-[-16px_0_48px_rgb(11_23_56/.18)] sm:w-[620px]">
      <form className="flex h-full flex-col" onSubmit={go}>
        <div className="flex h-16 shrink-0 items-center justify-between border-b border-line px-5"><h2 className="text-[20px] font-semibold tracking-[-0.014em]">Add sales</h2><Btn icon="x" bare aria-label="Close" onClick={close} /></div>
        <div className="min-h-0 flex-1 overflow-y-auto p-5">
          {photo ? <div className="mb-6"><Photo src={photo} /><div className="mt-2 flex items-center justify-between gap-3 text-[15px]"><p role="status" className="text-dim">{reading ? <span className="font-semibold text-go motion-safe:animate-pulse">Reading the bill</span> : "Kept with these sales as proof."}</p><button type="button" onClick={drop} className="shrink-0 whitespace-nowrap rounded-full px-3 py-2 font-semibold hover:bg-ink/6">Take the photo off</button></div></div>
            : <label className={cx("mb-6 flex cursor-pointer items-center gap-4 rounded-[18px] bg-sky p-4 transition-colors hover:bg-[#d5e3ff] has-focus-visible:outline-2 has-focus-visible:outline-lit", reading && "pointer-events-none opacity-60")}><span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-go text-white"><Icon name="camera" size={22} /></span><span><b className="block text-[16px] font-semibold">{reading ? "Opening the photo" : "Fill this in from a bill photo"}</b><span className="block text-[14px] leading-[20px] text-dim">An AI model on Hugging Face reads it. You check every line before it is added.</span></span><input type="file" accept="image/*" className="sr-only" disabled={reading} onChange={(e) => { void read(e.target.files?.[0]); e.target.value = ""; }} /></label>}
          <Say name="Or say or type what you sold" known={known.map((e) => e.sale)} found={(got) => setLines((l) => [...l.filter((x) => x.item.trim() || x.each), ...got].slice(0, 100))} say={setBad} />
          {notes.length > 0 && <ul className="mb-6 space-y-1 rounded-[14px] bg-warn-soft px-4 py-3 text-[15px] leading-[22px]">{notes.map((x) => <li key={x}>{x}</li>)}</ul>}
          <label className="block text-[15px] font-semibold">Day they were sold<input type="date" className="input mt-1 block !h-11 w-[190px]" required max={today()} value={day} onChange={(e) => setDay(e.target.value)} /></label>
          <datalist id={`${id}i`}>{[...items.keys()].slice(0, 200).map((x) => <option key={x} value={x} />)}</datalist><datalist id={`${id}w`}>{ways.map((x) => <option key={x} value={x} />)}</datalist>
          <ol className="mt-6 space-y-3">{lines.map((l, i) => (
            <li key={i} className="grid grid-cols-[1fr_1fr_1.4fr_36px] items-end gap-x-2.5 gap-y-2.5 rounded-[14px] bg-wash p-3.5 text-[14px] font-medium sm:grid-cols-[minmax(0,1fr)_72px_96px_132px_36px]">
              <label className="col-span-4 min-w-0 sm:col-span-1">Item<input data-item className="input mt-1 !h-11 w-full" list={`${id}i`} required={i === 0} maxLength={80} autoComplete="off" autoFocus={i === 0} value={l.item} onChange={(e) => name(i, e.target.value)} /></label>
              <label className="min-w-0">Quantity<input className="input num mt-1 !h-11 w-full" inputMode="decimal" value={l.units} onFocus={(e) => e.target.select()} onChange={(e) => set(i, { units: e.target.value.replace(/[^\d.]/g, "") })} /></label>
              <label className="min-w-0">Price, Rs.<input className="input num mt-1 !h-11 w-full" inputMode="numeric" value={l.each} onChange={(e) => set(i, { each: e.target.value.replace(/\D/g, "").slice(0, 7) })} /></label>
              <label className="min-w-0">Sold through<input className="input mt-1 !h-11 w-full" list={`${id}w`} maxLength={40} autoComplete="off" placeholder="Optional" value={l.way} onChange={(e) => set(i, { way: e.target.value })} /></label>
              <button type="button" disabled={lines.length === 1} aria-label={`Take out line ${i + 1}`} onClick={() => setLines((o) => o.filter((_, j) => j !== i))} className="grid h-11 w-9 place-items-center rounded-[8px] text-dim enabled:hover:bg-bad-soft enabled:hover:text-bad disabled:opacity-30"><Icon name="x" size={17} /></button>
              {l.doubt && <p className="col-span-full text-[14px] font-medium leading-[20px] text-warn">{l.doubt}{l.shared && <button type="button" onClick={() => set(i, { each: l.shared!, shared: undefined })} className="ml-2 min-h-8 font-semibold text-go underline underline-offset-3">It was for all {l.units}</button>}</p>}
            </li>))}</ol>
          <button type="button" disabled={lines.length >= 100} onClick={more} className="mt-3 flex h-11 items-center gap-2 rounded-full px-3 text-[15px] font-semibold text-go hover:bg-sky"><Icon name="plus" size={18} />Another line</button>
        </div>
        {bad && <p role="alert" className="border-t border-line bg-bad-soft px-5 py-3 text-[15px] font-medium text-bad">{bad}</p>}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-line px-5 py-4"><p className="text-[15px]"><b className="num text-[20px] font-semibold">{rs(sum)}</b><span className="block text-[14px] text-dim">{owner ? "Counts as soon as you add it" : "Counts once it is approved"}</span></p><button disabled={busy || reading || !full.length} className="btn btn-go big">{full.length > 1 ? `Add ${full.length} sales` : "Add sale"}</button></div>
      </form>
    </dialog>
  );
}

const Story = ({ events }: { events: Event[] }) => <ol className="space-y-0">{events.map((e, i) => (
  <li key={e.id} className="relative pb-5 pl-6"><i className={cx("absolute left-0 top-[7px] h-2.5 w-2.5 rounded-full", i === 0 ? "bg-go" : "bg-line-2")} />{i < events.length - 1 && <i className="absolute bottom-[-7px] left-[4.5px] top-[17px] w-px bg-line-2" />}
    <p className="text-[15px] leading-[22px]"><b className="font-semibold">{e.name}</b> {told(e)}<span className="block text-[14px] text-dim">{when(e.at)}</span></p>
    {e.why && e.what !== "add" && <p className="mt-1 text-[15px]">&ldquo;{e.why}&rdquo;</p>}
    {e.before && differs(e.before.sale, e.after.sale).length > 0 && <div className="mt-1 text-[15px]"><Diff a={e.before.sale} b={e.after.sale} /></div>}
    {!e.before?.wish && e.after.wish?.sale && <div className="mt-1 text-[15px]"><Diff a={e.after.sale} b={e.after.wish.sale} /></div>}
  </li>))}</ol>;

/** One sale: what it is now, what can be done with it, and everything that happened to it. */
function Detail({ e, close, buttons }: { e: Entry; close: () => void; buttons: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null), [events, setEvents] = useState<Event[] | null>(null), [bad, setBad] = useState(""), [photo, setPhoto] = useState("");
  useEffect(() => { if (!e.bill) return; let on = true; call<{ photo: string }>("GET", `bills/${e.bill}`).then((b) => on && setPhoto(b.photo), () => {}); return () => { on = false; }; }, [e.bill]);
  useEffect(() => { const d = ref.current!; if (!d.open) d.showModal(); }, []);
  useEffect(() => { let on = true; call<{ events: Event[] }>("GET", `history?entry=${e.id}`).then((h) => on && setEvents(h.events), (x) => on && setBad((x as Error).message)); return () => { on = false; }; }, [e.id, e.step]);
  return (
    <dialog ref={ref} onClose={close} onClick={(x) => x.target === ref.current && close()} aria-label={`Sale ${e.no}`} className="office sheet fixed inset-y-0 left-auto right-0 h-dvh w-full bg-page shadow-[-16px_0_48px_rgb(11_23_56/.18)] sm:w-[440px]">
      <div className="flex h-full flex-col">
        <div className="flex h-16 shrink-0 items-center justify-between border-b border-line px-5"><h2 className="flex items-center gap-2.5 text-[20px] font-semibold tracking-[-0.014em]">Sale {e.no}<Tag tone={LOOK[e.state][1]}>{LOOK[e.state][0]}</Tag></h2><Btn icon="x" bare aria-label="Close" onClick={close} /></div>
        <div className="min-h-0 flex-1 overflow-y-auto p-5">
          <p className="text-[24px] font-semibold leading-[30px] tracking-[-0.018em]">{e.sale.item}</p>
          <p className="num mt-1 text-[16px] text-dim">{e.sale.units} at {rs(e.sale.each)}{e.sale.way && `, ${e.sale.way}`}, {date(e.sale.day)}</p>
          <p className="num mt-3 text-[34px] font-semibold leading-[40px] tracking-[-0.022em]">{rs(total(e.sale))}</p>
          {e.wish && <div className="mt-4 rounded-[14px] bg-warn-soft p-4 text-[15px]"><p className="font-semibold">{e.wish.name} asks to {e.wish.sale ? "change it" : "remove it"}</p>{e.wish.sale && <div className="mt-1"><Diff a={e.sale} b={e.wish.sale} /></div>}<p className="mt-1">&ldquo;{e.wish.why}&rdquo;</p></div>}
          <div className="mt-5 flex flex-wrap gap-2">{buttons}</div>
          {e.bill && <><h3 className="mb-3 mt-8 text-[17px] font-semibold">The bill</h3>{photo ? <Photo src={photo} /> : <p className="text-dim">Loading</p>}</>}
          <h3 className="mb-3 mt-8 text-[17px] font-semibold">What happened to it</h3>
          {events ? <Story events={events} /> : <p className="text-dim">{bad || "Loading"}</p>}
        </div>
      </div>
    </dialog>
  );
}

function Team() {
  const { home, tell } = useShop(), [people, setPeople] = useState<Person[] | null>(null), [code, setCode] = useState<{ name: string; code: string } | null>(null), [name, setName] = useState(""), [role, setRole] = useState("staff"), [bad, setBad] = useState(""), [out, setOut] = useState<Person | null>(null), [copied, setCopied] = useState(false);
  const load = useCallback(() => call<{ people: Person[] }>("GET", "team").then((t) => setPeople(t.people), (e) => setBad((e as Error).message)), []);
  useEffect(() => { void load(); }, [load]);
  const ask = async (e: React.FormEvent) => { e.preventDefault(); setBad(""); try { const got = await call<{ code: string }>("POST", "team", { name, role }); setCode({ name: name.trim(), code: got.code }); setCopied(false); setName(""); } catch (x) { setBad((x as Error).message); } };
  return (
    <div className="grid gap-x-16 gap-y-10 @4xl:grid-cols-2">
      <section><h2 className="text-[20px] font-semibold tracking-[-0.014em]">Who can add sales</h2>
        <ul className="mt-3 divide-y divide-line border-y border-line">
          <li className="flex min-h-16 items-center gap-3 py-2.5"><span className="min-w-0 flex-1"><b className="block text-[16px] font-semibold">You</b><span className="block truncate text-[14px] text-dim">{home!.user.email}</span></span><span className="text-[15px] text-dim">Owner</span></li>
          {people?.map((p) => <li key={p.id} className="flex min-h-16 items-center gap-3 py-2.5"><span className="min-w-0 flex-1"><b className="block truncate text-[16px] font-semibold">{p.name}</b><span className="block truncate text-[14px] text-dim">{p.email}</span></span><span className="text-[15px] text-dim">{p.role === "manager" ? "Manager" : "Staff"}</span><button type="button" onClick={() => setOut(p)} className="rounded-full px-3 py-2 text-[15px] font-semibold text-bad hover:bg-bad-soft">Remove</button></li>)}
        </ul>
        <dl className="mt-6 space-y-2 text-[15px] leading-[22px]">{[["Staff", "add sales, and see and fix their own."], ["Managers", "also approve what others add, and see the insights. They can't approve their own."], ["You", "see everything, and what you add counts at once."]].map(([a, b]) => <div key={a}><dt className="inline font-semibold">{a}</dt> <dd className="inline text-dim">{b}</dd></div>)}</dl>
      </section>
      <section><h2 className="text-[20px] font-semibold tracking-[-0.014em]">Add someone</h2>
        <form onSubmit={ask} className="mt-3 space-y-4 rounded-[18px] bg-wash p-5 text-[15px]">
          <label className="block font-semibold">Their name<input className="input mt-1 block !h-11 w-full" required maxLength={40} value={name} onChange={(e) => setName(e.target.value)} /><span className="mt-1 block text-[14px] font-normal text-dim">The history shows this next to everything they do.</span></label>
          <fieldset><legend className="font-semibold">They are</legend><div className="mt-1.5 flex gap-2">{[["staff", "Staff"], ["manager", "A manager"]].map(([k, n]) => <label key={k} className={cx("flex h-11 flex-1 cursor-pointer items-center justify-center rounded-full font-semibold has-focus-visible:outline-2 has-focus-visible:outline-lit", role === k ? "bg-ink text-white" : "bg-white shadow-[0_0_0_1px_var(--color-line-2)]")}><input type="radio" name="role" className="sr-only" checked={role === k} onChange={() => setRole(k)} />{n}</label>)}</div></fieldset>
          {bad && <p role="alert" className="font-medium text-bad">{bad}</p>}
          <button className="btn btn-go big w-full">Make a code</button>
        </form>
        {code && <div role="status" className="enter mt-4 rounded-[18px] bg-night p-5 text-white"><p className="text-[15px] text-night-dim">Code for {code.name}</p><div className="mt-1 flex items-center justify-between gap-3"><code className="font-mono text-[24px] font-semibold tracking-[0.04em]">{code.code}</code><button type="button" onClick={() => void navigator.clipboard.writeText(code.code).then(() => setCopied(true), () => tell("Copy it by hand this time.", { bad: true }))} className="h-10 rounded-full bg-white px-4.5 text-[15px] font-semibold text-ink">{copied ? "Copied" : "Copy"}</button></div><p className="mt-3 text-[15px] leading-[22px] text-night-dim">They open Vyom, press Sign in, then Join with a team code. It works once, for a week. It is shown only now.</p></div>}
      </section>
      {out && <Sheet title={`Remove ${out.name}`} go="Remove" close={() => setOut(null)} asks={[]} start={{}} note={`${out.name} can no longer sign in. The sales they added and the history of what they did stay. To let them back in, make a new code.`} save={async () => { await call("DELETE", "team", { id: out.id }); await load(); tell(`${out.name} can no longer sign in.`); }} />}
    </div>
  );
}

function Log() {
  const [events, setEvents] = useState<Event[]>([]), [more, setMore] = useState(true), [busy, setBusy] = useState(false), { tell } = useShop();
  const page = async (before?: number) => call<{ events: Event[]; more: boolean }>("GET", `history${before ? `?before=${before}` : ""}`);
  const load = async (from: Event[]) => { try { const h = await page(from.at(-1)?.id); setEvents([...from, ...h.events]); setMore(h.more); } catch (e) { tell((e as Error).message, { bad: true }); setMore(false); } };
  const first = useRef(load);
  useEffect(() => { void first.current([]); }, []);
  const out = async () => {
    setBusy(true);
    try {
      const all: Event[] = [];
      for (let h = await page(); ; h = await page(all.at(-1)!.id)) { all.push(...h.events); if (!h.more) break; }
      const f = (s?: Sale) => (s ? [s.day, s.item, s.way, s.units, s.each] : ["", "", "", "", ""]);
      save("vyom-history.csv", toCsv([["Time", "Sale", "Who", "What", "Reason", "Day before", "Item before", "Sold through before", "Quantity before", "Price before", "Day after", "Item after", "Sold through after", "Quantity after", "Price after"], ...all.reverse().map((e) => [new Date(e.at).toISOString(), e.no, e.name, told(e), e.why, ...f(e.before?.sale), ...f(e.after.wish?.sale ?? e.after.sale)])]));
    } catch (e) { tell((e as Error).message, { bad: true }); }
    setBusy(false);
  };
  return (
    <>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-3"><p className="max-w-[62ch] text-[15px] leading-[22px] text-dim">Every step, by whom and when. Nobody can change or delete a single line, not even you. It only goes if the whole account is deleted.</p><Btn icon="down" className="big" disabled={busy || !events.length} onClick={() => void out()}>{busy ? "Saving" : "Save as CSV"}</Btn></div>
      <ul className="divide-y divide-line border-y border-line">{events.map((e) => <li key={e.id} className="grid gap-x-6 gap-y-1 py-3.5 text-[15px] leading-[22px] @3xl:grid-cols-[150px_minmax(0,1fr)_minmax(0,1fr)]"><span className="num text-dim">{when(e.at)}</span><span><b className="font-semibold">{e.name}</b> {told(e)}<span className="block text-dim">Sale {e.no}, {e.after.sale.item}, {rs(total(e.after.sale))}</span></span><span>{e.why && e.what !== "add" && <span className="block">&ldquo;{e.why}&rdquo;</span>}{e.before && <Diff a={e.before.sale} b={e.after.sale} />}{!e.before?.wish && e.after.wish?.sale && <Diff a={e.after.sale} b={e.after.wish.sale} />}</span></li>)}</ul>
      {!events.length && !more && <p className="py-10 text-center text-dim">Nothing has happened yet.</p>}
      {more && events.length > 0 && <Btn className="big mt-5" onClick={() => void load(events)}>Show older</Btn>}
    </>
  );
}

const STEPS = [["Add", "You or your staff say or type what was sold, or take a photo of the bill."], ["Check", "You or a manager approve it, or send it back with a note."], ["Count", "Only approved sales reach your charts and answers."]];
const Three = () => <ol className="mt-8 grid gap-6 @2xl:grid-cols-3">{STEPS.map(([a, b], i) => <li key={a} className="border-t-2 border-ink pt-4"><b className="flex items-baseline gap-2.5 text-[20px] font-semibold"><span className="num text-go">{i + 1}</span>{a}</b><p className="mt-1 text-[16px] leading-[24px] text-dim">{b}</p></li>)}</ol>;

/** Where a business keeps its own sales: added, checked, and never quietly changed. */
export function Records() {
  const { home, setSigning, booked, tell, dismiss, setWaiting } = useShop(), me = home?.user, judge = !!me && judges(me.role), owner = me?.role === "owner";
  const [tab, setTab] = useState<Tab>("todo"), [list, setList] = useState<{ tab: Tab; book: Book } | null>(null), [adding, setAdding] = useState(false), [open, setOpen] = useState<Entry | null>(null), [doing, setDoing] = useState<Doing | null>(null), [known, setKnown] = useState<Entry[]>([]), [busy, setBusy] = useState(false), [look, setLook] = useState(0), [bad, setBad] = useState(""), again = () => setLook((n) => n + 1);
  const entryTab = tab !== "history" && tab !== "team", book = list?.tab === tab ? list.book : null, counts = list?.book.counts;
  const id = me?.id, deep = (book?.entries.length ?? 0) > 100;
  useEffect(() => {
    if (!id || !entryTab) return;
    let on = true;
    call<Book>("GET", `records?state=${tab}`).then((b) => { if (on) { setList({ tab, book: b }); setWaiting(b.counts.todo); setBad(""); } }, (e) => on && setBad((e as Error).message));
    return () => { on = false; };
  }, [id, tab, entryTab, look, setWaiting]);
  // Someone else may be adding or approving at the same time.
  useEffect(() => {
    if (!id || deep) return;
    const see = () => { if (!document.hidden) setLook((n) => n + 1); }, t = setInterval(see, 15_000);
    document.addEventListener("visibilitychange", see);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", see); };
  }, [id, deep]);

  if (!me) return (
    <div className="mx-auto max-w-[980px] px-5 pb-20 pt-8 md:px-8 md:pt-14">
      <h1 className="max-w-[16ch] text-[clamp(32px,4.2vw,56px)] font-semibold leading-[1.05] tracking-[-0.022em]">Sales records you can trust</h1>
      <p className="mt-4 max-w-[56ch] text-[18px] leading-[27px] text-dim">Your team adds sales as they happen. Nothing counts until it is approved, and every change shows who made it, when and why.</p>
      <Try />
      <Three />
      <div className="mt-10 flex flex-wrap gap-3"><Btn go className="big" onClick={() => setSigning("new")}>Create an account</Btn><Btn className="big" onClick={() => setSigning("back")}>Sign in or join a team</Btn></div>
    </div>
  );

  const after = (d: Done) => { booked(judge ? d.file : null); setOpen((o) => (o && d.entries.find((e) => e.id === o.id)) ?? null); again(); return d.entries; };
  const act = async (l: Entry[], what: What, more: { sale?: unknown; why?: string } = {}) => after(await call<Done>("PATCH", "records", { on: l.map((e) => ({ id: e.id, step: e.step })), what, ...more }));
  const safe = async (go: () => Promise<unknown>) => { setBusy(true); try { await go(); } catch (e) { tell((e as Error).message, { bad: true }); again(); } setBusy(false); };
  const undo = (l: Entry[], what: What, more?: { sale?: unknown; why?: string }) => () => { dismiss(); void safe(async () => { await act(l, what, more); }); };
  const approve = (l: Entry[]) => safe(async () => {
    const done = await act(l, "approve"), plain = l.every((e) => !e.wish);
    tell(plain ? `${count(l.length, "sale")} approved, ${rs(many(l))}.` : l.length > 1 ? `${l.length} approved.` : l[0].wish!.sale ? "The change is approved." : "The sale is removed.", { ...(plain ? { undo: undo(done, "reopen") } : {}) });
  });
  const add = async (sales: unknown[], photo: string | null) => {
    const made = after(await call<Done>("POST", "records", { sales, photo })), sum = rs(many(made));
    tell(owner ? `${count(made.length, "sale")} added, ${sum}.` : `${count(made.length, "sale")} added, ${sum}. Waiting to be approved.`, { undo: undo(made, "remove", { why: "Undone right after adding" }) });
    if (owner) setTab("approved");
  };
  const openAdd = async () => { try { setKnown((await call<Book>("GET", "records")).entries); } catch { /* Only the suggestions are missing. */ } setAdding(true); };
  const older = () => safe(async () => { const b = await call<Book>("GET", `records?state=${tab}&before=${book!.entries.at(-1)!.no}`); setList({ tab, book: { ...b, entries: [...book!.entries, ...b.entries] } }); });
  const mayApprove = (e: Entry) => judge && (e.state === "waiting" || !!e.wish) && (owner || (e.wish?.by ?? e.by) !== me.id);
  const buttons = (e: Entry, big?: boolean) => {
    const c = big ? "big" : "", ok = mayApprove(e), loose = e.state === "waiting" || e.state === "back";
    return <>
      {ok && <Btn go className={c} disabled={busy} onClick={() => void approve([e])}>Approve</Btn>}
      {ok && <Btn className={c} onClick={() => setDoing({ what: "back", e })}>{e.wish ? "Say no" : "Send back"}</Btn>}
      {!big && e.state === "back" && <Btn className={c} onClick={() => setOpen(e)}>See why</Btn>}
      {big && loose && <Btn go={e.state === "back" && e.by === me.id} className={c} onClick={() => setDoing({ what: "edit", e })}>{e.state === "back" ? "Fix it" : "Change"}</Btn>}
      {big && loose && <Btn className={c} disabled={busy} onClick={() => void safe(async () => { const done = await act([e], "remove"); tell("The sale is removed. It stays in the history.", judge ? { undo: undo(done, "reopen") } : {}); })}>Remove</Btn>}
      {big && e.state === "approved" && !e.wish && <><Btn className={c} onClick={() => setDoing({ what: "correct", e })}>Correct it</Btn><Btn className={c} onClick={() => setDoing({ what: "remove", e })}>Remove</Btn></>}
      {big && e.state === "removed" && judge && <Btn className={c} disabled={busy} onClick={() => void safe(async () => { await act([e], "reopen"); tell("The sale is back, waiting to be approved."); })}>Bring it back</Btn>}
    </>;
  };
  const TABS: [Tab, string, number?][] = [["todo", judge ? "To approve" : "Waiting", counts?.todo], ["back", "Sent back", counts?.back], ["approved", "Approved", counts?.approved], ["removed", "Removed", counts?.removed], ...(judge ? [["history", "History"] as [Tab, string]] : []), ...(owner ? [["team", "Team"] as [Tab, string]] : [])];
  const can = book?.entries.filter(mayApprove) ?? [], none = counts && !counts.waiting && !counts.back && !counts.approved && !counts.removed;
  const NOTHING: Record<string, string> = { todo: judge ? "Nothing is waiting. You are up to date." : "Nothing of yours is waiting.", back: "Nothing needs fixing.", approved: "No approved sales yet.", removed: "Nothing has been removed." };
  const saleAsks = [{ id: "day", name: "Day", type: "date" as const, need: true, max: today(), wide: true }, { id: "item", name: "Item", need: true, wide: true }, { id: "units", name: "Quantity", need: true }, { id: "each", name: "Price for one, Rs.", need: true }, { id: "way", name: "Sold through", wide: true }], why = (name: string, hint?: string) => ({ id: "why", name, need: true, wide: true, hint });
  const d = doing, sale = d && { day: d.e.sale.day, item: d.e.sale.item, way: d.e.sale.way, units: String(d.e.sale.units), each: String(d.e.sale.each) };
  return (
    <div className="mx-auto max-w-[1180px] px-5 pb-24 pt-6 md:px-8 md:pt-10">
      <header className="flex flex-wrap items-end justify-between gap-4"><div><h1 className="text-[clamp(30px,3.6vw,46px)] font-semibold leading-[1.05] tracking-[-0.022em]">Sales records</h1><p className="mt-2 text-[17px] leading-[25px] text-dim">{counts ? (judge ? `${count(counts.approved, "sale")} counted, ${counts.todo} waiting.` : `You added ${count(counts.waiting + counts.back + counts.approved, "sale")}.`) : "Loading"}{judge && counts && counts.approved < ENOUGH_SALES && ` Charts start at ${ENOUGH_SALES} approved sales.`}</p></div><Btn go icon="plus" className="big" onClick={() => void openAdd()}>Add sales</Btn></header>
      <div role="group" aria-label="Show" className="-mx-5 mt-6 flex gap-1.5 overflow-x-auto px-5 pb-1 md:mx-0 md:px-0">{TABS.map(([k, name, n]) => <button key={k} type="button" aria-pressed={tab === k} onClick={() => setTab(k)} className={cx("flex h-11 shrink-0 items-center gap-2 rounded-full px-4.5 text-[15px] font-semibold transition-colors", tab === k ? "bg-ink text-white" : "bg-ink/6 hover:bg-ink/10")}>{name}{!!n && <span className={cx("num", tab === k ? "text-night-dim" : k === "todo" || k === "back" ? "text-go" : "text-dim")}>{n}</span>}</button>)}</div>
      <div className="mt-6">
        {tab === "history" ? <Log /> : tab === "team" ? <Team /> : !book ? <p className="py-10 text-dim">{bad || "Loading"}</p> : none ? <div className="rounded-[24px] bg-wash p-6 md:p-10"><h2 className="text-[26px] font-semibold tracking-[-0.018em]">Start with today&rsquo;s sales</h2><Three />{owner && <p className="mt-8 text-[16px] text-dim">Working with others? <button type="button" className="font-semibold text-go hover:underline" onClick={() => setTab("team")}>Add your team</button></p>}</div>
          : !book.entries.length ? <p className="rounded-[18px] bg-wash px-6 py-12 text-center text-[17px]">{NOTHING[tab]}</p> : <>
            {tab === "todo" && can.length > 1 && <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-[18px] bg-sky px-5 py-4"><p className="text-[16px]"><b className="font-semibold">{can.length} to look at.</b> Check them below first.</p><Btn go className="big" disabled={busy} onClick={() => void approve(can)}>Approve all {can.length}</Btn></div>}
            <ul className="divide-y divide-line border-y border-line">{book.entries.map((e) => (
              <li key={e.id} className="flex flex-wrap items-center gap-x-5 gap-y-2.5 py-3.5">
                <button type="button" onClick={() => setOpen(e)} aria-label={`Sale ${e.no}, ${e.sale.item}. Open`} className="group flex min-w-0 flex-1 basis-[300px] items-center gap-4 text-left"><span className="num w-9 shrink-0 text-[14px] text-dim">{e.no}</span><span className="min-w-0 flex-1"><b className="block truncate text-[17px] font-semibold group-hover:text-go">{e.sale.item}</b><span className="num block text-[14px] leading-[20px] text-dim">{e.sale.units} at {rs(e.sale.each)}{e.sale.way && `, ${e.sale.way}`}, {date(e.sale.day)}. Added by {e.by === me.id ? "you" : e.name}{e.bill && ", with a bill photo"}</span></span><b className="num shrink-0 text-[17px] font-semibold">{rs(total(e.sale))}</b></button>
                {e.wish && <div className="w-full rounded-[12px] bg-warn-soft px-4 py-3 text-[15px] @3xl:order-last"><p><b className="font-semibold">{e.wish.by === me.id ? "You ask" : `${e.wish.name} asks`} to {e.wish.sale ? "change this" : "remove this"}:</b> &ldquo;{e.wish.why}&rdquo;</p>{e.wish.sale && <Diff a={e.sale} b={e.wish.sale} />}</div>}
                <span className="flex shrink-0 gap-2 max-sm:w-full max-sm:pl-13">{buttons(e)}</span>
              </li>))}</ul>
            {book.more && <Btn className="big mt-5" disabled={busy} onClick={() => void older()}>Show older</Btn>}
          </>}
      </div>
      {adding && <AddSales known={known} owner={!!owner} close={() => setAdding(false)} add={add} />}
      {open && <Detail e={open} close={() => setOpen(null)} buttons={buttons(open, true)} />}
      {d?.what === "back" && <Sheet title={d.e.wish ? "Say no to this" : "Send it back"} go={d.e.wish ? "Say no" : "Send back"} close={() => setDoing(null)} start={{ why: "" }} asks={[why(d.e.wish ? "Why not?" : "What needs fixing?", `${d.e.wish?.name ?? d.e.name} will see this.`)]} save={async (v) => { await act([d.e], "back", v); tell(d.e.wish ? "The sale stays as it was." : `Sent back to ${d.e.name}.`); }} />}
      {d?.what === "edit" && <Sheet title={`Change sale ${d.e.no}`} go="Save" close={() => setDoing(null)} start={sale!} asks={saleAsks} save={async (v) => { await act([d.e], "edit", { sale: v }); tell("Changed, and waiting to be approved."); }} />}
      {d?.what === "correct" && <Sheet title={`Correct sale ${d.e.no}`} go={owner ? "Correct it" : "Ask to change it"} close={() => setDoing(null)} start={{ ...sale!, why: "" }} asks={[...saleAsks, why("What was wrong?")]} note={owner ? "The old figures stay in the history." : "The sale counts as it is until this is approved."} save={async ({ why: w, ...v }) => { const was = d.e.sale, done = await act([d.e], "correct", { sale: v, why: w }); tell(owner ? "The sale is corrected." : "Sent for approval.", owner ? { undo: undo(done, "correct", { sale: was, why: "Undone right after correcting" }) } : {}); }} />}
      {d?.what === "remove" && <Sheet title={`Remove sale ${d.e.no}`} go={owner ? "Remove" : "Ask to remove it"} close={() => setDoing(null)} start={{ why: "" }} asks={[why("Why?")]} note={owner ? "It stops counting. It stays in the history, and you can bring it back." : "The sale counts until this is approved."} save={async (v) => { const done = await act([d.e], "remove", v); tell(owner ? "The sale is removed." : "Sent for approval.", owner ? { undo: undo(done, "reopen") } : {}); }} />}
    </div>
  );
}
