import { forecast, type Ahead, type Day } from "./board.ts";
import { BACKEND } from "./edition.ts";
import { addDays } from "./engine.ts";

/** From ten weeks on, trained models get to compete with the pattern of the week. Which one wins is worked out in forecast/models.py. */
export const ENOUGH = 70, MOST = 730;
export type Found = { way: "simple" } | { way: "trained"; miss: number; simple: number; repeat: number; days: { value: number; low: number; high: number }[] };

const known = new Map<string, Found>(), wanted = new Map<string, number[]>(), tell = new Set<() => void>();
let version = 0;
const totals = (days: Day[]) => days.slice(-MOST).map((d) => d.value);

/** The best forecast known right now. If the forecaster has not been asked about these days yet, `learn` will ask it. */
// eslint-disable-next-line @typescript-eslint/no-unused-vars -- `seen` tells React when to look again.
export function ahead(days: Day[], seen?: number): Ahead | null {
  if (days.length < ENOUGH) return forecast(days);
  const v = totals(days), key = v.join(), f = known.get(key);
  if (!f && v.every((x) => x >= 0) && v.some((x) => x > 0)) wanted.set(key, v);
  if (f?.way !== "trained") return forecast(days);
  // The same limit as for the simple one: too far off is no forecast.
  return f.miss > 0.5 ? null : { miss: f.miss, repeat: f.repeat, simple: f.simple, days: f.days.map((d, i) => ({ ...d, day: addDays(days.at(-1)!.day, i + 1) })) };
}

let busy: Promise<boolean> | null = null;
/** Asks about whatever `ahead` could not answer. True when something new was learned. Without the forecaster, nothing changes. */
export function learn(ask: (values: number[]) => Promise<Found | null> = service): Promise<boolean> {
  if (busy) return busy.then(() => learn(ask));
  const now = [...wanted];
  wanted.clear();
  if (!now.length) return Promise.resolve(false);
  busy = Promise.all(now.map(async ([key, v]) => { const f = await ask(v).catch(() => null); if (f) known.set(key, f); return f?.way === "trained"; })).then((all) => { const any = all.some(Boolean); busy = null; if (known.size > 200) known.clear(); if (any) { version++; for (const t of tell) t(); } return any; });
  return busy;
}
async function service(values: number[]) {
  if (!BACKEND) return null;
  const r = await fetch("/api/forecast", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ values }) });
  const f = r.ok ? ((await r.json()) as Partial<Found>) : null;
  return f?.way ? (f as Found) : null;
}
export const watch = (f: () => void) => { tell.add(f); return () => { tell.delete(f); }; };
export const learned = () => version;
