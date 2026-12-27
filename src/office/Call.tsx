"use client";

import { useEffect, useRef, useState } from "react";
import { Graph } from "./Graphs";
import { Icon } from "./icons";
import { Face } from "./Orb";
import { useShop } from "./store";
import { cx } from "./ui";
import { hush, Languages, level, listen, speak, tongue, useTongue, useVoice } from "./voice";

const BYE = /^(ok(ay)?[, ]*)?(bye|good ?bye|bye bye|stop|end( the)? call|hang up|that'?s (all|it)|thank you,? bye|thanks,? bye)[.! ]*$|^(ल |हुन्छ,? )?(धन्यवाद|बाई|बाइ|बाई बाई|पुग्यो|भयो|बन्द गर(्नुस्|्नुहोस्)?|फेरि भेटौंला)[।.! ]*$/i;
const BARS = 41;

/** The sound itself, theirs or Vyom's. Drawn straight to the page, since it changes with every frame. */
function Wave() {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const bars = [...box.current!.children] as HTMLElement[], past = Array<number>(Math.ceil(BARS / 2)).fill(0), still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let on = 0, last = 0;
    const draw = (t: number) => {
      on = requestAnimationFrame(draw);
      if (t - last < (still ? 200 : 45)) return;
      last = t; past.unshift(level()); past.pop();
      // The newest sound is in the middle and moves outwards.
      bars.forEach((b, i) => { const far = Math.abs(i - (BARS - 1) / 2); b.style.transform = `scaleY(${Math.max(0.06, Math.min(1, past[still ? 0 : far] * (1 - far / BARS)))})`; });
    };
    on = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(on);
  }, []);
  return <div ref={box} aria-hidden className="flex h-14 items-center justify-center gap-[4px]">{Array.from({ length: BARS }, (_, i) => <i key={i} className="h-full w-[4px] rounded-full bg-white/85 transition-transform duration-75" style={{ transform: "scaleY(.06)" }} />)}</div>;
}

type On = { say: (t: string) => void; heard: (t: string) => void; state: (s: "on" | "hearing" | "quiet") => void; bad: (t: string) => void; ask: (q: string) => Promise<string | void>; end: () => void };
/** The back and forth itself: listen, answer, listen again. It waits to be pressed after two silences. */
function converse(on: On) {
  let live = true, cut: AbortController | null = null;
  const say = async (t: string) => { on.say(t); await speak(t); };
  return {
    async run(hello?: string) {
      on.bad(""); on.state("on");
      if (hello) await say(hello);
      for (let silent = 0; live;) {
        cut = new AbortController(); on.state("on");
        let q: string | null;
        try { q = await listen({ stop: cut.signal, reading: () => live && on.state("hearing") }); } catch (e) { if (live) { on.bad((e as Error).message); on.state("quiet"); } return; }
        if (!live) return;
        if (!q) { if (++silent < 2) continue; return on.state("quiet"); }
        silent = 0; on.heard(q); on.state("on");
        if (BYE.test(q)) { await say(tongue() === "ne" ? "हुन्छ, फेरि भेटौँला।" : "Talk soon."); if (live) on.end(); return; }
        const got = await on.ask(q);
        if (live && got) await say(got);
      }
    },
    /** They have finished speaking. */
    done: () => cut?.abort(),
    quit() { live = false; cut?.abort("gone"); hush(); },
  };
}

