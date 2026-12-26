import { importOrders } from "./csv.ts";
import { addDays, daysBetween, decide, nextPayout, owed, type Decision, type OrderLine, type Scenario, type Store } from "./engine.ts";
import { count, date, rs, weekday } from "./format.ts";
import { lower, sentence } from "./say.ts";

/** The questions Vyom can answer. The agent in the app and any AI connected over MCP use these same functions. None of them changes the shop. */

export type Changes = { payout_arrives_on?: string; cash?: number; bill?: number; keep_aside?: number; cancelled?: Record<string, number> };
export const CUTS = ["product", "channel", "outcome", "day"] as const;
export type Cut = (typeof CUTS)[number];
export type Group = { name: string; ordered: number; stayed_sold: number; sent_back: number; cancelled: number; stays_sold_percent: number };
/** What a tool found: `said` is one plain line, `data` holds the figures behind it. */
export type Found<T = unknown> = { said: string; data: T };

const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);
const names = (s: Store) => new Map(s.products.map((p) => [p.sku, p.name]));
export const listed = (l: string[]) => (l.length < 2 ? l.join("") : `${l.slice(0, -1).join(", ")} and ${l.at(-1)}`);

export function changed(store: Store, scenario: Scenario, c: Changes = {}): [Store, Scenario] {
  const bad = Object.keys(c.cancelled ?? {}).find((sku) => !store.products.some((p) => p.sku === sku));
  if (bad) throw new Error(`There is no product with the code ${bad}. The codes are ${listed(store.products.map((p) => p.sku))}.`);
  if (c.payout_arrives_on && (c.payout_arrives_on < store.today || c.payout_arrives_on > addDays(store.today, 7))) throw new Error(`Pick a day from ${store.today} to ${addDays(store.today, 7)}.`);
  return [
    { ...store, cash: c.cash ?? store.cash, reserve: c.keep_aside ?? store.reserve, bill: { ...store.bill, amount: c.bill ?? store.bill.amount } },
    { ...scenario, payoutOn: c.payout_arrives_on ?? scenario.payoutOn, cancelled: { ...scenario.cancelled, ...c.cancelled } },
  ];
}

const tally = (name: string, rows: OrderLine[]): Group => {
  const n = { kept: 0, returned: 0, cancelled: 0, open: 0 };
  for (const o of rows) n[o.status] += o.units;
  const ordered = n.kept + n.returned + n.cancelled;
  return { name, ordered, stayed_sold: n.kept, sent_back: n.returned, cancelled: n.cancelled, stays_sold_percent: pct(n.kept, ordered) };
};
const OUTCOME = { kept: "Stayed sold", returned: "Sent back", cancelled: "Cancelled", open: "Too early to say" };

export function breakDown(store: Store, by: Cut): Found<Group[]> {
  const name = names(store), key = { product: (o: OrderLine) => name.get(o.sku) ?? o.sku, channel: (o: OrderLine) => o.channel, outcome: (o: OrderLine) => OUTCOME[o.status], day: (o: OrderLine) => o.date }[by];
  const groups = new Map<string, OrderLine[]>();
  for (const o of store.orders) groups.set(key(o), [...(groups.get(key(o)) ?? []), o]);
  const data = [...groups].map(([k, l]) => tally(k, l)).sort((a, b) => (by === "day" ? a.name.localeCompare(b.name) : b.ordered - a.ordered));
  const worst = [...data].filter((g) => g.ordered).sort((a, b) => a.stays_sold_percent - b.stays_sold_percent)[0];
  const said = !worst ? "There are no finished orders yet." : by === "outcome" ? listed(data.map((g) => `${g.ordered} ${g.name.toLowerCase()}`)) + "." : by === "day" ? `${count(store.orders.length, "order")} over ${count(data.length, "day")}.` : `${worst.name} ${by === "product" ? "stay" : "orders stay"} sold least often: ${worst.stayed_sold} of ${worst.ordered}.`;
  return { said, data };
}

export type Clue = { where: string; stays_sold_percent: number; everything_else_percent: number; ordered: number; lost: number; money_missed: number };
/** Splits the orders by product, by channel and by both, and ranks the places where sales fall through most. Small groups are left out. */
export function clues(store: Store): Found<Clue[]> {
  const name = names(store), earns = new Map(store.products.map((p) => [p.sku, p.contribution ?? 0])), done = store.orders.filter((o) => o.status !== "open");
  const cells = new Map<string, OrderLine[]>();
  for (const o of done) {
    const p = name.get(o.sku) ?? o.sku;
    for (const k of [p, `${o.channel} orders`, `${p}, ${o.channel.toLowerCase()}`]) cells.set(k, [...(cells.get(k) ?? []), o]);
  }
  const data = [...cells].flatMap(([where, l]) => {
    const own = new Set(l), rest = tally("", done.filter((o) => !own.has(o))), t = tally(where, l), gap = rest.stays_sold_percent - t.stays_sold_percent;
    if (t.ordered < 12 || rest.ordered < 12 || gap < 5) return [];
    return [{ where, stays_sold_percent: t.stays_sold_percent, everything_else_percent: rest.stays_sold_percent, ordered: t.ordered, lost: t.ordered - t.stayed_sold, money_missed: l.reduce((s, o) => s + (o.status === "kept" ? 0 : o.units * (earns.get(o.sku) ?? 0)), 0) }];
  }).sort((a, b) => (b.everything_else_percent - b.stays_sold_percent) - (a.everything_else_percent - a.stays_sold_percent));
  const top = data[0];
  return { data, said: top ? `${top.where}: only ${top.stays_sold_percent}% stay sold. For everything else it is ${top.everything_else_percent}%.` : "Nothing stands out. No part of the business loses clearly more sales than the rest." };
}

