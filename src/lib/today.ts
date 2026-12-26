import { change, dayOf, length, range, slice, type Span } from "./board.ts";
import { stretch } from "./charts.ts";
import { measures, show, split, worth, type Finding, type Measure, type Table, type View } from "./data.ts";
import { addDays, daysBetween, owed, type Decision, type Store } from "./engine.ts";
import { count, date, rs, weekday } from "./format.ts";
import { lower } from "./say.ts";

/** What the owner sees first: the last day's sales, and the few things that are waiting for them. No I/O, no clock. */

/** The number the business is run by: money if the file has it, or how many rows there are. */
export const main = (t: Table): Measure => measures(t).find((m) => m.how === "sum") ?? measures(t).find((m) => m.how === "count")!;
/** The side an owner thinks in: what was sold, if there is such a column. */
export function lead(t: Table): string | undefined {
  const own = t.columns.filter((c) => c.kind === "group" && !c.made && !measures(t).some((m) => m.how === "share" && m.column === c.name));
  return (own.find((c) => /item|product|dish|service|menu/i.test(c.name)) ?? own[0] ?? t.columns.find((c) => c.kind === "group"))?.name;
}

export type Latest = { day: string; /** Set when the day is yesterday or today, seen from `today`. */ near: "yesterday" | "today" | null; value: number; /** What the same weekday brought in the weeks before, if there are at least two of them. */ usual: number | null; week: { now: number; before: number } | null; span: Span };
/** The last whole day of sales. A day that is still going on is left out, because it always looks bad. */
export function latest(t: Table, today: string): Latest | null {
  const whole = range(t), c = dayOf(t), m = main(t), before = addDays(today, -1);
  if (!whole || !c) return null;
  const day = !t.sample && whole.to >= today ? (whole.from <= before ? before : today) : whole.to, on = (d: string) => worth(t.rows.filter((r) => r[c] === d), m);
  const past = [7, 14, 21, 28].map((n) => addDays(day, -n)).filter((d) => d >= whole.from).map(on), span = { from: addDays(day, -6), to: day }, week = change(t, m, whole, span);
  return { day, near: t.sample ? null : day === before ? "yesterday" : day === today ? "today" : null, value: on(day), usual: past.length > 1 && day !== today ? past.reduce((s, n) => s + n, 0) / past.length : null, week: week && { now: week.now, before: week.before }, span };
}

export type Rank = { name: string; value: number; /** Its part of everything, where parts add up. */ share: number | null; /** The change since the stretch before, if the file goes back that far. */ moved: number | null };
/** One side of the sales as a table: how much each brings, and which way it is going. */
export function ranks(t: Table, v: View, span: Span | null = null): { rows: Rank[]; /** How many days the change looks at. */ days: number } {
  const m = measures(t).find((x) => x.key === v.measure)!, whole = range(t), here = slice(t, span), adds = m.how === "sum" || m.how === "count", parts = split(here, { measure: v.measure, by: v.by }), all = worth(here.rows, m);
  const n = span ? length(span) : stretch(t), now = span ?? (whole && { from: addDays(whole.to, 1 - n), to: whole.to }), prior = now && { from: addDays(now.from, -n), to: addDays(now.from, -1) }, can = n > 0 && whole && prior && prior.from >= whole.from;
  const at = (s: Span) => new Map(split(slice(t, s), { measure: v.measure, by: v.by }).map((p) => [p.name, p.value])), a = can ? at(now!) : null, b = can ? at(prior) : null;
  return { days: can ? n : 0, rows: parts.map((p) => ({ name: p.name, value: p.value, share: adds && all > 0 ? p.value / all : null, moved: a && b && (adds || (a.has(p.name) && b.has(p.name))) ? (a.get(p.name) ?? 0) - (b.get(p.name) ?? 0) : null })) };
}

export type Todo = { id: "short" | "late" | "due" | "bill" | "approve" | "order" | "arrive" | "missing" | "stale" | "start" | "look"; title: string; note: string; go: string; /** A page, or a view to open on the dashboard. Without either, it asks for a sales file. */ to?: string; view?: View; tone: "bad" | "warn" | "go" };
/** A day close to today by its name, and any other by its date. */
export const nameDay = (d: string, today: string) => { const n = daysBetween(today, d); return n === 0 ? "today" : n === 1 ? "tomorrow" : n > 1 && n < 7 ? `on ${weekday(d)}` : `on ${date(d)}`; };
const pct = (n: number) => `${Math.round(n * 100)}%`;
const goods = (l: [string, number][]) => { const all = l.map(([name, n]) => `${n} ${lower(name)}`), few = all.length > 3 ? [...all.slice(0, 2), `${all.length - 2} more`] : all; return few.length < 2 ? few.join("") : `${few.slice(0, -1).join(", ")} and ${few.at(-1)}`; };
export const filled = (s: Store) => s.cash > 0 || s.bill.amount > 0 || s.products.length > 0;

