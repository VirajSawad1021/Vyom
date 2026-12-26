import assert from "node:assert/strict";
import { test } from "node:test";
import { findings, readTable } from "./data.ts";
import { decide, type Store } from "./engine.ts";
import { plural } from "./format.ts";
import { sampleStore } from "./sample.ts";
import { shopTable } from "./shops.ts";
import { agenda, latest, lead, main, ranks } from "./today.ts";
import { blankStore } from "./tools.ts";

const PLAIN = { payoutOn: null, cancelled: {} }, none = { waiting: 0, last: null, found: [], table: null };
const cash = (s: Store) => ({ store: s, now: decide(s, PLAIN) });
const plain = (s: string) => s.replace(/\u00a0/g, " ");
const sales = (days: number, from = "2026-11-02") => readTable(["Date,Item,Amount", ...Array.from({ length: days }, (_, i) => [[0, 100], [1, 50]].map(([k, n]) => `${new Date(Date.parse(from) + i * 864e5).toISOString().slice(0, 10)},${k ? "Tea" : "Momo"},${n + i}`)).flat()].join("\n"), "Shop");

test("the clothes sample asks for the right things, most pressing first", () => {
  const l = agenda({ ...none, cash: cash(sampleStore()) });
  assert.deepEqual(l.map((x) => x.id), ["late", "bill", "order"]);
  assert.deepEqual(l.map((x) => plain(x.title)), ["2 payments are late, Rs. 4,100 in all", "A bill of Rs. 20,000 is due on Friday", "Order 8 jackets and 6 jeans"]);
  assert.equal(plain(l[2].note), "Rs. 18,000, all of it safe to spend. It should earn Rs. 10,600.");
});
test("being short comes first, and nothing is offered to buy", () => {
  const l = agenda({ ...none, waiting: 2, cash: cash({ ...sampleStore(), cash: 12000 }) });
  assert.deepEqual(l.map((x) => x.id), ["short", "late", "bill", "approve"]);
  assert.equal(plain(l[0].title), "You will be Rs. 18,000 short on Friday");
  assert.equal(l[0].tone, "bad");
});
test("an order that was placed is asked about, and one that costs too much is said", () => {
  const l = agenda({ ...none, cash: cash({ ...sampleStore(), cash: 40000, committed: { JKT: 8, JNS: 6 } }) });
  assert.equal(l[0].id, "short");
  assert.equal(plain(l[0].title), "You ordered Rs. 8,000 more than is safe");
  assert.ok(l.some((x) => x.id === "arrive" && x.note.startsWith("8 jackets and 6 jeans.")));
});
test("a new owner is asked for the three numbers, and sales waiting stand on their own", () => {
  assert.deepEqual(agenda({ ...none, waiting: 1, cash: cash(blankStore("Shop", "2026-12-26")) }).map((x) => x.id), ["approve", "start"]);
  assert.deepEqual(agenda({ ...none, cash: null }), []);
});
test("old sales are said only when they are more than three days old", () => {
  const at = (day: string, records = false) => agenda({ ...none, cash: null, last: { day, today: "2026-12-26", records } });
  assert.equal(at("2026-12-23").length, 0);
  assert.equal(at("2026-12-12")[0].title, "Your sales stop on 12 Dec");
  assert.equal(at("2026-12-12")[0].to, undefined);
  assert.equal(at("2026-12-12", true)[0].to, "/shop/records");
});
test("what stands out in the samples becomes something to look into", () => {
  const cafe = shopTable("cafe"), l = agenda({ ...none, cash: null, table: cafe, found: findings(cafe) });
  assert.ok(l.length > 0 && l.length <= 2 && l.every((x) => x.id === "look" && x.view));
  assert.match(l[0].title, /^Evening, delivery app: 29% /);
});
test("the last whole day is used, and today is never judged", () => {
  const t = sales(30), end = "2026-12-01";
  assert.deepEqual([latest(t, end)!.day, latest(t, end)!.near], ["2026-11-30", "yesterday"]);
  const l = latest(t, "2026-12-02")!;
  assert.deepEqual([l.day, l.near, l.value], ["2026-12-01", "yesterday", 208]);
  // Four Tuesdays before it: 22, 15, 8 and 1 days in, two sales each.
  assert.equal(l.usual, [22, 15, 8, 1].reduce((s, i) => s + 150 + 2 * i, 0) / 4);
  assert.equal(latest(t, "2026-12-20")!.near, null);
  assert.equal(latest(sales(1, end), end)!.near, "today");
  assert.equal(latest(sales(1, end), end)!.usual, null);
});
test("the table adds up, and its change is against the same number of days before", () => {
  const t = sales(30), m = main(t), by = lead(t)!, all = ranks(t, { measure: m.key, by }), week = ranks(t, { measure: m.key, by }, { from: "2026-11-25", to: "2026-12-01" });
  assert.equal(by, "Item");
  assert.deepEqual(all.rows.map((r) => r.name), ["Momo", "Tea"]);
  assert.ok(Math.abs(all.rows.reduce((s, r) => s + r.share!, 0) - 1) < 1e-9);
  assert.deepEqual(week.rows.map((r) => r.moved), [49, 49]);
  assert.equal(week.days, 7);
  assert.equal(ranks(sales(10), { measure: m.key, by }).days, 0);
});
test("names of columns are put in the plural", () => {
  assert.deepEqual(["dish", "category", "product", "day", "class", "sales"].map(plural), ["dishes", "categories", "products", "days", "classes", "sales"]);
});
