"use client";

import { BACKEND } from "@/lib/edition";
import { useEffect, useMemo, useRef, useState } from "react";
import { tell } from "@/lib/ask";
import { change, dayOf, length, range, slice, type Span } from "@/lib/board";
import { findings, measures, show, worth, type Finding, type Kind, type Table, type View } from "@/lib/data";
import { addDays } from "@/lib/engine";
import { count, date } from "@/lib/format";
import { SHOPS, shopCsv } from "@/lib/shops";
import { fits } from "@/lib/charts";
import { lead as leadOf } from "@/lib/today";
import { Daily } from "./Daily";
import { Card, Graph, Ways } from "./Graphs";
import { Lead } from "./Lead";
import { Ranks } from "./Ranks";
import { Icon } from "./icons";
import { useShop } from "./store";
import { Wallets } from "./Wallets";
import { cx, save } from "./ui";

const low = (s: string) => (/^[A-Z][a-z]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s);
const pct = (n: number) => `${Math.round(n * 100)}%`;
/** The one number a finding is about. */
const figure = (t: Table, f: Finding) => (f.kind === "biggest" ? pct(f.here.value / (f.here.value + f.rest.value || 1)) : f.kind === "thin" ? pct(f.here.value) : f.kind === "trend" ? `${f.here.value < f.rest.value ? "−" : "+"}${pct(Math.abs(f.here.value / (f.rest.value || 1) - 1))}` : show(t, f.measure, f.here.value));
/** Who it is about, and what the number means, in as few words as will do. */
const about = (t: Table, f: Finding): [string, string] => {
  const m = low(f.measure.name), whole = f.measure.how === "count" ? t.what : m;
  if (f.kind === "lost") return [f.here.name, `${m}, against ${show(t, f.measure, f.rest.value)} elsewhere`];
  if (f.kind === "biggest") return [/^Top \d/.test(f.here.name) ? `${f.here.name} ${low(f.view.by)}s` : f.here.name, `of all ${whole}`];
  if (f.kind === "thin") return [f.here.name, `of the ${m}, from ${pct(f.rest.value)} of the ${low(f.rest.name)}`];
  if (f.kind === "trend") return [Object.values(f.view.only ?? {})[0] ?? "", `${t.what}, second half against the first`];
  return [f.here.name, `each time, against ${show(t, f.measure, f.rest.value)} elsewhere`];
};
const same = (a: View, b: View) => JSON.stringify([a.measure, a.by, a.and, a.only ?? {}]) === JSON.stringify([b.measure, b.by, b.and, b.only ?? {}]);

export function Empty() {
  const { openSample, home, busy } = useShop();
  if (busy) return <p className="grid h-full place-items-center text-[18px] text-dim">Opening your file</p>;
  return (
    <div className="mx-auto flex min-h-full max-w-[640px] flex-col items-center justify-center px-5 py-10 text-center">
      <h1 className="text-[clamp(32px,4vw,52px)] font-semibold leading-[1.05] tracking-[-0.02em]">{home ? `Let's look at ${home.user.shop}` : "Let's look at your business"}</h1>
      <p className="mt-4 max-w-[44ch] text-[18px] leading-[26px] text-dim">Add a sales file from your till or a spreadsheet, as Excel or CSV. Vyom reads the columns itself, so there is nothing to set up. No till? Note your sales under Records.</p>
      <label htmlFor="sales-file" className="mt-8 flex w-full cursor-pointer flex-col items-center gap-3 rounded-[20px] border-2 border-dashed border-[#9db3e6] bg-white/70 px-6 py-11 text-[17px] transition-colors hover:border-go hover:bg-white"><span className="grid h-13 w-13 place-items-center rounded-full bg-go text-white"><Icon name="up" size={24} /></span><b className="font-semibold">Choose a file</b><span className="text-dim">or drop it anywhere here</span></label>
      <p className="mt-7 text-[16px] text-dim">Or a statement from a wallet:</p>
      <Wallets className="mt-3 justify-center" />
      <p className="mt-7 flex flex-wrap justify-center gap-x-4 gap-y-2 text-[16px]"><span className="text-dim">Or open a made-up one:</span>{SHOPS.map((s) => <button key={s.id} type="button" className="font-semibold text-go hover:underline" onClick={() => openSample(s.id)}>{s.kind}</button>)}</p>
    </div>
  );
}

