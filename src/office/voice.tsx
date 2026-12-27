"use client";

import { useRef, useState, useSyncExternalStore } from "react";
import { nepali } from "@/lib/nepali";
import { spoken } from "@/lib/spoken";
import { kept, useKept } from "./Grip";
import { Icon } from "./icons";
import { cx } from "./ui";

type Heard = { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> };
type Ear = { lang: string; interimResults: boolean; start: () => void; stop: () => void; onresult: (e: Heard) => void; onerror: (e: { error: string }) => void; onend: () => void };
const ear = () => { const w = window as unknown as Record<string, (new () => Ear) | undefined>; return w.SpeechRecognition ?? w.webkitSpeechRecognition; };

/** The language someone speaks to Vyom in, and is answered in. */
export type Tongue = "en" | "ne";
export const tongue = (): Tongue => (kept("vyom-language", "en") === "ne" ? "ne" : "en");
export const useTongue = () => useKept("vyom-language", "en") as [Tongue, (t: Tongue) => void];

// What the voice is doing, so the orb can show it.
type Voice = "" | "listening" | "talking";
let voice: Voice = "";
const hearing = new Set<() => void>(), now = (v: Voice) => { voice = v; hearing.forEach((f) => f()); };
export const useVoice = () => useSyncExternalStore((f) => { hearing.add(f); return () => { hearing.delete(f); }; }, () => voice, () => "" as Voice);

const BLOCKED = "The microphone is blocked for this page. Allow it in your browser, or type instead.", SILENT = "I didn't hear anything. Try again, or type instead.", FAILED = "Listening didn't work this time. Type it instead.";
const records = () => !!navigator.mediaDevices?.getUserMedia && "MediaRecorder" in window;
// Set once the server says it can't listen. The browser's own speech service takes over then, where there is one.
let off = false;
/** How loud the microphone is right now. */
let loud = 0;

/** Records until the person stops talking. Gives back nothing when they said nothing. */
async function record(stop: AbortSignal): Promise<Blob | null> {
  const mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }), sound = new AudioContext();
  try {
    const r = new MediaRecorder(mic, { audioBitsPerSecond: 32_000 }), parts: Blob[] = [], ear = sound.createAnalyser(), wave = new Float32Array(1024), began = performance.now();
    ear.fftSize = 1024; sound.createMediaStreamSource(mic).connect(ear);
    await sound.resume();
    const ended = new Promise<void>((ok) => { r.onstop = () => ok(); });
    r.ondataavailable = (e) => parts.push(e.data);
    r.start();
    let floor = 1, spoke = 0, last = began;
    await new Promise<void>((ok) => {
      const t = setInterval(() => {
        ear.getFloatTimeDomainData(wave);
        const at = performance.now(); loud = Math.sqrt(wave.reduce((a, x) => a + x * x, 0) / wave.length);
        // The quietest moment so far is the room itself. Speech stands clearly above it.
        floor = Math.min(floor * 1.002, Math.max(loud, 0.001));
        if (loud > Math.max(0.01, Math.min(0.05, floor * 3))) { spoke++; last = at; }
        if (stop.aborted || at - began > 20_000 || at - last > (spoke > 3 ? 1400 : 7000)) { clearInterval(t); ok(); }
      }, 60);
    });
    r.stop();
    await ended;
    // Someone who pressed stop meant to be heard, however quietly they spoke.
    return spoke > 3 || (stop.aborted && performance.now() - began > 700) ? new Blob(parts, { type: r.mimeType }) : null;
  } finally { mic.getTracks().forEach((t) => t.stop()); void sound.close(); }
}

const heardBy = (stop: AbortSignal, words?: (t: string) => void) => new Promise<string | null>((ok, no) => {
  const r = new (ear()!)(); let text = "";
  r.lang = tongue() === "ne" ? "ne-NP" : "en-IN"; r.interimResults = true;
  r.onresult = (e) => { text = Array.from(e.results, (x) => x[0].transcript).join(" ").trim(); words?.(text); };
  r.onerror = (e) => { if (e.error !== "aborted" && e.error !== "no-speech") no(new Error(e.error === "not-allowed" || e.error === "service-not-allowed" ? BLOCKED : FAILED)); };
  r.onend = () => ok(text || null);
  stop.addEventListener("abort", () => r.stop());
  r.start();
});
/** Listens to one thing someone says. Null when they said nothing. An error's message can be shown as it is. */
export async function listen({ stop, words, reading }: { stop: AbortSignal; words?: (t: string) => void; reading?: () => void }): Promise<string | null> {
  hush(); now("listening");
  try {
    if (off || !records()) { if (!ear()) throw new Error(FAILED); return await heardBy(stop, words); }
    const sound = await record(stop);
    if (!sound || stop.reason === "gone") return null;
    now(""); reading?.();
    const r = await fetch(`/api/hear?lang=${tongue()}`, { method: "POST", headers: { "content-type": sound.type }, body: sound });
    if (r.status === 503) off = true;
    if (!r.ok) throw new Error(off && ear() ? "Listening didn't work this time. Try once more, or type." : FAILED);
    return ((await r.json()) as { text: string }).text || null;
  } catch (e) { const x = e as Error; throw new Error(x.name === "NotAllowedError" ? BLOCKED : x.name === "NotFoundError" ? "No microphone was found. Type it instead." : x.name === "Error" ? x.message : FAILED); }
  finally { loud = 0; if (voice === "listening") now(""); }
}

