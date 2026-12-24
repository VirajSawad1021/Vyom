import assert from "node:assert/strict";
import test from "node:test";
import { answer } from "./agent.ts";
import type { Scenario } from "./engine.ts";
import { sampleStore } from "./sample.ts";
import { breakDown, clues, runTool } from "./tools.ts";

const none: Scenario = { payoutOn: null, cancelled: {} }, ask = (q: string) => { const a = answer(sampleStore(), none, q); return { ...a, say: a.say.replace(/\u00a0/g, " ") }; };

test("answers come from the shop's own figures", () => {
  assert.match(ask("What can I spend today?").say, /Rs\. 18,000 is safe/);
  assert.match(ask("What should I buy?").say, /8 jackets and 6 jeans for Rs\. 18,000.*10,600.*1,100 more/);
  assert.match(ask("Who owes me money?").say, /Valley Courier for Rs\. 850 \(8 days late\) and Hilltop Express for Rs\. 3,250 \(3 days late\)/);
  assert.match(ask("Why not T-shirts?").say, /36 t-shirts were ordered and 30 stayed sold.*need 24/i);
});
test("what-ifs move the same numbers as the app", () => {
  assert.match(ask("What if the courier pays on Thursday?").say, /Rs\. 24,000 instead of Rs\. 18,000/);
  assert.match(ask("And if it only comes on Monday?").say, /Nothing changes/);
  assert.deepEqual(ask("what if 13 jackets get cancelled").tested, { cancelled: { JKT: 13 } });
  assert.match(ask("What if the bill is Rs. 30,000?").say, /Rs\. 8,000 instead of Rs\. 18,000/);
  assert.match(ask("what if i only have 25k cash").say, /Friday ends Rs\. 5,000 short/);
});
test("it acts only on a payout it can name", () => {
  const one = ask("C-17 arrived"), many = ask("Valley Courier has paid");
  assert.equal(one.act?.kind, "receive");
  assert.match(one.say, /Rs\. 24,000 is safe/);
  assert.equal(many.act, undefined);
  assert.match(many.say, /Which one/);
});
test("it won't order on money that hasn't arrived", () => {
  assert.equal(answer(sampleStore(), { payoutOn: "2027-01-07", cancelled: {} }, "Mark it as ordered").act, undefined);
  assert.equal(ask("Mark it as ordered").act?.kind, "order");
});
test("it admits what it can't do", () => assert.match(ask("write me a poem").say, /can't help/));
test("the dimensions add up and point at the same place", () => {
  const s = sampleStore();
  for (const by of ["product", "channel", "outcome", "day"] as const) assert.equal(breakDown(s, by).data.reduce((n, g) => n + g.ordered, 0), 106);
  assert.equal(breakDown(s, "channel").data.find((g) => g.name === "In store")!.cancelled, 0);
  assert.match(clues(s).data[0].where, /Jackets, cash on delivery/);
});
test("a wrong product code or date is refused", () => {
  assert.throws(() => runTool(sampleStore(), none, "test_change", { cancelled: { XYZ: 1 } }), /no product/);
  assert.throws(() => runTool(sampleStore(), none, "test_change", { payout_arrives_on: "2030-01-01" }), /Pick a day/);
});