/** The shop from every side at once. Press anything to look only at that; every picture follows. */
export function Insights() {
  const { data } = useShop();
  return data ? <Board key={`${data.name} ${data.rows.length}`} t={data} /> : <Empty />;
}

const Title = ({ children, note }: { children: React.ReactNode; note?: string }) => <div className="mb-3 flex flex-wrap items-baseline gap-x-3"><h2 className="text-[20px] font-semibold leading-[26px] tracking-[-0.014em]">{children}</h2>{note && <p className="text-[14px] leading-[20px] text-dim">{note}</p>}</div>;
const Chip = ({ label, children, off }: { label: string; children: React.ReactNode; off: () => void }) => <button type="button" aria-label={label} onClick={off} className="enter flex h-9 items-center gap-1.5 rounded-full bg-go pl-3.5 pr-2.5 text-[14px] font-semibold text-white hover:bg-go-2">{children}<Icon name="x" size={15} /></button>;

/** The first and last day to look at, for anyone who can't drag across the chart. */
function Days({ whole, span, set }: { whole: Span; span: Span | null; set: (s: Span | null) => void }) {
  const on = span ?? whole, [typed, setTyped] = useState<Partial<Span>>({}), inside = (d: string) => d >= whole.from && d <= whole.to;
  const put = (s: Span) => { setTyped({}); set(s.from === whole.from && s.to === whole.to ? null : s); };
  // A half-typed year is a real date long ago, so a day only counts once it is in the file and in order.
  const change = (end: keyof Span, d: string) => { const next = { ...on, [end]: d }; if (inside(d) && next.from <= next.to) put(next); else setTyped({ [end]: d }); };
  // Left in the wrong order, the other end moves to the same day. Anything else goes back to what it was.
  const leave = (end: keyof Span) => { const d = typed[end]; if (d && inside(d)) put({ from: d, to: d }); else setTyped({}); };
  const field = (end: keyof Span, label: string) => <input type="date" aria-label={label} className="input !h-8" min={whole.from} max={whole.to} value={typed[end] ?? on[end]} onChange={(e) => change(end, e.target.value)} onBlur={() => leave(end)} onKeyDown={(e) => { if (e.key === "Enter") leave(end); }} />;
  return <span role="group" aria-label="Choose the days" className="flex flex-wrap items-center gap-2">{field("from", "First day")}to{field("to", "Last day")}</span>;
}

