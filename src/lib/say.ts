import { nextPayout, owed, type Decision, type Line, type Payout, type Scenario, type Store } from "./engine.ts";
import { date, rs, weekday } from "./format.ts";

export const lower = (s: string) => (/^[A-Z][a-z]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s);

/** One plain sentence about the number on screen. */
export function sentence(store: Store, scenario: Scenario, now: Decision) {
  const tight = weekday(now.tightest), payout = nextPayout(store);
  if (now.room < 0) return `Hold every order. ${tight} ends ${rs(-now.room)} short, even if you buy nothing.`;
  if (now.committedSpend > now.room) return `You ordered ${rs(now.committedSpend)}. That is ${rs(now.committedSpend - now.room)} more than is safe.`;
  if (payout && now.room > now.firm) return `Only if ${payout.courier} pays by ${weekday(scenario.payoutOn!)}. If it is late, you would be ${rs(now.room - Math.max(0, now.firm))} short.`;
  if (now.left === 0) return now.committedSpend ? `You ordered ${rs(now.committedSpend)} of stock. The rest is for your bill and what you keep aside.` : "Everything you have is needed for your bill and what you keep aside.";
  const keep = store.reserve ? `you still keep ${rs(store.reserve)} aside` : "";
  if (!store.bill.amount) return keep ? `No bill is due, and ${keep}.` : "No bill is due, and nothing is kept aside.";
  return `${weekday(store.bill.due)}'s bill is covered${keep && `, and ${keep}`}.`;
}

/** A polite message about money that is owed. A draft: nothing is sent. */
export const reminder = (p: Payout, s: Pick<Store, "shop" | "today">) => `Hello ${p.courier}, this is ${s.shop}. ${rs(owed(p))} ${p.received ? "is still left to pay. It " : ""}${p.due < s.today ? "was" : "is"} due on ${date(p.due)}. ${p.due < s.today ? "Could you tell me when you can pay it?" : "This is just a reminder."} Thank you.`;

export function reason({ product: p, demand: d, missing, committed, add, total }: Line) {
  if (missing.length) return `Needs ${missing.join(", ").replace(/, ([^,]*)$/, " and $1")}`;
  if (!d.ordered) return "No finished orders to go on yet";
  if (d.gap === 0) return "You have enough";
  if (add) return committed ? `${committed} already ordered` : `You need ${d.gap} more`;
  if (total) return "Already ordered";
  return d.gap! < p.pack ? `You need ${d.gap}, less than one pack` : `You need ${d.gap}, but other items earn more`;
}
