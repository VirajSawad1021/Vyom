"use client";

import { useEffect, useRef, useState } from "react";
import { Icon, Mark } from "./icons";
import { useShop } from "./store";
import { cx } from "./ui";

/** Sign in, or make an account, without leaving what is on screen. */
export function SignIn() {
  const { enter, signing, setSigning, space, data } = useShop(), ref = useRef<HTMLDialogElement>(null), [fresh, setFresh] = useState(signing === "new"), [bad, setBad] = useState(""), [busy, setBusy] = useState(false), [sent, setSent] = useState("");
  useEffect(() => { const d = ref.current!; if (!d.open) d.showModal(); }, []);
  const loose = !space.sample && data, close = () => setSigning("");
  const go = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const v = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    setBusy(true); setBad("");
    try { const to = await enter(fresh ? "account" : "session", v); if (to) { setSent(to); setFresh(false); setBusy(false); } } catch (x) { setBad((x as Error).message); setBusy(false); }
  };
  const field = "mt-1.5 h-12 w-full rounded-[10px] border border-line-2 bg-white px-3.5 text-[17px] outline-none focus:border-go focus:ring-1 focus:ring-go";
  return (
    <dialog ref={ref} onClose={close} onMouseDown={(e) => e.target === ref.current && close()} aria-labelledby="sign-in" className="office enter fixed left-1/2 top-1/2 max-h-[calc(100dvh-24px)] w-[min(440px,calc(100vw-24px))] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-[20px] bg-page shadow-[0_24px_80px_rgb(11_23_56/.35)]">
      <form onSubmit={go} className="p-7 text-[15px] leading-[21px]">
        <div className="flex items-start justify-between"><Mark size={32} /><button type="button" aria-label="Close" onClick={close} className="-mr-2 -mt-2 grid h-10 w-10 place-items-center rounded-full hover:bg-wash"><Icon name="x" size={20} /></button></div>
        <h2 id="sign-in" className="mt-5 text-[28px] font-semibold leading-[32px] tracking-[-0.018em]">{fresh ? "Keep your business in Vyom" : "Welcome back"}</h2>
        <p className="mt-2 text-dim">{loose ? `${data.name} will be saved to your account.` : "Your files and your cash plan stay saved for next time."}</p>
        <div className="mt-6 space-y-4">
          {fresh && <label className="block font-semibold">Business name<input name="shop" required maxLength={60} autoComplete="organization" autoFocus className={field} /></label>}
          <label className="block font-semibold">Email<input name="email" type="email" required maxLength={200} autoComplete="email" className={field} /></label>
          <label className="block font-semibold">Password<input name="password" type="password" required minLength={fresh ? 8 : undefined} maxLength={200} autoComplete={fresh ? "new-password" : "current-password"} className={field} />{fresh && <span className="mt-1.5 block font-normal text-dim">At least 8 characters.</span>}</label>
        </div>
        {sent && !bad && <p role="status" className="enter mt-4 rounded-[10px] bg-sky px-3.5 py-2.5 font-medium">We sent a link to {sent}. Open it, then sign in here.</p>}
        {bad && <p role="alert" className="enter mt-4 rounded-[10px] bg-bad-soft px-3.5 py-2.5 font-medium text-bad">{bad}</p>}
        <button disabled={busy} className={cx("mt-6 h-12 w-full rounded-full bg-go text-[16px] font-semibold text-white hover:bg-go-2", busy && "opacity-60")}>{fresh ? "Create my account" : "Sign in"}</button>
        <p className="mt-4 text-center text-dim">{fresh ? "Already have one?" : "New here?"} <button type="button" className="font-semibold text-go hover:underline" onClick={() => { setFresh(!fresh); setBad(""); }}>{fresh ? "Sign in" : "Create an account"}</button></p>
      </form>
    </dialog>
  );
}
