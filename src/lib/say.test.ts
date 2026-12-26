import assert from "node:assert/strict";
import { test } from "node:test";
import { decide, type Scenario, type Store } from "./engine.ts";
import { sentence } from "./say.ts";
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
