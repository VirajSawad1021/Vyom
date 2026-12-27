"use client";

import { useEffect, useRef, useState } from "react";
import { addDays } from "@/lib/engine";
import { madeUp, WALLETS, type Wallet } from "@/lib/wallet";
import { Icon } from "./icons";
import { useShop } from "./store";
import { Btn, cx } from "./ui";

const Letter = ({ name, color }: { name: string; color: string }) => <span aria-hidden className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-[15px] font-semibold text-white" style={{ background: color }}>{name[0].toUpperCase()}</span>;

/** One button for each wallet. Vyom opens the statement the owner downloads: it is not connected to the wallet itself. */
export function Wallets({ className }: { className?: string }) {
  const { home } = useShop(), [on, setOn] = useState<Wallet | null>(null);
  if (home && home.user.role !== "owner") return null;
  return <>
    <ul className={cx("flex flex-wrap gap-2", className)}>{WALLETS.map((w) => <li key={w.name}><button type="button" aria-haspopup="dialog" onClick={() => setOn(w.name)} className="flex h-12 items-center gap-2.5 rounded-full bg-white pl-2 pr-5 text-[16px] font-semibold shadow-[0_0_0_1px_var(--color-line-2)] transition-[background-color,transform] hover:bg-wash active:scale-[0.98]"><Letter {...w} />{w.name}</button></li>)}</ul>
    {on && <Steps wallet={on} close={() => setOn(null)} />}
  </>;
}

function Steps({ wallet, close }: { wallet: Wallet; close: () => void }) {
  const { addFile, home, today } = useShop(), ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = ref.current!; if (!d.open) d.showModal(); }, []);
  const steps = [[`Open your statement in ${wallet}`, "Choose the days you want. Ten weeks or more gives the best guess at the next seven days."], ["Download it as Excel or CSV", "Vyom can't read a PDF."], ["Choose the file here", "You'll see what was counted before anything is used."]];
  return (
    <dialog ref={ref} onClose={close} onClick={(e) => e.target === ref.current && close()} aria-labelledby="wallet" className="office sheet fixed inset-y-0 left-auto right-0 h-dvh w-full bg-page text-left shadow-[-16px_0_48px_rgb(11_23_56/.18)] sm:w-[440px]">
      <div className="flex h-full flex-col">
        <div className="flex h-14 shrink-0 items-center justify-between border-b border-line px-5"><h2 id="wallet" className="text-[17px] font-semibold">Add your {wallet} payments</h2><Btn icon="x" bare aria-label="Close" onClick={close} /></div>
        <div className="flex-1 overflow-y-auto p-5 text-[15px] leading-[21px]">
          <ol className="space-y-6">{steps.map(([a, b], i) => <li key={a} className="flex gap-4"><span className="num grid h-8 w-8 shrink-0 place-items-center rounded-full bg-sky text-[15px] font-semibold text-go">{i + 1}</span><span><b className="block text-[16px] font-semibold leading-[22px]">{a}</b><span className="mt-0.5 block text-dim">{b}</span></span></li>)}</ol>
          <button type="button" onClick={() => { close(); document.getElementById("sales-file")!.click(); }} className="btn btn-go big mt-8 w-full"><Icon name="up" size={18} />Choose the statement</button>
          {!home && <button type="button" onClick={() => { close(); void addFile(new File([madeUp(wallet, addDays(today, -1))], `Made-up ${wallet} statement.csv`, { type: "text/csv" })); }} className="btn big mt-2.5 w-full">Try a made-up statement</button>}
          <p className="mt-6 text-dim">Vyom isn&apos;t connected to {wallet}. It only reads the file you choose.</p>
        </div>
      </div>
    </dialog>
  );
}
