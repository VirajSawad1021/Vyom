import assert from "node:assert/strict";
import test from "node:test";
import { jot } from "./jot.ts";

const known = [{ item: "Tea", each: 20, way: "Counter" }, { item: "Chicken momo", each: 150, way: "" }];
const short = (s: string) => jot(s, known).map((l) => `${l.units} ${l.item} ${l.each}`);

test("sales are read the way people say them", () => {
  assert.deepEqual(short("5 coffee at 80, 2 samosa at 25 each"), ["5 Coffee 80", "2 Samosa 25"]);
  assert.deepEqual(short("We sold twenty five plates of rolls at one hundred and twenty and a juice for 90"), ["25 Rolls 120", "1 Juice 90"]);
  assert.deepEqual(short("half a dozen eggs for 120"), ["6 Eggs 20"]);
  assert.deepEqual(short("5 चिया at २०"), ["5 चिया 20"]);
});
test("notes on paper work too", () => {
  assert.deepEqual(short("- 4 x Coke = 200\n- bread 60\n6x eggs @ Rs. 18"), ["4 Coke 50", "1 Bread 60", "6 Eggs 18"]);
  assert.deepEqual(short("1,200 bricks at 15; 2 kg sugar at 90"), ["1200 Bricks 15", "2 Sugar (kg) 90"]);
});
test("something sold before brings its name, price and way along", () => {
  assert.deepEqual(short("two chicken momos, 2 chicken momo 300, 2 chicken momo 150"), Array(3).fill("2 Chicken momo 150"));
  assert.equal(jot("5 teas", known)[0].way, "Counter");
  assert.match(jot("5 teas", known)[0].doubt, /from last time/);
  assert.equal(jot("latte 220 online")[0].way, "Online");
});
test("a guess is always pointed out", () => {
  assert.match(jot("4 samosa 25")[0].doubt, /for one, or for all 4/);
  assert.deepEqual([jot("4 samosa 100")[0].shared, jot("4 samosa at 100")[0].shared, jot("3 samosa 100")[0].shared], ["25", undefined, undefined]);
  const [pens] = jot("3 pens for 100");
  assert.equal(pens.each, "");
  assert.match(pens.doubt, /33\.33 each/);
  assert.match(jot("3 pens")[0].doubt, /What did one cost/);
});
test("talk that sells nothing gives nothing", () => { for (const s of ["", "hello", "how was the week", "500", ", ,"]) assert.deepEqual(jot(s, known), []); });
