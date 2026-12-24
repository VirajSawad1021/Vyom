"use client";

import { useRef, useState, useSyncExternalStore } from "react";
import { Icon } from "./icons";
import { cx } from "./ui";

type Heard = { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> };
type Ear = { lang: string; interimResults: boolean; start: () => void; stop: () => void; onresult: (e: Heard) => void; onerror: (e: { error: string }) => void; onend: () => void };
const ear = () => { const w = window as unknown as Record<string, (new () => Ear) | undefined>; return w.SpeechRecognition ?? w.webkitSpeechRecognition; };

/** Speak a question instead of typing it. The browser turns speech into text; the button is left out where it can't. */
export function Mic({ words, done, say, disabled }: { words: (t: string) => void; done: (t: string) => void; say: (problem: string) => void; disabled?: boolean }) {
  const can = useSyncExternalStore(() => () => {}, () => !!ear(), () => false), [on, setOn] = useState(false), live = useRef<Ear | null>(null);
  if (!can) return null;
  const start = () => {
    if (on) return live.current?.stop();
    const r = new (ear()!)(), heard = { text: "" };
    r.lang = "en-IN"; r.interimResults = true;
    r.onresult = (e) => { heard.text = Array.from(e.results, (x) => x[0].transcript).join(" ").trim(); words(heard.text); };
    r.onerror = (e) => { if (e.error !== "aborted") say(e.error === "not-allowed" || e.error === "service-not-allowed" ? "The microphone is blocked for this page. Allow it in your browser, or type instead." : e.error === "no-speech" ? "I didn't hear anything. Try again, or type instead." : "Listening didn't work this time. Type your question instead."); };
    r.onend = () => { setOn(false); live.current = null; if (heard.text) done(heard.text); };
    live.current = r; say(""); setOn(true);
    try { r.start(); } catch { setOn(false); }
  };
  return <button type="button" onClick={start} disabled={disabled} aria-pressed={on} aria-label={on ? "Stop listening" : "Ask with your voice"} title="Your browser's speech service turns what you say into text" className={cx("grid h-11 w-11 shrink-0 place-items-center rounded-full transition-colors", on ? "bg-go text-white motion-safe:animate-pulse" : "hover:bg-wash-2")}><Icon name="mic" size={20} /></button>;
}
/** Answers a spoken question out loud. */
export function speak(text: string) {
  if (!("speechSynthesis" in window)) return;
  speechSynthesis.cancel();
  speechSynthesis.speak(Object.assign(new SpeechSynthesisUtterance(text.replace(/Rs\.\s/g, "rupees ")), { lang: "en-IN" }));
}
