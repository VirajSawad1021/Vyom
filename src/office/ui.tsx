"use client";

import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { rs } from "@/lib/format";
import { Icon, type IconName } from "./icons";

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");
const TONES = { good: "bg-good-soft text-good", warn: "bg-warn-soft text-warn", bad: "bg-bad-soft text-bad", cool: "bg-sky text-go-2", plain: "bg-wash-2 text-dim" };
export type Tone = keyof typeof TONES;
export const Tag = ({ tone = "plain", children }: { tone?: Tone; children: React.ReactNode }) => <span className={cx("inline-flex h-[22px] items-center rounded-[5px] px-2 text-[13px] font-semibold leading-none whitespace-nowrap", TONES[tone])}>{children}</span>;

export const Btn = ({ icon, go, sm, bare, className, children, ...rest }: { icon?: IconName; go?: boolean; sm?: boolean; bare?: boolean } & React.ButtonHTMLAttributes<HTMLButtonElement>) => <button type="button" className={cx("btn", go && "btn-go", sm && "btn-sm", bare && "btn-bare", !children && "!px-0 aspect-square", className)} {...rest}>{icon && <Icon name={icon} size={sm ? 14 : 16} />}{children}</button>;

/** The strip at the top of every screen: what it is and what you can do. */
export const Head = ({ title, sub, children }: { title: React.ReactNode; sub?: React.ReactNode; children?: React.ReactNode }) => (
  <header className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-3 px-4 pb-4 pt-5 lg:px-6">
    <div className="min-w-0 flex-1 basis-[260px]"><h1 className="text-[24px] font-semibold leading-[30px] tracking-[-0.018em]">{title}</h1>{sub && <div className="mt-0.5 text-[15px] text-dim" aria-live="polite">{sub}</div>}</div>
    <div className="flex flex-wrap items-center gap-2">{children}</div>
  </header>
);
export const Block = ({ title, note, more, children, className, spot }: { spot?: string; title: React.ReactNode; note?: React.ReactNode; more?: React.ReactNode; children: React.ReactNode; className?: string }) => <section data-spot={spot} className={cx("min-w-0", className)}><div className="flex min-h-[36px] items-center gap-2 border-b border-line-2 pb-1.5"><h2 className="text-[16px] font-semibold tracking-[-0.01em]">{title}</h2>{note && <span className="text-dim">{note}</span>}<span className="ml-auto flex items-center gap-2">{more}</span></div>{children}</section>;
export const None = ({ children }: { children: React.ReactNode }) => <p className="py-5 text-dim">{children}</p>;
export const More = ({ to, children }: { to: string; children: React.ReactNode }) => <Link href={to} className="link text-go">{children}</Link>;

export type Figure = { name: string; n: React.ReactNode; sub: React.ReactNode; to?: string; blue?: boolean };
export const Figures = ({ rows }: { rows: Figure[] }) => (
  <dl className={cx("grid shrink-0 grid-cols-2 border-y border-line", rows.length === 5 ? "@4xl:grid-cols-[1.25fr_repeat(4,1fr)]" : rows.length === 3 ? "@4xl:grid-cols-3" : "@4xl:grid-cols-4")}>
    {rows.map((r, i) => {
      const look = cx("group block border-line px-4 py-3.5 lg:px-6", i > 0 && "@4xl:border-l", rows.length % 2 ? i > 0 && i % 2 === 0 && "@max-4xl:border-l" : i % 2 === 1 && "@max-4xl:border-l", i > (rows.length % 2 ? 0 : 1) && "@max-4xl:border-t", rows.length % 2 === 1 && i === 0 && "@max-4xl:col-span-2");
      const inside = <><dt className="font-medium text-dim">{r.name}</dt><dd className={cx("num mt-0.5 text-[28px] font-semibold leading-[34px] tracking-[-0.022em]", r.blue && "text-go")}>{r.n}</dd><dd className="text-[13px] leading-[18px] text-dim">{r.sub}</dd></>;
      return r.to ? <Link key={r.name} href={r.to} className={cx(look, "transition-colors hover:bg-wash")}>{inside}</Link> : <div key={r.name} className={look}>{inside}</div>;
    })}
  </dl>
);

/** A number that counts to its new value, so a change is seen. Screen readers get the final value once. */
export function Count({ value, format = rs }: { value: number; format?: (n: number) => string }) {
  const el = useRef<HTMLSpanElement>(null), shown = useRef(value);
  useLayoutEffect(() => {
    const from = shown.current, span = el.current!;
    if (from === value || matchMedia("(prefers-reduced-motion: reduce)").matches) { shown.current = value; return; }
    const start = performance.now();
    let raf = 0;
    const step = (t: number) => {
      const k = 1 - (1 - Math.min(1, Math.max(0, (t - start) / 550))) ** 3;
      shown.current = Math.round(from + (value - from) * k);
      span.textContent = format(shown.current);
      if (k < 1) raf = requestAnimationFrame(step);
    };
    span.textContent = format(from);
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value, format]);
  return <span className="num whitespace-nowrap"><span ref={el} aria-hidden>{format(value)}</span><span className="sr-only">{format(value)}</span></span>;
}
export const whole = (n: number) => String(n);
export const Switch = ({ on, set, label }: { on: boolean; set: (on: boolean) => void; label: string }) => <button type="button" role="switch" aria-checked={on} aria-label={label} className="switch" onClick={() => set(!on)} />;