const ANY: Record<string, string> = {};
function Board({ t }: { t: Table }) {
  const { view, setView, span, setSpan, look, landed, home, space, setSigning } = useShop(), top = useRef<HTMLDivElement>(null), pairs = useRef<HTMLElement>(null), [color, setColor] = useState(""), [way, setWay] = useState<{ v: View; k: Kind } | null>(null), [side, setSide] = useState(""), [more, setMore] = useState(false);
  const found = useMemo(() => findings(t), [t]), all = useMemo(() => measures(t), [t]), whole = useMemo(() => range(t), [t]), day = dayOf(t), leader = useMemo(() => leadOf(t), [t]);
  const v = view!, only = v.only ?? ANY, picked = Object.entries(only), m = all.find((x) => x.key === v.measure)!, clash = (n: string, x = m) => x.how === "share" && x.column === n;
  // Newest view asked for by the chat or a finding: bring the picture it is about into sight.
  useEffect(() => { if (landed()) (view?.by === day ? top : pairs).current?.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); }, [view, day, landed]);

  const groups = t.columns.filter((c) => c.kind === "group"), dims = groups.filter((d) => !clash(d.name)), days = whole ? length(whole) : 0, shown = span ?? whole;
  const go = (n: Partial<View>) => setView({ ...v, ...n });
  const measure = (key: string) => {
    // "Share cancelled" can't be split by whether it was cancelled.
    const x = all.find((y) => y.key === key)!, ok = groups.filter((d) => !clash(d.name, x)).map((d) => d.name), by = ok.includes(v.by) || v.by === day ? v.by : ok.find((n) => n !== v.and)!;
    setView({ measure: key, by, and: v.and && ok.includes(v.and) && v.and !== by ? v.and : undefined, only: Object.fromEntries(picked.filter(([n]) => ok.includes(n))) });
  };
  const filter = (value: string, by: string) => { const next = { ...only }; if (next[by] === value) delete next[by]; else next[by] = value; go({ only: next }); };
  const here = slice(t, span, only), total = worth(here.rows, m), ends: Span | null = whole && (span ?? (days >= 14 ? { from: addDays(whole.to, -6), to: whole.to } : null)), moved = whole && ends ? change(slice(t, null, only), m, whole, ends) : null;
  const shift = !moved ? null : m.how === "share" ? moved.now - moved.before : moved.before ? moved.now / moved.before - 1 : null, periods = [28, 14, 7].filter((n) => n < days), last = (n: number): Span => ({ from: addDays(whole!.to, 1 - n), to: whole!.to }), preset = !span ? 0 : periods.find((n) => last(n).from === span.from && span.to === whole!.to);
  // Each picture leaves out its own filter, so the pressed bar can still be compared with its neighbours.
  const but = (...n: (string | undefined)[]) => slice(t, span, only, n), has = (n: string) => dims.some((d) => d.name === n), week = has("Day of the week") && has("Time of day");
  const tiles = [...dims.filter((d) => !d.made), ...dims.filter((d) => d.made && !(week && d.name !== "Month"))].slice(0, 6);
  const by = v.by === day ? dims.find((d) => !d.made)?.name ?? dims[0].name : v.by, and = v.by === day ? undefined : v.and, pair: View = { measure: v.measure, by, ...(and ? { and } : {}) }, cut = but(by, and), at = found.find((f) => same(f.view, { ...pair, only: v.only })), whole2 = { measure: v.measure, by: day ?? "", ...(picked.length ? { only } : {}), as: way?.v === v ? way.k : v.by === day ? v.as : undefined }, word = low(m.name), adds = m.how === "sum" || m.how === "count";
  // Pictures of what is moving, for the side that was chosen.
  const lead = dims.find((d) => d.name === side)?.name ?? dims.find((d) => d.name === leader)?.name ?? dims.find((d) => !d.made)?.name ?? dims[0].name, plain = ["Day of the week", "Time of day"].flatMap((n) => dims.find((d) => d.name === n && n !== lead) ?? []), lane: View = { measure: v.measure, by: lead }, mine = but(lead), can = here.rows.length ? fits(mine, lane) : [], moving = (["river", "change", "race", "bubbles"] as const).filter((k) => can.includes(k)), NAMES = { river: `${m.name} as a river`, change: "What changed", race: "The race so far", bubbles: "Big, small, and out of line" };
  return (
    <div ref={top} className="mx-auto max-w-[1180px] px-4 pb-28 md:px-8">
      <div className="sticky top-0 z-30 -mx-4 flex flex-wrap items-center gap-2 px-4 before:pointer-events-none before:absolute before:inset-y-0 before:left-1/2 before:-z-10 before:w-screen before:-translate-x-1/2 before:bg-gradient-to-b before:from-[#eaf1ff] before:from-80% before:to-[#eaf1ff]/0 pb-4 pt-3 md:-mx-8 md:px-8">
        <select aria-label="What to show" className="pick !h-9 !bg-white !text-[15px]" value={v.measure} onChange={(e) => measure(e.target.value)}>{all.map((x) => <option key={x.key} value={x.key}>{x.name}</option>)}</select>
        {periods.length > 0 && <div role="group" aria-label="Which days" className="flex rounded-full bg-white p-0.5">{[0, ...periods].map((n) => <button key={n} type="button" aria-pressed={preset === n} onClick={() => setSpan(n ? last(n) : null)} className={cx("h-8 rounded-full px-3 text-[14px] font-semibold transition-colors", preset === n ? "bg-ink text-white" : "text-dim hover:text-ink")}>{n ? `${n} days` : "All"}</button>)}</div>}
        {span && preset === undefined && <Chip label="Show all days" off={() => setSpan(null)}>{span.from === span.to ? date(span.from) : `${date(span.from)} to ${date(span.to)}`}</Chip>}
        {picked.map(([c, x]) => <Chip key={c} label={`Stop looking only at ${x}`} off={() => filter(x, c)}>{x}</Chip>)}
      </div>

      <section className="mt-2">
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
          <h1 aria-live="polite"><span className="num block text-[clamp(36px,4.4vw,58px)] font-semibold leading-none tracking-[-0.028em]">{show(t, m, total)}</span><span className="mt-2 block text-[16px] leading-[22px] text-dim">{m.how === "count" ? t.what : `${word}${m.how === "average" ? "" : ` ${m.how === "share" ? "of" : "from"} ${here.rows.length.toLocaleString("en-IN")} ${t.what}`}`}{shown && `, ${shown.from === shown.to ? date(shown.from) : `${date(shown.from)} to ${date(shown.to)}`}`}</span></h1>
          {moved && shift !== null && <p className="text-[15px] leading-[21px] text-dim md:text-right"><b className="num block text-[20px] font-semibold leading-[26px] text-ink">{shift > 0 ? "+" : shift < 0 ? "−" : ""}{m.how === "share" ? count(Math.round(Math.abs(shift) * 100), "point") : pct(Math.abs(shift))}</b>{span ? `against the ${moved.days === 1 ? "day" : `${moved.days} days`} before` : "last 7 days, against the 7 before"}</p>}
        </div>
        {whole && days > 1 && <div className="mt-6">
          {here.rows.length > 0 && <><div className="mb-2 flex justify-end"><Ways table={t} view={whole2} set={(k) => setWay({ v, k })} title={`${m.name} every day`} className="bg-white" /></div>
          {whole2.as === "calendar" ? <Graph table={t} view={whole2} pickDay={setSpan} /> : <Daily table={t} measure={v.measure} only={only} span={span} color={adds && has(color) ? color : ""} pick={setSpan} />}</>}
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-[14px] text-dim">{here.rows.length > 0 && adds && whole2.as !== "calendar" && <label className="flex items-center gap-2">Colour by<select className="pick !h-8 !text-[14px]" value={has(color) ? color : ""} onChange={(e) => setColor(e.target.value)}><option value="">nothing</option>{dims.filter((d) => d.name !== "Month" && d.name !== "Day of the week").map((d) => <option key={d.name} value={d.name}>{low(d.name)}</option>)}</select></label>}<span>{whole2.as === "calendar" ? "Press a day, or choose the days:" : "Drag across the days, or choose them:"}</span><Days whole={whole} span={span} set={setSpan} /></div>
        </div>}
        {!here.rows.length && <p className="mt-8 rounded-[16px] bg-wash px-5 py-8 text-center text-[16px] text-dim">No {t.what} match all of that. Take one of the filters off.</p>}
      </section>

      <section className="mt-12">
        <Title note={found.length ? `In all ${t.rows.length.toLocaleString("en-IN")} ${t.what}. These go together in the data, which doesn’t prove a cause.` : undefined}>What stands out</Title>
        {found.length ? <div className="grid gap-3"><Lead t={t} f={found[0]} big={figure(t, found[0])} who={about(t, found[0])[0]} what={about(t, found[0])[1]} look={() => look(found[0].view)} />
          {found.length > 1 && <ul className="grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-3">{found.slice(1, 4).map((f) => { const [who, what] = about(t, f); return <li key={f.said}><button type="button" title={f.said} onClick={() => look(f.view)} className="group flex h-full w-full flex-col rounded-[18px] bg-sky/70 p-4.5 text-left transition-[background-color,transform] duration-200 hover:-translate-y-0.5 hover:bg-sky"><span className="num text-[32px] font-semibold leading-[36px] tracking-[-0.024em] text-go">{figure(t, f)}</span><b className="mt-2 text-[16px] font-semibold leading-[21px]">{who}</b><span className="mt-0.5 text-[14px] leading-[20px] text-dim">{what}</span></button></li>; })}</ul>}</div>
          : <p className="text-[15px] leading-[22px] text-dim">Nothing is far enough from the rest to be sure it isn&rsquo;t chance. The pictures below are still yours to explore.</p>}
      </section>

      {here.rows.length > 0 && <section className="mt-12">
        <Title note="Press any part to look only at that. Every picture follows.">{m.name} by {low(lead)}</Title>
        <div className="grid items-start gap-4 @min-[860px]:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
          <div className="@container/rank min-w-0 rounded-[20px] bg-white p-4 shadow-[0_0_0_1px_var(--color-line)] md:p-5"><label className="mb-4 flex items-center gap-2 text-[15px] text-dim">Show by<select className="pick !h-9 !text-[15px]" value={lead} onChange={(e) => setSide(e.target.value)}>{dims.map((d) => <option key={d.name} value={d.name}>{low(d.name)}</option>)}</select></label><Ranks table={mine} view={lane} max={8} pick={(x) => filter(x, lead)} mark={only[lead]} /></div>
          {plain.length > 0 && <div className="grid min-w-0 gap-4">{plain.map((d) => <Card key={`${d.name} ${v.measure}`} title={d.name} first="bars" table={but(d.name)} view={{ measure: v.measure, by: d.name }} pick={filter} mark={only[d.name]} max={7} />)}</div>}
        </div>
      </section>}

      <section ref={pairs} className="mt-14 scroll-mt-16 rounded-[24px] bg-wash p-5 md:p-7">
        <Title>Put two sides together</Title>
        <div className="flex flex-wrap items-center gap-2 text-[16px] text-dim">{m.name} by<select aria-label="Split by" className="pick !h-9 !bg-white !text-[15px]" value={by} onChange={(e) => go({ by: e.target.value, and: and === e.target.value ? undefined : and })}>{dims.map((d) => <option key={d.name} value={d.name}>{low(d.name)}</option>)}</select>and<select aria-label="And by" className="pick !h-9 !bg-white !text-[15px]" value={and ?? ""} onChange={(e) => go({ by, and: e.target.value || undefined })}><option value="">nothing else</option>{dims.filter((d) => d.name !== by).map((d) => <option key={d.name} value={d.name}>{low(d.name)}</option>)}</select></div>
        {cut.rows.length > 0 && <><p className="mt-5 max-w-[60ch] text-[clamp(18px,1.6vw,22px)] font-semibold leading-[1.35] tracking-[-0.01em]" aria-live="polite">{at && !span ? at.said : tell(cut, pair)}</p>
          <div className="mt-5"><Ways table={cut} view={{ ...pair, as: v.as }} set={(as) => go({ by, and, as })} title={`${m.name} by ${low(by)}${and ? ` and ${low(and)}` : ""}`} className="mb-4 w-fit bg-white" /><Graph key={`${by} ${and}`} table={cut} view={{ ...pair, as: v.as }} pick={filter} max={8} mark={at?.here.name ?? only[by]} big /></div></>}
      </section>

      <div className="mt-10 border-t border-line pt-5"><button type="button" aria-expanded={more} onClick={() => setMore(!more)} className="btn big">{more ? "Fewer charts" : "More charts"}<Icon name="fold" size={18} className={cx("transition-transform", more && "rotate-180")} /></button>{!more && <p className="mt-2.5 text-[15px] leading-[21px] text-dim">Rivers, races, bubbles, rings and calendars of the same sales.</p>}</div>
      {more && <div className="enter">
      {moving.length > 0 && <section className="mt-12">
        <Title note="Every chart can be drawn another way with the small buttons.">How it is moving</Title>
        <div className="grid gap-4 @min-[760px]:grid-cols-2">{moving.map((k, i) => <div key={`${k} ${lead} ${v.measure}`} className={cx("min-w-0", (k === "river" || (i === moving.length - 1 && (moving.length - (moving[0] === "river" ? 1 : 0)) % 2 === 1)) && "@min-[760px]:col-span-2")}><Card title={NAMES[k]} first={k} table={mine} view={lane} pick={filter} mark={only[lead]} /></div>)}</div>
      </section>}

      {here.rows.length > 0 && <section className="mt-12">
        <Title note="Press any part to look only at that. Every picture follows.">{m.name} from every side</Title>
        <div className="grid gap-4 @min-[760px]:grid-cols-2">
          {tiles.map((d) => <Card key={`${d.name} ${v.measure}`} title={d.name} table={but(d.name)} view={{ measure: v.measure, by: d.name }} pick={filter} mark={only[d.name]} max={6} />)}
          {week && <div className={cx("min-w-0", tiles.length % 2 === 0 && "@min-[760px]:col-span-2")}><Card title="Day and time" table={here} view={{ measure: v.measure, by: "Day of the week", and: "Time of day" }} /></div>}
        </div>
      </section>}
      </div>}

      <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3 text-[15px] leading-[21px]">
        {!space.sample && !home && <p className="rounded-[14px] bg-warn-soft px-4 py-3">This file is only in this browser. {BACKEND && <button type="button" className="font-semibold underline underline-offset-3" onClick={() => setSigning("new")}>Save it to my account</button>}</p>}
        {t.sample && <><p className="text-dim">{t.name} is a made-up business.</p><button type="button" className="flex items-center gap-1.5 font-semibold text-go hover:underline" onClick={() => save(`${t.name}.csv`, shopCsv(SHOPS.find((s) => s.name === t.name)!.id))}><Icon name="down" size={16} />Download this sample</button></>}
      </div>
    </div>
  );
}
