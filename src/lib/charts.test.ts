import assert from "node:assert/strict";
import test from "node:test";
import { askData } from "./ask.ts";
import { bubbles, changes, fits, race, river, tiles } from "./charts.ts";
import { measures, split } from "./data.ts";
import { SHOPS, shopTable } from "./shops.ts";

const near = (a: number, b: number, d = 1e-6) => assert.ok(Math.abs(a - b) <= d * Math.max(1, Math.abs(b)), `${a} is not ${b}`);
const cafe = shopTable("cafe"), dish = { measure: "sum:Sales", by: "Dish" }, total = cafe.rows.reduce((s, r) => s + Number(r.Sales), 0);

test("tiles fill the box, and their area is their value", () => {
  for (const [w, h] of [[500, 240], [300, 300], [260, 400]]) {
    const l = tiles(cafe, dish, w, h);
    near(l.reduce((s, x) => s + x.w * x.h, 0), w * h);
    for (const x of l) { near((x.w * x.h) / (w * h), x.value / total); assert.ok(x.x >= -1e-6 && x.y >= -1e-6 && x.x + x.w <= w + 1e-6 && x.y + x.h <= h + 1e-6); assert.ok(Math.max(x.w / x.h, x.h / x.w) < 6); }
    l.forEach((a, i) => l.slice(i + 1).forEach((b) => assert.ok(a.x + a.w <= b.x + 1e-6 || b.x + b.w <= a.x + 1e-6 || a.y + a.h <= b.y + 1e-6 || b.y + b.h <= a.y + 1e-6)));
  }
});

test("the race ends at the real totals and never goes back", () => {
  const r = race(cafe, dish), parts = new Map(split(cafe, dish).map((p) => [p.name, p.value]));
  r.names.forEach((n, k) => { near(r.frames.at(-1)![k], parts.get(n)!); r.frames.forEach((f, i) => assert.ok(!i || f[k] >= r.frames[i - 1][k])); });
  assert.equal(r.frames.length, 42);
});

test("changes add up to the whole change", () => {
  const c = changes(cafe, dish);
  assert.equal(c.days, 14);
  near(c.rows.reduce((s, x) => s + x.now - x.before, 0), c.now - c.before);
  const few = changes(shopTable("grocery"), { measure: "sum:Sales", by: "Customer" }, 5);
  assert.equal(few.rows.length, 5);
  near(few.rows.reduce((s, x) => s + x.now - x.before, 0), few.now - few.before);
});

test("the river is the average of the last seven days", () => {
  const r = river(cafe, dish), last = r.values.reduce((s, v) => s + v.at(-1)!, 0), week = cafe.rows.filter((x) => String(x.Date) > "2026-12-27").reduce((s, x) => s + Number(x.Sales), 0);
  near(last, week / 7);
  assert.equal(r.names.length, 5);
});

test("bubbles use what goes wrong, or what one sale is worth", () => {
  assert.equal(bubbles(cafe, dish).high.how, "share");
  assert.equal(bubbles(shopTable("grocery"), { measure: "sum:Sales", by: "Item" }).high.how, "average");
});

test("every chart that is offered can be drawn, and unfair ones are not offered", () => {
  for (const { id } of SHOPS) { const t = shopTable(id); for (const m of measures(t)) for (const c of t.columns.filter((x) => x.kind !== "number" && x.name !== m.column)) assert.ok(fits(t, { measure: m.key, by: c.name }).length > 0); }
  const share = measures(cafe).find((m) => m.how === "share")!.key;
  for (const k of ["ring", "tiles", "river", "race"] as const) assert.ok(!fits(cafe, { measure: share, by: "Dish" }).includes(k), k);
  assert.equal(fits(cafe, dish)[0], "tiles");
  assert.equal(fits(cafe, { ...dish, by: "Sold through" })[0], "ring");
  assert.equal(fits(cafe, { ...dish, by: "Day of the week" })[0], "petals");
});

test("the agent draws the chart it is asked for", () => {
  const as = (q: string) => askData(cafe, q)?.view;
  assert.deepEqual([as("Show sales by dish as a donut")?.as, as("Show sales by dish as a donut")?.measure, as("Show sales by dish as a donut")?.by], ["ring", "sum:Sales", "Dish"]);
  assert.equal(as("race the dishes")?.as, "race");
  assert.equal(as("sales by dish as a treemap")?.as, "tiles");
  assert.equal(as("bubble chart of dishes")?.as, "bubbles");
  assert.equal(as("show sales as a calendar")?.as, "calendar");
  assert.equal(as("area chart of sales by sold through")?.as, "river");
  const lately = askData(cafe, "What changed lately?")!;
  assert.equal(lately.view?.as, "change");
  assert.match(lately.say, /last 14 days/);
  // A share is not a slice of a whole, so no ring is drawn for it.
  const no = askData(cafe, "pie chart of cancelled orders by dish")!;
  assert.notEqual(no.view?.as, "ring");
  assert.match(no.say, /ring/i);
});
