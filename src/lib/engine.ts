/** Every number on screen comes from decide(). Money is whole rupees, days are ISO dates. No I/O, no clock. */

export type Status = "kept" | "cancelled" | "returned" | "open";
export type OrderLine = { orderId: string; lineId: string; date: string; sku: string; channel: string; units: number; status: Status };
/** null means the shop has not told us. It is never treated as zero. */
export type Product = { sku: string; name: string; supplier: string; cost: number | null; contribution: number | null; stock: number | null; pack: number };
export type Payout = { id: string; courier: string; due: string; orders: { orderId: string; net: number }[]; received: number };
export type Bill = { name: string; amount: number; due: string };
export type Store = {
  shop: string; today: string; cash: number; reserve: number; bill: Bill;
  payouts: Payout[]; products: Product[]; orders: OrderLine[];
  /** Units already ordered from the supplier today. */
  committed: Record<string, number>;
};
export type Scenario = {
  /** The next payout, counted on this day. null: do not count it. */
  payoutOn: string | null;
  /** Projected cancelled units by SKU. Replaces the observed count without touching the records. */
  cancelled: Record<string, number>;
  /** The day the supplier is paid. Defaults to today. */
  payOn?: string;
};

export type Demand = { ordered: number; cancelled: number; observedCancelled: number; returned: number; open: number; kept: number; gap: number | null };
export type Line = { product: Product; demand: Demand; committed: number; add: number; total: number; missing: string[]; held: Held | null };
/** What it would take to buy one more pack of something the list holds back. */
export type Held = { units: number; loses: number; swaps: { name: string; units: number }[] } | null;
export type Day = { date: string; before: number; after: number; events: string[] };
export type Basket = { units: Record<string, number>; spend: number; gain: number };
export type Decision = {
  days: Day[];
  /** Most that can be spent in total today, ignoring what is already ordered. Negative means a shortfall. */
  room: number;
  /** The same, without the payout being counted. If room is higher, the plan leans on money that has not arrived. */
  firm: number;
  left: number; tightest: string; committedSpend: number;
  lines: Line[]; basket: Basket; add: { spend: number; gain: number };
  baseline: Basket;
};

export const addDays = (iso: string, n: number) => new Date(Date.parse(iso) + n * 864e5).toISOString().slice(0, 10);
export const daysBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
export const owed = (p: Payout) => p.orders.reduce((s, o) => s + o.net, 0) - p.received;
/** The payout the "what if" control moves: the next one still to come. Overdue ones are never assumed. */
export const nextPayout = (s: Store) => s.payouts.filter((p) => owed(p) > 0 && p.due >= s.today).sort((a, b) => a.due.localeCompare(b.due))[0];

export function demandFor(store: Store, p: Product, projected?: number): Demand {
  const n = { kept: 0, cancelled: 0, returned: 0, open: 0 };
  for (const o of store.orders) if (o.sku === p.sku) n[o.status] += o.units;
  // Orders whose return window is still open say nothing yet, so they stay out of the rates.
  const ordered = n.kept + n.cancelled + n.returned;
  const delivered = n.kept + n.returned;
  const cancelled = Math.min(ordered, Math.max(0, projected ?? n.cancelled));
  const kept = delivered ? Math.floor(((ordered - cancelled) * n.kept) / delivered) : 0;
  return { ordered, cancelled, observedCancelled: n.cancelled, returned: ordered - cancelled - kept, open: n.open, kept, gap: p.stock === null ? null : Math.max(0, kept - p.stock) };
}

type Item = { sku: string; cost: number; contribution: number; pack: number; min: number; max: number };
/** Exact: keeps every spend that is not beaten by a cheaper or better one. */
export function optimise(items: Item[], budget: number): Basket {
  let states: Basket[] = [{ units: {}, spend: 0, gain: 0 }];
  for (const it of items) {
    const next: Basket[] = [];
    for (const s of states) for (let n = it.min; n <= Math.max(it.min, it.max); n += it.pack) {
      const spend = s.spend + n * it.cost;
      if (spend > budget && n > it.min) break;
      next.push({ units: { ...s.units, [it.sku]: n }, spend, gain: s.gain + n * it.contribution });
    }
    next.sort((a, b) => a.spend - b.spend || b.gain - a.gain);
    states = [];
    for (const s of next) if (!states.length || s.gain > states[states.length - 1].gain) states.push(s);
  }
  // What is already ordered stands even if the money for it has gone; then nothing is added.
  return states.filter((s) => s.spend <= budget).pop() ?? states[0];
}

