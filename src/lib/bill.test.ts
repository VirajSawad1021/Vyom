import assert from "node:assert/strict";
import test from "node:test";
import { billOf, photoOf } from "./bill.ts";

const TODAY = "2026-12-25", bill = (x: object) => billOf(JSON.stringify({ is_bill: true, date_printed: "20 Dec 2026", date_iso: "2026-12-20", total: 480, lines: [{ item: "Momo", quantity: 2, price_each: 180, amount: 360 }, { item: "Tea", quantity: 3, price_each: 40, amount: 120 }], ...x }), TODAY);
test("a bill that adds up raises no doubts", () => assert.deepEqual(bill({}), { day: "2026-12-20", notes: [], lines: [{ item: "Momo", units: "2", each: "180", doubt: "" }, { item: "Tea", units: "3", each: "40", doubt: "" }] }));
test("what doesn't add up is pointed out and left as it stands", () => {
  const b = bill({ lines: [{ item: "Cement", quantity: 3, price_each: 850, amount: 2850 }], total: 2850 });
  assert.deepEqual([b.lines[0].units, b.lines[0].each], ["3", "850"]);
  assert.match(b.lines[0].doubt, /is Rs\. 2,550, but the bill says Rs\. 2,850/);
  assert.match(b.notes[0], /add up to Rs\. 2,550, but the bill says Rs\. 2,850/);
});
test("missing and odd numbers stay empty, never guessed", () => {
  const [a, b, c] = bill({ lines: [{ item: "Rice", quantity: null, price_each: 90, amount: null }, { item: "Oil", quantity: 1, price_each: 12.5, amount: 12.5 }, { item: "Dal", quantity: 3, price_each: null, amount: 555 }] }).lines;
  assert.deepEqual([a.units, b.each, c.each], ["", "", "185"]);
  assert.match(a.doubt, /quantity/); assert.match(b.doubt, /whole rupees/); assert.match(c.doubt, /worked out/);
});
test("a day is only filled in when it is certain", () => {
  for (const [printed, iso, day, note] of [["03/04/2026", "2026-04-03", null, /Pick the day/], ["23/04/2026", "2026-04-23", "2026-04-23", null], ["2083-09-10", "2083-09-10", null, /Nepali date/], ["26 Dec 2026", "2026-12-26", null, /Pick the day/], [null, null, null, /No date/]] as const) {
    const b = bill({ date_printed: printed, date_iso: iso });
    assert.equal(b.day, day); if (note) assert.match(b.notes.at(-1)!, note);
  }
});
test("words round the answer are ignored, and nonsense is refused plainly", () => {
  assert.equal(billOf('```json\n{"lines":[{"item":"Tea","quantity":"2","price_each":"1,040","amount":"2,080"}],"total":"2,080"}\n```', TODAY).lines[0].each, "1040");
  assert.throws(() => billOf("I can't help with that.", TODAY), /could not be read/);
  assert.throws(() => bill({ is_bill: false }), /No sales were found/);
  assert.throws(() => photoOf("data:text/html;base64,PGI+"), /JPG or PNG/);
  assert.throws(() => photoOf(`data:image/jpeg;base64,/9j/${"A".repeat(1_500_000)}`), /too big/);
});
test("Nepali digits are read as numbers, and a day without a year is the last one there was", () => {
  const b = billOf('{"is_bill": true, "date_printed": "14 Dec", "total": १०९०, "lines": [{"item": "चामल", "quantity": ५, "price_each": 90, "amount": 450}, {"item": "दाल", "quantity": 2, "price_each": 320, "amount": 640}]}', TODAY);
  assert.deepEqual([b.day, b.lines[0].item, b.lines[0].units], ["2026-12-14", "चामल", "5"]);
  assert.deepEqual(b.notes, ["The bill says 14 Dec, without a year. Check the day."]);
  assert.equal(bill({ date_printed: "Dec 28", date_iso: null }).day, "2025-12-28");
  assert.equal(bill({ date_printed: "31 Feb", date_iso: null }).day, null);
});
test("a missing quantity is worked out only when it comes out whole", () => {
  const b = bill({ total: null, lines: [{ item: "Rice", quantity: null, price_each: 90, amount: 450 }, { item: "Dal", quantity: null, price_each: 180, amount: 300 }] });
  assert.deepEqual(b.lines.map((l) => [l.units, l.doubt]), [["5", "The quantity was worked out from the amount."], ["", "The quantity wasn't clear."]]);
});
test("a packet is not part of the name", () => {
  const name = (item: string) => bill({ total: null, lines: [{ item, quantity: 2, price_each: 150, amount: 300 }] }).lines[0].item;
  assert.deepEqual(["bread pkt.", "Paper plates", "plate", "eggs dozen"].map(name), ["bread", "Paper plates", "plate", "eggs dozen"]);
});