export function cash(store: Store, scenario: Scenario, now: Decision): Found {
  return { said: now.room < 0 ? sentence(store, scenario, now) : `${rs(now.left)} is safe to spend. ${sentence(store, scenario, now)}`, data: { today: store.today, cash: store.cash, next_bill: { ...store.bill }, keep_aside: store.reserve, already_ordered: now.committedSpend, safe_to_spend: now.left, leans_on_unpaid_payout: now.room > now.firm, lowest_day: now.tightest, days: now.days.map((d) => ({ date: d.date, cash_after_buying_the_list: d.after, events: d.events })) } };
}

export function buying(now: Decision): Found {
  const add = now.lines.filter((l) => l.add);
  return {
    said: add.length ? `Buy ${listed(add.map((l) => `${l.add} ${lower(l.product.name)}`))} for ${rs(now.add.spend)}.` : now.lines.length ? "Buy nothing more today." : "There are no products to plan for yet. Add what you sell, with its cost and stock.",
    data: {
      items: now.lines.map((l) => ({ code: l.product.sku, name: l.product.name, supplier: l.product.supplier, buy: l.add, pack: l.product.pack, cost: l.product.cost === null ? null : l.add * l.product.cost, needed: l.demand.gap, on_shelf: l.product.stock, likely_to_stay_sold: l.demand.kept, missing_details: l.missing })),
      spend: now.add.spend, should_earn: now.add.gain, buying_most_ordered_first_would_earn: now.baseline.gain,
    },
  };
}

export function payouts(store: Store): Found<{ id: string; courier: string; owed: number; due: string; days_late: number }[]> {
  const data = store.payouts.filter((p) => owed(p) > 0).map((p) => ({ id: p.id, courier: p.courier, owed: owed(p), due: p.due, days_late: Math.max(0, daysBetween(p.due, store.today)) })).sort((a, b) => b.days_late - a.days_late);
  const late = data.filter((p) => p.days_late), sum = (l: typeof data) => rs(l.reduce((s, p) => s + p.owed, 0));
  return { data, said: !data.length ? "Nobody owes you anything." : `You are owed ${sum(data)}. ${late.length ? `${sum(late)} of it is late.` : "None of it is late."}` };
}

export function compare(store: Store, scenario: Scenario, c: Changes): Found {
  const before = decide(store, scenario), [s, sc] = changed(store, scenario, c), after = decide(s, sc), list = (d: Decision) => Object.fromEntries(d.lines.map((l) => [l.product.sku, l.add]));
  return { said: `Safe to spend goes from ${rs(before.left)} to ${rs(after.left)}. ${buying(after).said}`, data: { before: { safe_to_spend: before.left, buy: list(before), should_earn: before.add.gain }, after: { safe_to_spend: after.left, buy: list(after), should_earn: after.add.gain, leans_on_unpaid_payout: after.room > after.firm, note: sentence(s, sc, after) } } };
}

const CHANGES = { payout_arrives_on: "Count the next courier payout as arriving on this day, YYYY-MM-DD", cash: "Cash in the till and bank, in rupees", bill: "Amount of the next bill, in rupees", keep_aside: "Cash that must never be spent, in rupees", cancelled: "Cancelled pieces for each product code, for example {\"JKT\": 13}" };
export type ToolName = "safe_to_spend" | "buying_list" | "break_down_orders" | "find_problems" | "courier_payouts" | "test_change";
export const TOOLS: { name: ToolName; title: string; about: string; args: Partial<Record<keyof Changes | "by", string>>; example: Record<string, unknown> }[] = [
  { name: "safe_to_spend", title: "Safe to spend", about: "How much cash can go on stock today after the next bill and the money kept aside, with the cash left on each day.", args: {}, example: {} },
  { name: "buying_list", title: "Buying list", about: "What to restock with the safe money, in whole packs, and how it compares with buying whatever was ordered most.", args: {}, example: {} },
  { name: "courier_payouts", title: "Courier payouts", about: "Money couriers, customers or card companies still owe the business, and how late each payment is.", args: {}, example: {} },
  { name: "test_change", title: "Test a change", about: "Compares today's plan with a what-if: a payout date, a different bill, more cancellations. Nothing is saved.", args: CHANGES, example: { payout_arrives_on: "2027-01-07" } },
];

export function runTool(store: Store, scenario: Scenario, name: ToolName, args: Changes & { by?: Cut; orders_csv?: string } = {}): Found {
  const s = args.orders_csv ? importOrders({ ...store, orders: [] }, args.orders_csv).store : store;
  switch (name) {
    case "safe_to_spend": return cash(s, scenario, decide(s, scenario));
    case "buying_list": return buying(decide(s, scenario));
    case "break_down_orders": return breakDown(s, args.by ?? "product");
    case "find_problems": return clues(s);
    case "courier_payouts": return payouts(s);
    case "test_change": return compare(s, scenario, args);
  }
}

/** A saved plan, opened on a later day. */
export const onDay = (s: Store, today: string): Store => ({ ...s, today });
/** An owner's own plan before anything is filled in. */
export const blankStore = (shop: string, today: string): Store => ({ shop, today, cash: 0, reserve: 0, bill: { name: "Next bill", amount: 0, due: addDays(today, 7) }, products: [], orders: [], payouts: [], committed: {} });
export const dueSoon = (s: Store) => { const p = nextPayout(s); return p ? `${p.courier} pays ${rs(owed(p))} on ${weekday(p.due)} ${date(p.due)}` : ""; };
