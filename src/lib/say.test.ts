import assert from "node:assert/strict";
import { test } from "node:test";
import { decide, type Scenario, type Store } from "./engine.ts";
import { reason, sentence } from "./say.ts";
import { sampleStore } from "./sample.ts";

const NONE: Scenario = { payoutOn: null, cancelled: {} };
const THU = "2027-01-07";
const edit = (f: (s: Store) => void) => { const s = sampleStore(); f(s); return s; };
const say = (s: Store, sc: Scenario = NONE) => sentence(s, sc, decide(s, sc));

test("enough money covers the bill and keeps what is set aside", () => {
  assert.equal(say(sampleStore()), "Friday's bill is covered, and you still keep Rs. 10,000 aside.");
});

test("a bill that cannot be paid holds every order", () => {
  assert.equal(say(edit((s) => { s.cash = 25000; })), "Hold every order. Friday ends Rs. 5,000 short, even if you buy nothing.");
});

test("ordering more than is safe says how much over", () => {
  assert.equal(say(edit((s) => { s.committed = { JKT: 14 }; })), "You ordered Rs. 21,000. That is Rs. 3,000 more than is safe.");
});

test("no bill due says so, and what is kept aside", () => {
  assert.equal(say(edit((s) => { s.bill.amount = 0; })), "No bill is due, and you still keep Rs. 10,000 aside.");
  assert.equal(say(edit((s) => { s.bill.amount = 0; s.reserve = 0; })), "No bill is due, and nothing is kept aside.");
});

test("a plan that leans on a payout names the courier and the shortfall", () => {
  assert.equal(say(sampleStore(), { ...NONE, payoutOn: THU }), "Only if Valley Courier pays by Thursday. If it is late, you would be Rs. 6,000 short.");
});

test("money that is all already ordered says where it goes", () => {
  assert.equal(say(edit((s) => { s.committed = { JKT: 8, JNS: 6 }; })), "You ordered Rs. 18,000 of stock. The rest is for your bill and what you keep aside.");
});

const at = (s: Store, n: number, sc: Scenario = NONE) => decide(s, sc).lines[n];

test("a figure the shop has not told us is named", () => {
  assert.equal(reason(at(edit((s) => { s.products[0].cost = null; s.products[0].contribution = null; }), 0)), "Needs cost and contribution");
  assert.equal(reason(at(edit((s) => { s.products[1].stock = null; }), 1)), "Needs stock count");
});

test("a product with no orders yet has nothing to go on", () => {
  const s = edit((s) => {
    s.products.push({ sku: "HOOD", name: "Hoodies", supplier: "Himal Outerwear", cost: 900, contribution: 400, stock: 5, pack: 2 });
  });
  assert.equal(reason(at(s, 3)), "No finished orders to go on yet");
});

test("stock that already covers the need says so", () => {
  assert.equal(reason(at(edit((s) => { s.products[0].stock = 100; }), 0)), "You have enough");
});

test("what is still needed, and what is already on the way", () => {
  assert.equal(reason(at(sampleStore(), 0)), "You need 10 more");
  const ordered = edit((s) => {
    s.committed = { JKT: 8, JNS: 6 };
    s.payouts[0].received = 6000;
    s.cash += 6000;
  });
  assert.equal(reason(at(ordered, 0)), "8 already ordered");
  assert.equal(reason(at(edit((s) => { s.committed = { JKT: 8 }; }), 0)), "Already ordered");
});

test("a gap smaller than a pack is said plainly", () => {
  assert.equal(reason(at(edit((s) => { s.products[2].stock = 26; }), 2)), "You need 4, less than one pack");
  assert.equal(reason(at(sampleStore(), 2)), "You need 24, but other items earn more");
});
