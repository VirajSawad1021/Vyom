import assert from "node:assert/strict";
import { test } from "node:test";
import { askData } from "./ask.ts";
import { findings, measures, readTable } from "./data.ts";
import { when } from "./when.ts";

const whole = { from: "2026-08-28", to: "2026-12-25" }, at = (q: string, today = "2026-12-26") => when(q, whole, today)?.spans.map((s) => `${s.from} ${s.to}`);

test("days named in a question are found", () => {
  assert.deepEqual(at("how much did I sell in november?"), ["2026-11-01 2026-11-30"]);
  assert.deepEqual(at("sales on 5th of December"), ["2026-12-05 2026-12-05"]);
  assert.deepEqual(at("sales on December 5, 2026"), ["2026-12-05 2026-12-05"]);
  assert.deepEqual(at("last month"), ["2026-11-01 2026-11-30"]);
  assert.deepEqual(at("this month"), ["2026-12-01 2026-12-26"]);
  assert.deepEqual(at("last week"), ["2026-12-14 2026-12-20"]);
  assert.deepEqual(at("in the last 7 days"), ["2026-12-20 2026-12-26"]);
  assert.deepEqual(at("yesterday"), ["2026-12-25 2026-12-25"]);
  assert.deepEqual(at("since october"), ["2026-10-01 2026-12-26"]);
  assert.deepEqual(at("compare October and November"), ["2026-10-01 2026-10-31", "2026-11-01 2026-11-30"]);
  assert.deepEqual(at("from October to November"), ["2026-10-01 2026-11-30"]);
  assert.deepEqual(at("in 2025"), ["2025-01-01 2025-12-31"]);
});
test("last month in January is December, and old sales count from their own last day", () => {
  assert.deepEqual(when("last month", { from: "2026-10-01", to: "2027-01-10" }, "2027-01-11")!.spans, [{ from: "2026-12-01", to: "2026-12-31" }]);
  assert.deepEqual(at("last month", "2027-06-01"), ["2026-11-01 2026-11-30"]);
});
test("ordinary words are not days", () => {
  for (const q of ["what may sell better", "which day is the busiest", "best month", "what stands out", "top 5 dishes"]) assert.equal(at(q), undefined, q);
});

const lines = ["Date,Item,Channel,Amount,Cancelled"];
for (let i = 0; i < 120; i++) for (let k = 0; k < 8; k++) lines.push(`${new Date(Date.UTC(2026, 7, 28 + i)).toISOString().slice(0, 10)},${["Tea", "Momo"][k % 2]},${k < 2 ? "Online" : "Dine in"},100,${k < 2 && (i + k) % 3 === 0 ? "Yes" : "No"}`);
const cafe = readTable(lines.join("\n"), "Test"), ask = (q: string) => askData(cafe, q, "2026-12-26");

test("an answer counts only the days it was asked about", () => {
  assert.match(ask("how much did I sell online in november?")!.say, /^Online: 6,000 for amount\. That is 25% of the total\. Counting 1 to 30 Nov 2026 only\.$/);
  assert.equal(ask("how much last month")!.say, "24,000 in amount, from 240 rows, 1 to 30 Nov 2026.");
  assert.equal(ask("how many orders in november")!.say, "240 rows, 1 to 30 Nov 2026.");
  assert.deepEqual(ask("amount by item in november")!.view, { measure: "sum:Amount", by: "Item", span: { from: "2026-11-01", to: "2026-11-30" } });
  assert.match(ask("compare online in october and november")!.say, /^Online, amount: 6,200 for 1 to 31 Oct 2026; 6,000 for 1 to 30 Nov 2026\. That is down 3%/);
  assert.match(ask("sales in july")!.say, /There are no rows for 1 to 31 Jul 2026\. Test covers 28 Aug to 25 Dec 2026/);
  assert.equal(ask("how much rent in november"), null);
});
test("a yes or no column is something to measure", () => {
  assert.ok(measures(cafe).some((m) => m.how === "share" && m.name === "Cancelled"));
  assert.match(findings(cafe)[0].said, /^Online: 33% of rows are marked cancelled\. For everything else it is 0%/);
  assert.match(ask("how many cancelled orders")!.say, /^80 of 960 rows are marked cancelled, 8%\. Online: 33%/);
  assert.match(ask("which channel has the most cancellations")!.say, /^Highest share marked cancelled: Online, 33%/);
});
