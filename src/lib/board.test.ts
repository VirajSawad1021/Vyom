import assert from "node:assert/strict";
import test from "node:test";
import { askData } from "./ask.ts";
import { change, daily, forecast, length, range, slice, type Day } from "./board.ts";
import { measures, worth, readTable } from "./data.ts";
import { addDays } from "./engine.ts";
import { SHOPS, shopTable } from "./shops.ts";

const made = (f: (i: number) => number, n = 42): Day[] => Array.from({ length: n }, (_, i) => ({ day: addDays("2027-01-04", i), value: f(i), n: 1, rows: [] }));
test("the days add up to the whole, with the empty ones kept", () => {
  for (const s of SHOPS) {
    const t = shopTable(s.id), m = measures(t)[0], r = range(t)!, d = daily(t, m, r);
    assert.equal(d.length, length(r));
    assert.equal(d.reduce((x, y) => x + y.value, 0), worth(t.rows, m));
    assert.equal(daily(t, m, r, 7).reduce((x, y) => x + y.value, 0), worth(t.rows, m));
  }
  assert.equal(daily(shopTable("salon"), measures(shopTable("salon"))[0], range(shopTable("salon"))!).filter((d) => !d.n).length, 6, "six closed Tuesdays");
});
test("a slice keeps its measures, even when nothing in it was cancelled", () => {
  const t = shopTable("cafe"), s = slice(t, null, { Outcome: "Served" });
  assert.equal(worth(s.rows, measures(s).find((m) => m.how === "share")!), 0);
  assert.equal(slice(t, null, { Dish: "Momo" }, ["Dish"]), t);
});
test("a stretch is compared only with one just as long", () => {
  const t = shopTable("grocery"), m = measures(t).find((x) => x.how === "count")!, r = range(t)!, last = { from: addDays(r.to, -6), to: r.to }, c = change(t, m, r, last)!;
  assert.equal(c.now, slice(t, last).rows.length);
  assert.equal(c.before, slice(t, { from: addDays(r.to, -13), to: addDays(r.to, -7) }).rows.length);
  assert.equal(change(t, m, r, r), null);
});
test("the forecast finds a weekly pattern, and is quiet when there is none", () => {
  const steady = forecast(made((i) => [10, 0, 10, 10, 20, 30, 10][i % 7]))!;
  assert.deepEqual(steady.days.map((d) => Math.round(d.value)), [10, 0, 10, 10, 20, 30, 10]);
  assert.equal(steady.days[0].day, "2027-02-15");
  assert.ok(steady.miss < 1e-9);
  assert.equal(forecast(made((i) => i, 27)), null, "under four weeks");
  assert.equal(forecast(made((i) => (i % 5 ? 0 : 500))), null, "too uneven");
});
test("the samples are forecast better than by repeating last week, and the chat says how far off it is", () => {
  for (const id of ["cafe", "grocery"] as const) { const t = shopTable(id), f = forecast(daily(t, measures(t)[0], range(t)!))!; assert.ok(f.miss < f.repeat, `${id}: ${f.miss} against ${f.repeat}`); }
  assert.match(askData(shopTable("cafe"), "What will next week look like?")!.say, /in the seven days after 3 Jan\. \w+ should be the busiest.*off by \d+% a day/);
  assert.match(askData(shopTable("cafe"), "how much momo will I sell next week")!.say, /^Momo: about/);
  assert.match(askData(shopTable("clothes"), "forecast next week")!.say, /at least four weeks/);
  assert.match(askData(readTable("Kind,Total\na,1\nb,2\na,3\n", "x"), "what do you expect tomorrow")!.say, /at least four weeks/);
});