const digits = (s: string) => Number(s.replace(/\D/g, "").slice(0, 8));
export const Money = ({ value, set, label, className }: { value: number; set: (n: number) => void; label: string; className?: string }) => <span className={cx("relative block", className)}><span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-faint">Rs.</span><input className="input num w-full !pl-9 text-right font-semibold" inputMode="numeric" aria-label={label} value={value.toLocaleString("en-IN")} onChange={(e) => set(digits(e.target.value))} /></span>;
/** A detail the shop may not know yet. Empty means unknown, which is not the same as 0. */
export const Known = ({ value, set, label, min = 0 }: { value: number | null; set: (n: number | null) => void; label: string; min?: number }) => <input className="input num w-full max-w-[110px]" inputMode="numeric" aria-label={label} placeholder="Add" data-need={value === null} value={value ?? ""} onChange={(e) => { const s = e.target.value.replace(/\D/g, ""); set(s === "" ? null : Math.max(min, digits(s))); }} />;

/** Kept, sent back and cancelled, as one bar. */
export const SPLIT = [["kept", "Stayed sold", "bg-go"], ["returned", "Sent back", "bg-[#93a7cf]"], ["cancelled", "Cancelled", "bg-[#d5ddeb]"]] as const;
export const Split = ({ of, className = "h-2.5" }: { of: Record<"kept" | "returned" | "cancelled", number>; className?: string }) => <span className={cx("bar-out flex w-full gap-[2px] overflow-hidden rounded-[4px]", className)} aria-hidden>{SPLIT.map(([k, , look]) => <i key={k} className={cx("transition-[flex-grow] duration-500 ease-settle", look)} style={{ flexGrow: of[k], flexBasis: 0 }} />)}</span>;
export const SplitKey = () => <p className="flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-dim">{SPLIT.map(([k, name, look]) => <span key={k} className="flex items-center gap-1.5"><i className={cx("h-2.5 w-2.5 rounded-[2px]", look)} />{name}</span>)}</p>;

export type Ask = { id: string; name: string; type?: "text" | "number" | "date" | "select" | "password"; options?: [string, string][]; need?: boolean; hint?: string; min?: number; max?: string; wide?: boolean };
export type Values = Record<string, string>;
/** A panel from the right for adding one thing. */
export function Sheet({ title, asks, start, save, close, go, check, note }: { title: string; note?: string; asks: Ask[]; start: Values; save: (v: Values) => void | Promise<void>; close: () => void; go: string; check?: (v: Values) => string | null }) {
  const ref = useRef<HTMLDialogElement>(null), [v, setV] = useState(start), [bad, setBad] = useState("");
  useEffect(() => { const d = ref.current!; if (!d.open) d.showModal(); }, []);
  const set = (id: string, x: string) => { setV((o) => ({ ...o, [id]: x })); setBad(""); };
  return (
    <dialog ref={ref} onClose={close} onClick={(e) => e.target === ref.current && close()} aria-label={title} className="office sheet fixed inset-y-0 left-auto right-0 h-dvh w-full bg-page shadow-[-16px_0_48px_rgb(11_23_56/.18)] sm:w-[440px]">
      <form className="flex h-full flex-col" onSubmit={async (e) => { e.preventDefault(); const no = check?.(v); if (no) return setBad(no); try { await save(v); close(); } catch (x) { setBad((x as Error).message); } }}>
        <div className="flex h-14 shrink-0 items-center justify-between border-b border-line px-5"><h2 className="text-[17px] font-semibold">{title}</h2><Btn icon="x" bare aria-label="Close" onClick={close} /></div>
        <div className="grid flex-1 grid-cols-2 content-start gap-x-3 gap-y-5 overflow-y-auto p-5">
          {note && <p className="col-span-2 text-[15px] leading-[21px]">{note}</p>}
          {asks.map((a, i) => <label key={a.id} className={cx("block min-w-0", a.wide && "col-span-2")}><span className="mb-1 block font-semibold">{a.name}</span>
            {a.type === "select" ? <select className="input w-full" value={v[a.id]} onChange={(e) => set(a.id, e.target.value)}>{a.options!.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select>
              : <input className="input w-full" autoFocus={i === 0} type={a.type ?? "text"} required={a.need} min={a.min} max={a.max} maxLength={a.type === "password" ? 200 : 80} autoComplete={a.type === "password" ? "current-password" : "off"} value={v[a.id]} onChange={(e) => set(a.id, e.target.value)} />}
            {a.hint && <span className="mt-1 block text-[13px] leading-[18px] text-dim">{a.hint}</span>}</label>)}
        </div>
        {bad && <p role="alert" className="border-t border-line px-5 pt-3 font-medium text-bad">{bad}</p>}
        <div className="flex shrink-0 justify-end gap-2 border-t border-line px-5 py-3"><Btn onClick={close}>Cancel</Btn><button className="btn btn-go">{go}</button></div>
      </form>
    </dialog>
  );
}
export function save(name: string, text: string) {
  const url = URL.createObjectURL(new Blob(["\uFEFF", text], { type: "text/csv;charset=utf-8" }));
  Object.assign(document.createElement("a"), { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
