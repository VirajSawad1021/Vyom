"use client";

import { useMemo } from "react";
import type { Span } from "@/lib/board";
import { measureOf, show, type Table, type View } from "@/lib/data";
import { ranks } from "@/lib/today";
import { cx } from "./ui";

/** Bars and figures in one table, so nobody has to choose between seeing it and reading it. Press a row to look only at that. */
export function Ranks({ table, view, span, max, pick, mark }: { table: Table; view: View; span?: Span | null; max: number; pick?: (name: string) => void; mark?: string }) {
  const m = measureOf(table, view.measure), { rows, days } = useMemo(() => ranks(table, view, span), [table, view, span]), most = Math.max(1e-9, ...rows.map((r) => r.value)), list = rows.slice(0, max), share = list.some((r) => r.share !== null), moved = days > 0 && list.some((r) => r.moved !== null);
  const sign = (n: number) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${show(table, m, Math.abs(n))}`;
  return (
    <>
      <table className="num w-full border-collapse text-[15px] leading-[20px]">
        <thead><tr className="text-left text-[13px] text-dim [&>th]:pb-2 [&>th]:font-medium"><th scope="col">{view.by}</th><th scope="col" className="pl-3 text-right">{m.name}</th>{share && <th scope="col" className="hidden pl-4 text-right @min-[460px]/rank:table-cell">Share</th>}{moved && <th scope="col" className="pl-4 text-right">Change</th>}</tr></thead>
        <tbody>{list.map((r) => { const off = mark !== undefined && mark !== r.name, bar = <span aria-hidden className={cx("bar-out mt-1.5 block h-1.5 rounded-full transition-[width] duration-500 ease-settle", off ? "bg-[#c3cfe8]" : "bg-go")} style={{ width: `${Math.max(1.5, (Math.max(0, r.value) / most) * 100)}%` }} />; return (
          <tr key={r.name} className="border-t border-line align-top [&>td]:py-2.5">
            <th scope="row" className="w-full max-w-0 py-2.5 text-left font-semibold">{pick ? <button type="button" aria-pressed={mark === r.name} onClick={() => pick(r.name)} className="block w-full text-left hover:text-go"><span className="block truncate">{r.name}</span>{bar}</button> : <><span className="block truncate">{r.name}</span>{bar}</>}</th>
            <td className="whitespace-nowrap pl-3 text-right font-semibold">{show(table, m, r.value)}</td>
            {share && <td className="hidden whitespace-nowrap pl-4 text-right text-dim @min-[460px]/rank:table-cell">{Math.round((r.share ?? 0) * 100)}%</td>}
            {moved && <td className={cx("whitespace-nowrap pl-4 text-right", !r.moved ? "text-dim" : m.how === "share" ? "text-ink" : r.moved > 0 ? "text-good" : "text-bad")}>{r.moved === null ? "" : r.moved ? sign(r.moved) : "Same"}</td>}
          </tr>); })}</tbody>
      </table>
      {(moved || rows.length > max) && <p className="mt-2.5 border-t border-line pt-2.5 text-[13px] leading-[18px] text-dim">{rows.length > max && `The top ${max} of ${rows.length}. `}{moved && (span ? `Change is against the ${days} days before.` : `Change is the last ${days} days against the ${days} before.`)}</p>}
    </>
  );
}
