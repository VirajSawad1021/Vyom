import assert from "node:assert/strict";
import { test } from "node:test";
import { importOrders, ordersCsv, parseCsv, toCsv } from "./csv.ts";
import { decide, nextPayout, owed, type Scenario, type Store } from "./engine.ts";
import { sampleStore } from "./sample.ts";

const NONE: Scenario = { payoutOn: null, cancelled: {} };
const THU = "2027-01-07", FRI = "2027-01-08", MON = "2027-01-11";
const list = (s: Store, sc: Scenario) => { const d = decide(s, sc); return ["JKT", "JNS", "TEE"].map((k) => d.basket.units[k]); };
const edit = (f: (s: Store) => void) => { const s = sampleStore(); f(s); return s; };

test("orders become kept units, then a gap", () => {
  const [j, g, t] = decide(sampleStore(), NONE).lines.map((l) => l.demand);
  assert.deepEqual([j.ordered, j.cancelled, j.returned, j.kept, j.gap], [40, 10, 6, 24, 10]);
  assert.deepEqual([g.ordered, g.kept, g.gap], [30, 27, 10]);
  assert.deepEqual([t.ordered, t.kept, t.gap], [36, 30, 24]);
});

test("the guide's worked case", () => {
  const d = decide(sampleStore(), NONE);
  assert.equal(d.room, 18000);
  assert.equal(d.tightest, FRI);
  assert.deepEqual(list(sampleStore(), NONE), [8, 6, 0]);
  assert.deepEqual([d.basket.spend, d.basket.gain], [18000, 10600]);
  assert.deepEqual(d.baseline, { units: { JKT: 10, TEE: 6, JNS: 0 }, spend: 18000, gain: 9500 });
  assert.equal(d.days.find((x) => x.date === FRI)!.after, 10000);
});

test("a payout counts only if it lands before the bill", () => {
  const s = sampleStore();
  assert.equal(owed(nextPayout(s)), 6000);
  assert.equal(decide(s, { ...NONE, payoutOn: THU }).room, 24000);
  assert.equal(decide(s, { ...NONE, payoutOn: FRI }).room, 18000);
  assert.equal(decide(s, { ...NONE, payoutOn: MON }).room, 18000);
  assert.deepEqual(list(s, { ...NONE, payoutOn: THU }), [10, 6, 6]);
  assert.equal(decide(s, { ...NONE, payoutOn: THU }).basket.gain, 13700);
});

test("a plan that leans on the payout says so", () => {
  const at = (payoutOn: string | null) => { const d = decide(sampleStore(), { ...NONE, payoutOn }); return [d.room, d.firm]; };
  assert.deepEqual([null, THU, FRI, MON].map(at), [[18000, 18000], [24000, 18000], [18000, 18000], [18000, 18000]]);
});

test("cancellations move money from jackets to other lines", () => {
  const at = (n: number) => list(sampleStore(), { payoutOn: THU, cancelled: { JKT: n } });
  assert.deepEqual([10, 11, 13, 16, 18].map(at), [[10, 6, 6], [8, 6, 12], [6, 6, 18], [4, 6, 24], [2, 8, 24]]);
  assert.deepEqual(list(sampleStore(), { payoutOn: null, cancelled: { JKT: 13 } }), [6, 6, 6]);
});

test("the optimiser matches brute force, and beats best return per rupee", () => {
  for (const budget of [0, 900, 7000, 18000, 21250, 24000, 99000]) {
    let best = 0;
    for (let j = 0; j <= 10; j += 2) for (let g = 0; g <= 10; g += 2) for (let t = 0; t <= 24; t += 6)
      if (1500 * j + 1000 * g + 500 * t <= budget) best = Math.max(best, 800 * j + 700 * g + 250 * t);
    assert.equal(decide(edit((s) => { s.cash = budget + 30000; }), NONE).basket.gain, best);
  }
  assert.ok(10 * 700 + 4 * 800 < 10600); // jeans first, then jackets: Rs. 2,000 is left that fits no pack
});

test("after ordering, a cleared payout only adds the difference", () => {
  const s = edit((s) => { s.committed = { JKT: 8, JNS: 6 }; });
  assert.equal(decide(s, NONE).left, 0);
  assert.equal(decide(s, NONE).add.spend, 0);
  s.payouts[0].received = 6000; s.cash += 6000;
  const d = decide(s, NONE);
  assert.deepEqual(d.lines.map((l) => l.add), [2, 0, 6]);
  assert.equal(d.add.spend, 6000);
  assert.notEqual(nextPayout(s)?.id, "C-17");
});

test("an order already placed stands when demand drops", () => {
  const s = edit((s) => { s.committed = { JKT: 8, JNS: 6 }; });
  const d = decide(s, { payoutOn: null, cancelled: { JKT: 30 } });
  assert.equal(d.lines[0].total, 8);
  assert.equal(d.add.spend, 0);
});

test("no room, an early bill and paying the supplier later", () => {
  const short = decide(edit((s) => { s.cash = 25000; }), NONE);
  assert.equal(short.room, -5000);
  assert.equal(short.basket.spend, 0);
  assert.equal(decide(edit((s) => { s.bill.due = "2027-01-05"; }), { ...NONE, payoutOn: THU }).room, 18000);
  assert.equal(decide(edit((s) => { s.bill.due = "2027-01-06"; }), { ...NONE, payoutOn: THU, payOn: FRI }).room, 24000);
});

test("unknown is not zero", () => {
  const d = decide(edit((s) => { s.products[0].cost = null; s.products[1].stock = null; }), NONE);
  assert.deepEqual(d.lines.map((l) => l.missing), [["cost"], ["stock count"], []]);
  assert.equal(d.lines[1].demand.gap, null);
  assert.deepEqual(d.lines.map((l) => l.add), [0, 0, 24]);
});

test("open orders stay out of the rates", () => {
  const s = edit((s) => { s.orders.push({ orderId: "X", lineId: "1", date: s.today, sku: "JKT", channel: "", units: 5, status: "open" }); });
  const j = decide(s, NONE).lines[0].demand;
  assert.deepEqual([j.ordered, j.kept, j.open], [40, 24, 5]);
});

test("the same upload twice changes nothing", () => {
  const s = sampleStore();
  const again = importOrders(s, ordersCsv(s.orders));
  assert.deepEqual([again.report.added, again.report.updated, again.report.same], [0, 0, 106]);
  assert.deepEqual(again.store, s);
});

test("bad rows are named, new products wait for details", () => {
  const { store, report } = importOrders(sampleStore(), "order_id,line_id,date,sku,channel,units,status\nA1,1,2026-12-20,HOOD,Online,2,kept\nA2,1,2026-02-31,JKT,Online,1,kept\nA3,1,2026-12-20,JKT,Online,,kept\nA4,1,2026-12-20,JKT,Online,1,lost");
  assert.deepEqual(report.rejected.map((r) => r.row), [3, 4, 5]);
  assert.deepEqual(report.newProducts, ["HOOD"]);
  assert.equal(store.products.at(-1)!.cost, null);
  assert.throws(() => importOrders(store, "a,b\n1,2"), /no order_id/);
});

test("csv quoting", () => {
  const rows = [["a,b", 'say "hi"', "two\nlines"]];
  assert.deepEqual(parseCsv(toCsv(rows)), rows);
  assert.equal(toCsv([["=1+1", -5]]), "'=1+1,-5");
});