/** A call with Vyom: it listens, answers out loud, shows the chart, and listens again until you hang up. */
export function Call() {
  const { data, log, ask, setCalling } = useShop(), ref = useRef<HTMLDialogElement>(null), voice = useVoice(), [heard, setHeard] = useState(""), [said, setSaid] = useState(""), [state, setState] = useState<"on" | "hearing" | "quiet">("on"), [bad, setBad] = useState(""), [began] = useState(() => log.at(-1)?.id ?? 0);
  const last = log.at(-1), fresh = last && last.id > began && last.done > last.got.steps.length ? last : null, view = fresh?.got.view, busy = !!last && last.id > began && last.done <= last.got.steps.length;
  const talk = useRef<ReturnType<typeof converse> | null>(null), asks = useRef(ask), [lang] = useTongue(), name = useRef(data?.name), end = () => setCalling(false);
  useEffect(() => { asks.current = ask; });
  useEffect(() => {
    const about = name.current, hello = lang === "ne" ? (about ? `नमस्ते। ${about} बारे के जान्न चाहनुहुन्छ?` : "नमस्ते। पहिले बिक्रीको फाइल थप्नुहोस्, अनि म प्रश्नको जवाफ दिन सक्छु।") : about ? `Hi. What would you like to know about ${about}?` : "Hi. Add a sales file first, and I can answer questions about it.";
    const d = ref.current!, c = converse({ say: setSaid, heard: setHeard, state: setState, bad: setBad, ask: (q) => asks.current(q), end: () => setCalling(false) });
    talk.current = c;
    if (!d.open) d.showModal();
    // One moment later, so that a second start straight after the first never makes two calls.
    const t = setTimeout(() => void c.run(hello), 50);
    return () => { clearTimeout(t); c.quit(); };
  }, [setCalling, lang]);
  const now = bad ? "" : busy ? "Working it out" : state === "hearing" ? "Got it" : state === "quiet" ? "Press the ball when you want to talk" : voice === "talking" ? "Press the ball to interrupt" : voice === "listening" ? "Listening" : "One moment";
  const press = () => { if (state === "quiet") return void talk.current?.run(); if (voice === "talking") return hush(); if (voice === "listening") talk.current?.done(); };
  return (
    <dialog ref={ref} aria-label="Talk to Vyom" onCancel={(e) => { e.preventDefault(); end(); }} className="call fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none overflow-hidden text-white">
      <div className={cx("mx-auto grid h-full max-w-[1360px] gap-x-12 px-5 pb-6 pt-6 md:px-10", view ? "grid-rows-[auto_minmax(0,1fr)] lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:grid-rows-1 lg:items-center" : "place-items-center")}>
        <div className="flex min-h-0 w-full flex-col items-center text-center">
          <Languages dark className="mb-6 max-lg:mb-4" />
          <button type="button" onClick={press} aria-label={state === "quiet" ? "Start talking" : voice === "talking" ? "Interrupt" : "I'm done talking"} className={cx("rounded-full transition-transform hover:scale-[1.03] active:scale-[0.98] [&_.orb]:transition-[width,height]", view && "max-lg:[&_.orb]:!h-20 max-lg:[&_.orb]:!w-20")}><Face size={168} follow /></button>
          <div className={cx("mt-5", view && "max-lg:mt-2")}><Wave /></div>
          <p role="status" className="mt-2 h-6 text-[16px] text-white/75">{now}</p>
          <div className="mt-3 max-h-[34dvh] max-w-[34ch] overflow-y-auto [scrollbar-width:none]" aria-live="polite">
            {heard && <p className="mb-2 text-[17px] text-white/70">{heard}</p>}
            {bad ? <p role="alert" className="text-[20px] font-semibold leading-[28px]">{bad}</p> : !busy && <p key={said} className={cx("enter font-semibold leading-[1.32] tracking-[-0.014em]", said.length > 130 ? "text-[19px]" : "text-[clamp(21px,2vw,28px)]")}>{said}</p>}
          </div>
          <div className="mt-6 flex gap-3">{(bad || state === "quiet") && <button type="button" onClick={() => void talk.current?.run()} className="flex h-13 items-center gap-2 rounded-full bg-white px-6 text-[16px] font-semibold text-ink"><Icon name="mic" size={19} />Talk</button>}<button type="button" onClick={end} className="flex h-13 items-center gap-2 rounded-full bg-[#d92d3a] px-6 text-[16px] font-semibold text-white transition-colors hover:bg-[#bd2230]"><Icon name="x" size={19} />End</button></div>
          {!view && <p className="mt-6 text-[14px] text-white/60">Your voice and the answers go to ElevenLabs{lang === "ne" && ", and Hugging Face translates them without the figures"}. Vyom keeps no recording.</p>}
        </div>
        {view && fresh.table && <div key={fresh.id} className="enter mt-5 min-h-0 w-full overflow-y-auto rounded-[24px] bg-white p-4 text-ink [scrollbar-width:thin] md:p-6 lg:mt-0 lg:max-h-[78dvh]"><h2 className="mb-3 text-[18px] font-semibold tracking-[-0.012em]">{fresh.q}</h2><Graph table={fresh.table} view={view} small /></div>}
      </div>
    </dialog>
  );
}
