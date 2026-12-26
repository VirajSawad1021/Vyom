"use client";

import { useEffect, useRef, useState } from "react";
import { Icon, Mark } from "./icons";
import { call, useShop } from "./store";
import { cx } from "./ui";

/** Google's own mark, in the colours it asks for. */
const Google = () => <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden><path fill="#EA4335" d="M24 9.500c3.540 0 6.710 1.220 9.210 3.600l6.850-6.850C35.900 2.380 30.470 0 24 0 14.620 0 6.510 5.380 2.560 13.220l7.980 6.190C12.430 13.720 17.740 9.500 24 9.500z" /><path fill="#4285F4" d="M46.980 24.550c0-1.570-.15-3.090-.38-4.550H24v9.020h12.940c-.58 2.960-2.260 5.480-4.780 7.180l7.730 6c4.510-4.180 7.090-10.360 7.090-17.650z" /><path fill="#FBBC05" d="M10.530 28.590c-.48-1.450-.76-2.990-.76-4.590s.27-3.140.76-4.590l-7.980-6.190C.92 16.460 0 20.120 0 24c0 3.880.92 7.540 2.560 10.780l7.970-6.190z" /><path fill="#34A853" d="M24 48c6.480 0 11.930-2.130 15.890-5.810l-7.730-6c-2.150 1.450-4.920 2.300-8.160 2.300-6.260 0-11.570-4.220-13.470-9.910l-7.980 6.190C6.510 42.620 14.620 48 24 48z" /></svg>;

/** Sign in, or make an account, without leaving what is on screen. */
export function SignIn() {
  const { enter, park, signing, setSigning, space, data } = useShop(), ref = useRef<HTMLDialogElement>(null), [fresh, setFresh] = useState(signing === "new"), [bad, setBad] = useState(""), [busy, setBusy] = useState(false), [sent, setSent] = useState(""), [joins, setJoins] = useState(false);
  useEffect(() => { const d = ref.current!; if (!d.open) d.showModal(); }, []);
  const [google, setGoogle] = useState(false);
  useEffect(() => { let on = true; call<{ on: boolean }>("GET", "google/ready").then((g) => on && setGoogle(g.on), () => {}); return () => { on = false; }; }, []);
  const loose = !space.sample && data, close = () => setSigning("");
  const go = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const v = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    setBusy(true); setBad("");
    try { const to = await enter(fresh || joins ? "account" : "session", v); if (to) { setSent(to); setFresh(false); setJoins(false); setBusy(false); } } catch (x) { setBad((x as Error).message); setBusy(false); }
  };
  const field = "mt-1.5 h-12 w-full rounded-[10px] border border-line-2 bg-white px-3.5 text-[17px] outline-none focus:border-go focus:ring-1 focus:ring-go";
  return (
    <dialog ref={ref} onClose={close} onMouseDown={(e) => e.target === ref.current && close()} aria-labelledby="sign-in" className="office enter fixed left-1/2 top-1/2 max-h-[calc(100dvh-24px)] w-[min(440px,calc(100vw-24px))] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-[20px] bg-page shadow-[0_24px_80px_rgb(11_23_56/.35)]">
      <form onSubmit={go} className="p-7 text-[15px] leading-[21px]">
        <div className="flex items-start justify-between"><Mark size={32} /><button type="button" aria-label="Close" onClick={close} className="-mr-2 -mt-2 grid h-10 w-10 place-items-center rounded-full hover:bg-wash"><Icon name="x" size={20} /></button></div>
        <h2 id="sign-in" className="mt-5 text-[28px] font-semibold leading-[32px] tracking-[-0.018em]">{joins ? "Join your team" : fresh ? "Keep your business in Vyom" : "Welcome back"}</h2>
        <p className="mt-2 text-dim">{joins ? "The owner gives you a code. Choose your own email and password." : loose ? `${data.name} will be saved to your account.` : "Your files and your cash plan stay saved for next time."}</p>
        {google && !joins && <div className="enter"><a href="/api/google" onClick={() => park()} className="mt-6 flex h-12 w-full items-center justify-center gap-3 rounded-full border border-line-2 bg-white text-[16px] font-semibold transition-colors hover:bg-wash"><Google />Continue with Google</a><p className="mt-5 flex items-center gap-3 text-dim before:h-px before:flex-1 before:bg-line after:h-px after:flex-1 after:bg-line">or use your email</p></div>}
        <div className="mt-6 space-y-4">
          {joins && <label className="block font-semibold">Team code<input name="join" required maxLength={20} autoComplete="off" autoCapitalize="characters" spellCheck={false} autoFocus className={cx(field, "uppercase")} /></label>}
          {fresh && !joins && <label className="block font-semibold">Business name<input name="shop" required maxLength={60} autoComplete="organization" autoFocus className={field} /></label>}
          <label className="block font-semibold">Email<input name="email" type="email" required maxLength={200} autoComplete="email" className={field} /></label>
          <label className="block font-semibold">Password<input name="password" type="password" required minLength={fresh || joins ? 8 : undefined} maxLength={200} autoComplete={fresh || joins ? "new-password" : "current-password"} className={field} />{(fresh || joins) && <span className="mt-1.5 block font-normal text-dim">At least 8 characters.</span>}</label>
        </div>
        {sent && !bad && <p role="status" className="enter mt-4 rounded-[10px] bg-sky px-3.5 py-2.5 font-medium">We sent a link to {sent}. Open it, then sign in here.</p>}
        {bad && <p role="alert" className="enter mt-4 rounded-[10px] bg-bad-soft px-3.5 py-2.5 font-medium text-bad">{bad}</p>}
        <button disabled={busy} className={cx("mt-6 h-12 w-full rounded-full bg-go text-[16px] font-semibold text-white hover:bg-go-2", busy && "opacity-60")}>{joins ? "Join" : fresh ? "Create my account" : "Sign in"}</button>
        <p className="mt-4 text-center text-dim">{fresh || joins ? "Already have an account?" : "New here?"} <button type="button" className="font-semibold text-go hover:underline" onClick={() => { setFresh(!fresh && !joins); setJoins(false); setBad(""); }}>{fresh || joins ? "Sign in" : "Create an account"}</button></p>
        {!joins && <p className="mt-2 text-center text-dim">Work here? <button type="button" className="font-semibold text-go hover:underline" onClick={() => { setJoins(true); setFresh(false); setBad(""); }}>Join with a team code</button></p>}
      </form>
    </dialog>
  );
}
