import assert from "node:assert/strict";
import test from "node:test";
import { askData, questions } from "./ask.ts";
import { cross, findings, measures, readTable, split } from "./data.ts";
import { SHOPS, shopTable } from "./shops.ts";

const T = "\u00a0";
test("a file from any shop is read without being told what its columns are", () => {
  const t = readTable('Bill no;Sold on;Fish;Buyer;Total\n1;13/01/2027;Trout;Asha;"Rs. 1,200"\n2;14/01/2027;Carp;Asha;300\n3;14/01/2027;Trout;Dev;600\n', "Fish stall");
  assert.deepEqual(t.columns.map((c) => [c.name, c.kind]), [["Sold on", "date"], ["Fish", "group"], ["Buyer", "group"], ["Total", "number"]]);
  assert.deepEqual(t.left, ["Bill no"]);
  assert.equal(t.rows[0]["Sold on"], "2027-01-13");
  assert.deepEqual(split(t, { measure: "sum:Total", by: "Fish" }).map((p) => [p.name, p.value, p.n]), [["Trout", 1800, 2], ["Carp", 300, 1]]);
  assert.equal(t.currency, "Rs.");
});
test("month-first dates, times and decimal commas", () => {
  const t = readTable("When,Kind,Size\n1/13/2027 7:30 PM,a,\"1,50\"\n1/14/2027 9:05 AM,b,\"2,50\"\n1/14/2027 1:00 PM,a,\"2,50\"\n", "x");
  assert.equal(t.rows[0].When, "2027-01-13");
  assert.deepEqual(t.rows.map((r) => r["Time of day"]), ["Evening", "Morning", "Afternoon"]);
  assert.ok(!t.columns.some((c) => c.kind === "number"));
});
test("dates with month names are read, and ones that don't exist are not", () => {
  const read = (...days: string[]) => readTable(["Sold on,Item,Amount", ...days.map((d, i) => `"${d}",${i % 2 ? "Tea" : "Coffee"},100`)].join("\n"), "x");
  const t = read("5 Jan 2027", "05-Jan-2027", "6 january 2027", "7 SEPT 2027", "8 Sep. 2027", "9 May, 2027", "10-Dec-27", "11 Feb 2027 7:30 PM");
  assert.equal(t.columns[0].kind, "date");
  assert.deepEqual(t.rows.map((r) => r["Sold on"]), ["2027-01-05", "2027-01-05", "2027-01-06", "2027-09-07", "2027-09-08", "2027-05-09", "2027-12-10", "2027-02-11"]);
  // One cell in ten may be unreadable before a column stops being a date.
  const gap = read(...Array.from({ length: 12 }, (_, i) => `${i + 1} Feb 2027`), "31 Feb 2027");
  assert.equal(gap.rows[11]["Sold on"], "2027-02-12");
  assert.equal(gap.rows[12]["Sold on"], null);
  // Words that only look like a date stay words.
  assert.equal(read("5 Pack 20", "5 Pack 20", "6 Janx 2027", "6 Janx 2027").columns[0].kind, "group");
});
test("a file with month names gets its days of the week", () => {
  const t = readTable(["Date,Item,Amount", ...Array.from({ length: 28 }, (_, i) => `${i + 1} Feb 2027,${i % 2 ? "Tea" : "Coffee"},${100 + i}`)].join("\n"), "x");
  assert.equal(t.rows[0]["Day of the week"], "Monday");
  assert.equal(split(t, { measure: "sum:Amount", by: "Date" }).length, 28);
});
test("files that can't be compared say why", () => {
  assert.throws(() => readTable("hello", "x"), /doesn't look like a table/);
  assert.throws(() => readTable("a,b\n", "x"), /not enough rows/);
  assert.throws(() => readTable("Id,Amount\n1,5\n2,6\n3,7\n", "x"), /nothing to compare by/);
});
test("amounts written as 500/- are numbers", () => {
  const t = readTable('Item,Price,Size\nTea,500/-,5/6\nMilk,"Rs. 1,500/-",5/6\nTea,(200/-),7/8\nMilk,250 /-,7/8\n', "x");
  assert.deepEqual(t.rows.map((r) => r.Price), [500, 1500, -200, 250]);
  assert.equal(t.currency, "Rs.");
  assert.equal(split(t, { measure: "sum:Price", by: "Item" }).reduce((x, p) => x + p.value, 0), 2050);
  // A fraction is not an amount, and "12,50" could still be a decimal comma.
  assert.equal(t.columns.find((c) => c.name === "Size")!.kind, "group");
  assert.ok(!readTable('Item,Price\nTea,"12,50/-"\nTea,"13,50/-"\nMilk,"12,50/-"\n', "x").columns.some((c) => c.kind === "number"));
});
test("a split and its cross add up to the whole", () => {
  for (const s of SHOPS) {
    const t = shopTable(s.id), [a, b] = t.columns.filter((c) => c.kind === "group").map((c) => c.name), m = measures(t).find((x) => x.how === "sum")!, total = t.rows.reduce((x, r) => x + Number(r[m.column!]), 0);
    assert.equal(split(t, { measure: m.key, by: a }).reduce((x, p) => x + p.value, 0), total);
    assert.equal(cross(t, { measure: "count", by: a, and: b }, 999).cells.flat().reduce((x, p) => x + p.value, 0), t.rows.length);
  }
});
test("it finds the habits hidden in each shop", () => {
  const said = (id: "cafe" | "grocery" | "salon" | "clothes") => findings(shopTable(id)).map((f) => f.said).join("\n");
  assert.match(said("cafe"), /Evening.*delivery app|Delivery app.*evening/i);
  assert.match(said("salon"), /Morning, online/i);
  assert.match(said("grocery"), /Phone top-up: \d+% of the sales, but only \d+% of the profit/);
  assert.match(said("grocery"), /Dairy fell by/);
  assert.match(said("grocery"), /7 of your 64 customers/);
  assert.match(said("clothes"), /Jackets, cash on delivery: 45% of orders are/);
});
test("late sales are Night, and the times of day stay in order", () => {
  const at = ["01:30", "04:59", "05:00", "11:59", "12:00", "16:59", "17:00", "20:59", "21:00", "23:59", "00:10", "1:30 AM", "9:00 PM", "12:15 AM", "12:15 PM"];
  const t = readTable(["Time,Dish,Sales", ...at.map((c, i) => `${c},${i % 2 ? "Momo" : "Tea"},100`)].join("\n"), "x");
  assert.deepEqual(t.rows.map((r) => r["Time of day"]), ["Night", "Night", "Morning", "Morning", "Afternoon", "Afternoon", "Evening", "Evening", "Night", "Night", "Night", "Night", "Night", "Night", "Afternoon"]);
  assert.deepEqual(split(t, { measure: "count", by: "Time of day" }).map((p) => p.name), ["Morning", "Afternoon", "Evening", "Night"]);
  assert.deepEqual(askData(t, "sales by dish at night")!.view!.only, { "Time of day": "Night" });
});
test("it finds nothing in noise", () => {
  let x = 7; const r = () => (x = (x * 48271) % 2147483647) / 2147483647, lost: number[] = [];
  for (let k = 0; k < 30; k++) lost.push(findings(readTable(["Shelf,Colour,Hand,End", ...Array.from({ length: 400 }, () => `${"ABCDE"[Math.floor(r() * 5)]},${["red", "blue", "green"][Math.floor(r() * 3)]},${r() < 0.5 ? "left" : "right"},${r() < 0.15 ? "Cancelled" : "Sold"}`)].join("\n"), "noise")).length);
  assert.ok(lost.filter(Boolean).length <= 3, `found something in ${lost.filter(Boolean).length} of 30 random files`);
});
test("questions in plain words become splits", () => {
  const c = shopTable("cafe"), g = shopTable("grocery");
  assert.deepEqual(askData(c, "Which dish brings the most sales?")!.view, { measure: "sum:Sales", by: "Dish" });
  assert.deepEqual(askData(c, "When are orders cancelled?")!.view, { measure: "share:Outcome", by: "Day of the week", and: "Time of day" });
  assert.deepEqual(askData(g, "who are my best customers")!.view, { measure: "sum:Sales", by: "Customer" });
  assert.deepEqual(askData(g, "profit by category in the evening")!.view, { measure: "sum:Profit", by: "Category", only: { "Time of day": "Evening" } });
  assert.match(askData(c, "how much does momo make")!.say.replaceAll(T, " "), /^Momo: Rs\. [\d,]+ for sales\. That is \d+% of the total\.$/);
  assert.equal(askData(c, "tell me a joke"), null);
  assert.match(askData(readTable("Vet,Fee\nA,5\nB,5\nA,5\nB,5\n", "x"), "which vet brings the most fee")!.say, /Every group is level for fee: 10 \(50%\) each/);
  for (const s of SHOPS) for (const q of questions(shopTable(s.id))) assert.ok(askData(shopTable(s.id), q), `${s.id}: ${q}`);
});