/** Speak a question instead of typing it. ElevenLabs turns it into words, or the browser does when that is off. */
export function Mic({ words, done, say, disabled, label = "Ask with your voice" }: { label?: string; words: (t: string) => void; done: (t: string) => void; say: (problem: string) => void; disabled?: boolean }) {
  const can = useSyncExternalStore(() => () => {}, () => records() || !!ear(), () => false), [on, setOn] = useState<"" | "listening" | "reading">(""), stop = useRef<AbortController | null>(null);
  if (!can) return null;
  const start = async () => {
    if (on) return stop.current?.abort();
    say(""); setOn("listening"); stop.current = new AbortController();
    try { const text = await listen({ stop: stop.current.signal, words, reading: () => setOn("reading") }); if (text) { words(text); done(text); } else say(SILENT); } catch (e) { say((e as Error).message); }
    setOn("");
  };
  return <button type="button" onClick={() => void start()} disabled={disabled || on === "reading"} aria-pressed={!!on} aria-label={on === "reading" ? "Working out what you said" : on ? "Stop listening" : label} title="What you say is sent to ElevenLabs, which turns it into text" className={cx("grid h-11 w-11 shrink-0 place-items-center rounded-full transition-colors", on ? "bg-go text-white motion-safe:animate-pulse" : "hover:bg-wash-2")}><Icon name="mic" size={20} /></button>;
}
let playing: HTMLAudioElement | null = null, said = 0, finish = () => {}, meter: { box: AudioContext; ear: AnalyserNode; wave: Float32Array<ArrayBuffer> } | null = null;
/** How loud it is right now, from 0 to 1: the person's voice, or Vyom's. */
export function level(): number {
  if (!playing || !meter) return Math.min(1, loud * 9);
  meter.ear.getFloatTimeDomainData(meter.wave);
  return Math.min(1, Math.sqrt(meter.wave.reduce((a, x) => a + x * x, 0) / meter.wave.length) * 5);
}
/** Stops whatever is being read aloud. */
export function hush() {
  said++;
  playing?.pause(); playing = null;
  if ("speechSynthesis" in window) speechSynthesis.cancel();
  if (voice === "talking") now("");
  finish(); finish = () => {};
}
/** Reads an answer aloud with ElevenLabs, or with the browser's own voice when that is off. Done when it has been said, or stopped. */
export function speak(text: string): Promise<void> {
  hush();
  const mine = said, over = new Promise<void>((ok) => { finish = ok; }), quiet = () => { if (mine === said) hush(); };
  now("talking");
  void (async () => {
    try {
      const r = await fetch("/api/voice", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text }) });
      if (!r.ok) throw new Error();
      const at = URL.createObjectURL(await r.blob());
      if (mine !== said) return URL.revokeObjectURL(at);
      const a = (playing = new Audio(at));
      a.onended = a.onerror = () => { URL.revokeObjectURL(at); quiet(); };
      if (!meter) { const box = new AudioContext(), ear = box.createAnalyser(); ear.fftSize = 512; ear.connect(box.destination); meter = { box, ear, wave: new Float32Array(512) }; }
      await meter.box.resume();
      meter.box.createMediaElementSource(a).connect(meter.ear);
      await a.play();
    } catch {
      if (mine !== said) return;
      playing = null;
      if (!("speechSynthesis" in window)) return quiet();
      speechSynthesis.speak(Object.assign(new SpeechSynthesisUtterance(spoken(text)), { lang: nepali(text) ? "ne-NP" : "en-IN", onend: quiet, onerror: quiet }));
    }
  })();
  return over;
}
/** Reads one answer aloud, or stops. */
export function Aloud({ text }: { text: string }) {
  const [mine, setMine] = useState(0), v = useVoice(), on = v === "talking" && mine === said;
  return <button type="button" aria-pressed={on} onClick={() => { if (on) return hush(); void speak(text); setMine(said); }} title="The answer's words are sent to ElevenLabs, which reads them" className="inline-flex min-h-8 items-center gap-1.5 text-[14px] font-semibold text-dim hover:text-ink"><Icon name={on ? "x" : "sound"} size={16} />{on ? "Stop" : "Read aloud"}</button>;
}
/** English or Nepali. */
export function Languages({ dark, className }: { dark?: boolean; className?: string }) {
  const [now, set] = useTongue();
  return <div role="group" aria-label="Language to talk in" className={cx("flex w-fit rounded-full p-1", dark ? "bg-white/12" : "bg-ink/6", className)}>{([["en", "English"], ["ne", "नेपाली"]] as const).map(([k, name]) => <button key={k} type="button" lang={k} aria-pressed={now === k} onClick={() => set(k)} className={cx("h-9 rounded-full px-4 text-[14px] font-semibold transition-colors", now === k ? (dark ? "bg-white text-ink" : "bg-white text-ink shadow-[0_1px_3px_rgb(11_23_56/.16)]") : dark ? "text-white/80 hover:text-white" : "text-dim hover:text-ink")}>{name}</button>)}</div>;
}
