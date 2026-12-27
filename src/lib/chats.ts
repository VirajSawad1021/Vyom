import type { Answer } from "./agent.ts";
import type { View } from "./data.ts";
import type { ShopId } from "./shops.ts";

/** A conversation, as it is kept in the browser. The answers are kept as they were given; what they changed is not done again. */
export type Pinned = { id: number; q: string; view: View };
export type Talk = { id: string; at: number; /** Whose conversation it is: a sample, or one saved file. */ sample?: ShopId; file?: string; name: string; /** A name the owner gave it. */ title?: string; turns: { id: number; q: string; got: Answer }[]; pins: Pinned[] };
const MOST = 60, LONG = 40;

export const parse = (text: string | null): Talk[] => {
  try { const l = JSON.parse(text ?? "[]"); return Array.isArray(l) ? l.filter((c) => c && typeof c.id === "string" && typeof c.at === "number" && (c.sample || c.file) && Array.isArray(c.pins) && Array.isArray(c.turns) && c.turns.length && c.turns.every((t: Talk["turns"][number]) => typeof t?.id === "number" && typeof t.q === "string" && typeof t.got?.say === "string" && Array.isArray(t.got.steps) && Array.isArray(t.got.next))) : []; } catch { return []; }
};
const plain = ({ steps, say, view, next, nepali }: Answer): Answer => ({ steps, say, ...(nepali ? { nepali } : {}), ...(view ? { view } : {}), next });
/** Puts a conversation at the top of the list. One that has not changed stays where it is. */
export function put(list: Talk[], c: Talk): Talk[] {
  const next: Talk = { ...c, turns: c.turns.slice(-LONG).map((t) => ({ id: t.id, q: t.q, got: plain(t.got) })) }, was = list.find((x) => x.id === c.id);
  if (was?.title) next.title = was.title;
  if (was && JSON.stringify([was.turns, was.pins]) === JSON.stringify([next.turns, next.pins])) return list;
  return [next, ...list.filter((x) => x.id !== c.id)].slice(0, MOST);
}
/** The list by day, newest first. */
export function byDay(list: Talk[], now: number): { when: string; talks: Talk[] }[] {
  const start = (t: number) => new Date(t).setHours(0, 0, 0, 0), out: { when: string; talks: Talk[] }[] = [];
  for (const c of [...list].sort((a, b) => b.at - a.at)) {
    const days = Math.round((start(now) - start(c.at)) / 864e5), when = days <= 0 ? "Today" : days === 1 ? "Yesterday" : days < 7 ? "This week" : "Earlier";
    if (out.at(-1)?.when !== when) out.push({ when, talks: [] });
    out.at(-1)!.talks.push(c);
  }
  return out;
}