const HORIZON = 8;

export function decide(store: Store, sc: Scenario): Decision {
  const payout = nextPayout(store);
  const payOn = sc.payOn ?? store.today;
  const cost = new Map(store.products.map((p) => [p.sku, p.cost ?? 0]));
  const committedSpend = Object.entries(store.committed).reduce((s, [sku, n]) => s + n * (cost.get(sku) ?? 0), 0);

  // On a shared day money goes out before it comes in: a payout due the same day as a bill does not pay that bill.
  let balance = store.cash, hoped = 0, room = Infinity, firm = Infinity, tightest = store.today;
  const flow = Array.from({ length: Math.max(HORIZON, daysBetween(store.today, store.bill.due) + 1) }, (_, i) => {
    const date = addDays(store.today, i);
    const events: string[] = [];
    if (date === store.bill.due || (i === 0 && store.bill.due < date)) { balance -= store.bill.amount; events.push("bill"); }
    if (date >= payOn && balance - store.reserve < room) { room = balance - store.reserve; tightest = date; }
    if (date >= payOn) firm = Math.min(firm, balance - hoped - store.reserve);
    if (payout && sc.payoutOn === date) { hoped = owed(payout); balance += hoped; events.push("payout"); }
    return { date, before: balance, events };
  });
  const budget = Math.max(0, room);

  const base = store.products.map((product) => {
    const demand = demandFor(store, product, sc.cancelled[product.sku]);
    const missing = [product.cost === null && "cost", product.contribution === null && "contribution", product.stock === null && "stock count"].filter(Boolean) as string[];
    return { product, demand, missing, committed: store.committed[product.sku] ?? 0 };
  });
  const known = base.filter((b) => !b.missing.length);
  const items: Item[] = known.map(({ product: p, demand, committed }) => ({ sku: p.sku, cost: p.cost!, contribution: p.contribution!, pack: p.pack, min: committed, max: demand.gap! }));
  const basket = optimise(items, budget);

  const lines: Line[] = base.map((b) => {
    const { product: p } = b;
    const total = b.missing.length ? b.committed : basket.units[p.sku];
    let held: Held = null;
    if (!b.missing.length && total + p.pack <= b.demand.gap! && p.cost! * p.pack <= budget - committedSpend) {
      const forced = optimise(items.map((i) => (i.sku === p.sku ? { ...i, min: total + p.pack } : i)), budget);
      if (forced.spend <= budget) held = {
        units: p.pack, loses: basket.gain - forced.gain,
        swaps: known.map((k) => ({ name: k.product.name, units: forced.units[k.product.sku] - basket.units[k.product.sku] })).filter((s) => s.units < 0).map((s) => ({ ...s, units: -s.units })),
      };
    }
    return { ...b, total, add: total - b.committed, held };
  });

  // The rule to beat: buy whatever was ordered most, up to the same estimated need, with the same money.
  const baseline: Basket = { units: {}, spend: 0, gain: 0 };
  for (const { product: p, demand } of [...known].sort((a, b) => b.demand.ordered - a.demand.ordered)) {
    const fits = p.cost! > 0 ? Math.floor((budget - baseline.spend) / p.cost!) : demand.gap!;
    const n = Math.floor(Math.min(demand.gap!, fits) / p.pack) * p.pack;
    baseline.units[p.sku] = n;
    baseline.spend += n * p.cost!;
    baseline.gain += n * p.contribution!;
  }

  const spend = lines.reduce((s, l) => s + l.add * (l.product.cost ?? 0), 0);
  const out = committedSpend + spend;
  return {
    days: flow.map((d) => ({ ...d, after: d.before - (d.date >= payOn ? out : 0) })),
    room, firm, left: Math.max(0, room - committedSpend), tightest, committedSpend, lines, basket, baseline,
    add: { spend, gain: lines.reduce((s, l) => s + l.add * (l.product.contribution ?? 0), 0) },
  };
}