/** Everything that needs the owner, the most pressing first. `cash` is null where there is no cash plan to look at. */
export function agenda({ cash, waiting, last, found, table }: { cash: { store: Store; now: Decision } | null; /** Sales someone added that need a yes. */ waiting: number; /** The last day with sales, if it matters that they are recent. */ last: { day: string; today: string; records: boolean } | null; found: Finding[]; table: Table | null }): Todo[] {
  const out: Todo[] = [];
  if (cash && filled(cash.store)) {
    const { store, now } = cash, { today, bill } = store, short = now.room - now.committedSpend;
    if (now.room < 0) out.push({ id: "short", tone: "bad", title: `You will be ${rs(-now.room)} short ${nameDay(now.tightest, today)}`, note: "That is before buying anything, so hold every order.", go: "See why", to: "/shop/cash" });
    else if (short < 0) out.push({ id: "short", tone: "bad", title: `You ordered ${rs(-short)} more than is safe`, note: `Your order comes to ${rs(now.committedSpend)}, and ${rs(now.room)} was safe.`, go: "See why", to: "/shop/cash" });
    const open = store.payouts.filter((p) => owed(p) > 0).sort((a, b) => a.due.localeCompare(b.due)), late = open.filter((p) => p.due < today), due = open.filter((p) => p.due === today), days = late[0] && count(daysBetween(late[0].due, today), "day");
    if (late.length) out.push({ id: "late", tone: "warn", title: late.length === 1 ? `${late[0].courier} is ${days} late with ${rs(owed(late[0]))}` : `${late.length} payments are late, ${rs(late.reduce((s, p) => s + owed(p), 0))} in all`, note: late.length === 1 ? "A short message often helps. Vyom can write it." : `${late[0].courier} is the latest, by ${days}. Vyom can write a reminder.`, go: "Remind them", to: "/shop/cash#owed" });
    if (due.length) out.push({ id: "due", tone: "go", title: due.length === 1 ? `${due[0].courier} should pay ${rs(owed(due[0]))} today` : `${due.length} payments should come today, ${rs(due.reduce((s, p) => s + owed(p), 0))} in all`, note: "It counts as cash once you say it arrived.", go: "It arrived", to: "/shop/cash#owed" });
    if (bill.amount > 0 && daysBetween(today, bill.due) <= 7) out.push({ id: "bill", tone: now.room < 0 ? "warn" : "go", title: `A bill of ${rs(bill.amount)} ${bill.due < today ? "was" : "is"} due ${nameDay(bill.due, today)}`, note: now.room < 0 ? "There isn’t enough for it yet." : `It is covered${store.reserve ? `, and you still keep ${rs(store.reserve)} aside` : ""}.`, go: "See the days", to: "/shop/cash" });
    const add = now.lines.filter((l) => l.add), sent = now.lines.filter((l) => l.committed), missing = now.lines.filter((l) => l.missing.length);
    if (add.length) out.push({ id: "order", tone: "go", title: `Order ${goods(add.map((l) => [l.product.name, l.add]))}`, note: `${rs(now.add.spend)}, all of it safe to spend. It should earn ${rs(now.add.gain)}.`, go: "See the list", to: "/shop/cash#buy" });
    if (sent.length) out.push({ id: "arrive", tone: "go", title: "Is your order here?", note: `${goods(sent.map((l) => [l.product.name, l.committed]))}. Mark it once it is here and paid for.`, go: "Mark it", to: "/shop/cash#buy" });
    if (missing.length) out.push({ id: "missing", tone: "warn", title: missing.length === 1 ? `${missing[0].product.name} needs a few details` : `${missing.length} products need a few details`, note: "Without the cost, earnings and stock, Vyom can’t say how many to buy.", go: "Fill them in", to: "/shop/cash#buy" });
  }
  if (waiting > 0) out.splice(out.findIndex((x) => x.id === "bill") + 1 || out.filter((x) => x.tone === "bad").length, 0, { id: "approve", tone: "warn", title: waiting === 1 ? "1 sale is waiting for your yes" : `${waiting} sales are waiting for your yes`, note: "They don’t count until they are approved.", go: "Look at them", to: "/shop/records" });
  if (last && daysBetween(last.day, last.today) > 3) out.push({ id: "stale", tone: "warn", title: `Your sales stop on ${date(last.day)}`, note: "Add the newer ones to keep these figures right.", go: "Add sales", ...(last.records ? { to: "/shop/records" } : {}) });
  if (cash && !filled(cash.store)) out.push({ id: "start", tone: "go", title: "Find out what is safe to spend", note: "It takes three numbers: your cash, your next bill, and what you never want to touch.", go: "Fill them in", to: "/shop/cash" });
  if (table) for (const f of found.filter((f) => f.kind === "lost" || f.kind === "thin" || (f.kind === "trend" && f.here.value < f.rest.value)).slice(0, 2)) {
    const name = lower(f.measure.name), who = Object.values(f.view.only ?? {})[0];
    out.push({ id: "look", tone: "warn", view: f.view, go: "Look into it", ...(f.kind === "lost" ? { title: `${f.here.name}: ${show(table, f.measure, f.here.value)} ${name}`, note: `Everything else is at ${show(table, f.measure, f.rest.value)}.` } : f.kind === "thin" ? { title: `${f.here.name} earns little for what it sells`, note: `${pct(f.rest.value)} of the ${lower(f.rest.name)}, but only ${pct(f.here.value)} of the ${name}.` } : { title: `${who} fell by ${pct(1 - f.here.value / f.rest.value)}`, note: `From ${f.rest.value} ${table.what} in the first half of the file to ${f.here.value} in the second.` }) });
  }
  return out;
}
