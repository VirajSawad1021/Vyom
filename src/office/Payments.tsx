"use client";

import { useEffect, useRef } from "react";
import { count, date, plain, rs } from "@/lib/format";
import type { Paper } from "./store";
import { Btn } from "./ui";

/** A statement is money, not sales, so the owner sees what was counted and what was not before it is used. */
export function Payments({ paper, settle }: { paper: Paper; settle: (how: "payments" | "whole" | "drop") => Promise<void> }) {
  const ref = useRef<HTMLDialogElement>(null), { from, count: n, total, first, last, left } = paper.read, drop = () => void settle("drop");
  useEffect(() => { const d = ref.current!; if (!d.open) d.showModal(); }, []);
  const rows = ([["Money you sent or spent", left.out], ["Failed, pending or refunded", left.failed], ["Top-ups, cashback and refunds to you", left.moved], ["Listed twice", left.twice], ["Date or amount Vyom couldn't read", left.unread]] as const).filter(([, x]) => x);
  return (
    <dialog ref={ref} onClose={drop} onClick={(e) => e.target === ref.current && drop()} aria-labelledby="payments" className="office sheet fixed inset-y-0 left-auto right-0 h-dvh w-full bg-page shadow-[-16px_0_48px_rgb(11_23_56/.18)] sm:w-[440px]">
      <div className="flex h-full flex-col">
        <div className="flex h-14 shrink-0 items-center justify-between border-b border-line px-5"><h2 id="payments" className="text-[17px] font-semibold">{from ? `Your ${from} statement` : "This looks like a statement"}</h2><Btn icon="x" bare aria-label="Close" onClick={drop} /></div>
        <div className="flex-1 overflow-y-auto p-5 text-[15px] leading-[21px]">
          <p className="font-medium text-dim">Payments you received</p>
          <p className="num mt-0.5 text-[34px] font-semibold leading-[42px] tracking-[-0.022em]">{rs(total)}</p>
          <p className="text-dim">{plain(n)} {n === 1 ? "payment" : "payments"}, {first === last ? date(first) : `${date(first)} to ${date(last)}`}</p>
          {rows.length > 0 && <><h3 className="mt-7 border-b border-line-2 pb-2 text-[16px] font-semibold">Not counted</h3><dl>{rows.map(([name, x]) => <div key={name} className="flex justify-between gap-4 border-b border-line py-2.5"><dt>{name}</dt><dd className="num font-semibold">{count(x, "row")}</dd></div>)}</dl></>}
          <h3 className="mt-7 text-[16px] font-semibold">Before you use it</h3>
          <ul className="mt-2 list-disc space-y-2 pl-5"><li>Cash sales aren&apos;t in a statement, so your real sales may be higher.</li><li>It doesn&apos;t say which items were sold.</li><li>Money from family or friends is counted too. Delete those rows from the file first if you have any.</li></ul>
          <p className="mt-5 text-dim">Vyom keeps the date, time and amount{/Paid with|Counter/.test(paper.read.csv.split("\r\n", 1)[0]) ? ", and the bank or counter if it's listed" : ""}. Customer names, phone numbers and your balance are left out.</p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-line px-5 py-3"><button type="button" onClick={() => void settle("whole")} className="link mr-auto text-dim">Not a statement?</button><Btn onClick={drop}>Cancel</Btn><Btn go autoFocus onClick={() => void settle("payments")}>Use these payments</Btn></div>
      </div>
    </dialog>
  );
}
