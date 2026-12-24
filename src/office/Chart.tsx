"use client";

import { cross, measureOf, show, split, type Part, type Table, type View } from "@/lib/data";
import { date } from "@/lib/format";
import { cx } from "./ui";

const nice = (n: string) => (/^\d{4}-\d{2}-\d{2}$/.test(n) ? date(n) : n);

/** One split of any table: bars for one dimension, columns for dates, a shaded grid for two dimensions together. */
export function SplitChart({ table, view, pick, dark, big, mark, max = 12 }: { table: Table; view: View; pick?: (value: string, by: string) => void; dark?: boolean; /** Roomier, for a page with one picture on it. */ big?: boolean; /** The bar this is about. Otherwise the longest one stands out. */ mark?: string; max?: number }) {
  const m = measureOf(table, view.measure), dim = dark ? "text-white/65" : "text-dim", few = Math.min(12, table.rows.length / 40);
  if (view.and) {
    const { rows, cols, cells } = cross(table, { ...view, and: view.and }, max > 8 ? 8 : max), solid = cells.flat().filter((c) => c.n >= few), top = Math.max(...solid.map((c) => c.value), 0), low = Math.min(...solid.map((c) => c.value), top);
    return (
      <div className="overflow-x-auto pb-1"><table className={cx("w-full table-fixed border-separate border-spacing-[3px]", big ? "text-[16px]" : "text-[14px]")} style={dark ? undefined : { minWidth: 96 + cols.length * (m.money ? 84 : 62) }}>
        <thead><tr><th className="w-[23%]"><span className="sr-only">{view.by}</span></th>{cols.map((c) => <th key={c.name} scope="col" className={cx("truncate px-1 pb-1.5 text-center text-[13px] font-medium", dim)} title={c.name}>{nice(c.name)}</th>)}</tr></thead>
        <tbody>{cells.map((l, i) => <tr key={rows[i].name}><th scope="row" className="truncate pr-2 text-left font-medium" title={rows[i].name}>{nice(rows[i].name)}</th>{l.map((c, j) => {
          const k = c.n >= few ? (top > low ? (c.value - low) / (top - low) : 1) : 0, best = c.n >= few && c.value === top && top > 0;
          return <td key={cols[j].name} className="p-0"><span title={`${c.name}: ${show(table, m, c.value)}, ${c.n} ${table.what}`} className={cx("num grid place-items-center transition-colors duration-500", big ? "h-[clamp(52px,8vh,76px)] rounded-[9px] text-[13px] md:text-[17px]" : cx("h-11 rounded-[5px]", m.money && "text-[13px]"), k > 0.52 ? "text-white" : dark ? "text-white/85" : "text-ink", best && "font-semibold")} style={{ background: dark ? `color-mix(in oklab, #3b74ff ${Math.round(k * 100)}%, #17264f)` : `color-mix(in oklab, #1d4fe0 ${Math.round(k * 100)}%, #edf2fd)` }}>{c.n ? show(table, m, c.value) : <span className="opacity-40">0</span>}</span></td>;
        })}</tr>)}</tbody>
      </table></div>
    );
  }
  const parts = split(table, view), top = Math.max(1e-9, ...parts.map((p) => p.value)), isDate = table.columns.find((c) => c.name === view.by)?.kind === "date";
  if (isDate) {
    const every = Math.ceil(parts.length / 7);
    return (
      <div role="img" aria-label={`${m.name} by day, from ${nice(parts[0]?.name ?? "")} to ${nice(parts.at(-1)?.name ?? "")}. Highest: ${show(table, m, top)}.`}>
        <p className={cx("num mb-1 text-[13px]", dim)}>{show(table, m, top)}</p>
        <div className={cx("flex items-end gap-[3px] border-b border-t border-t-line", big ? "h-[clamp(200px,34vh,320px)]" : "h-[220px]", dark ? "border-white/20" : "border-line-2")}>{parts.map((p) => <span key={p.name} title={`${nice(p.name)}: ${show(table, m, p.value)}`} className={cx("bar-up min-w-0 flex-1 rounded-t-[3px] transition-[height] duration-500 ease-settle", dark ? "bg-lit" : "bg-go")} style={{ height: `${(p.value / top) * 100}%` }} />)}</div>
        <div className={cx("mt-1.5 flex gap-[3px] text-[13px]", dim)}>{parts.map((p, i) => <span key={p.name} className="min-w-0 flex-1 whitespace-nowrap">{i % every === 0 && nice(p.name)}</span>)}</div>
      </div>
    );
  }
  const best = Math.max(...parts.filter((p) => p.n >= few).map((p) => p.value)), line = (p: Part) => <><span className="truncate text-left font-medium">{nice(p.name)}</span><span className={cx(big ? "h-8 rounded-r-[7px]" : "h-6 rounded-r-[4px]", dark ? "bg-white/8" : "bg-wash")}><i className={cx("bar-out block h-full rounded-r-[inherit] transition-[width,background-color] duration-500 ease-settle", (mark && parts.slice(0, max).some((x) => x.name === mark) ? p.name === mark : p.value === best) ? (dark ? "bg-lit" : "bg-go") : dark ? "bg-[#5c76b5]" : "bg-[#9db3e6]")} style={{ width: `${Math.max(p.value ? 0.6 : 0, (p.value / top) * 100)}%` }} /></span><span className="num text-right font-semibold">{show(table, m, p.value)}</span></>;
  const row = cx("grid w-full items-center", big ? "h-[52px] grid-cols-[minmax(92px,22%)_minmax(0,1fr)_minmax(64px,auto)] gap-4 text-[17px]" : "h-10 grid-cols-[minmax(84px,30%)_minmax(0,1fr)_minmax(56px,auto)] gap-3 text-[15px]");
  return <ul>{parts.slice(0, max).map((p) => <li key={p.name}>{pick ? <button type="button" onClick={() => pick(p.name, view.by)} title={`${p.n} ${table.what}. Press to look inside ${p.name}.`} className={cx(row, "rounded-[6px] hover:bg-wash")}>{line(p)}</button> : <div className={row}>{line(p)}</div>}</li>)}{parts.length > max && <li className={cx("pt-2 text-[14px]", dim)}>and {parts.length - max} more</li>}</ul>;
}
