import assert from "node:assert/strict";
import test from "node:test";
import { ahead, learn, learned, watch, type Found } from "./ahead.ts";
import { askData } from "./ask.ts";
import { forecast, type Day } from "./board.ts";
import { readTable } from "./data.ts";
import { addDays } from "./engine.ts";

const WEEK = [10, 0, 10, 10, 20, 30, 10], made = (n: number, more = 0): Day[] => Array.from({ length: n }, (_, i) => ({ day: addDays("2026-06-01", i), value: WEEK[i % 7] + more, n: 1, rows: [] }));
const won: Found = { way: "trained", miss: 0.08, simple: 0.3, repeat: 0.4, days: Array.from({ length: 7 }, (_, i) => ({ value: 100 + i, low: 90, high: 120 })) };

test("the simple sum is the same here and in the Python forecaster", () => {
  // The same numbers are checked in forecast/test_forecast.py.
  const got = forecast(Array.from({ length: 42 }, (_, i) => ({ day: addDays("2026-06-01", i), value: i, n: 1, rows: [] })))!;
  assert.deepEqual(got.days.map((d) => +d.value.toFixed(4)), [21.9217, 22.9217, 23.9217, 24.9217, 25.9217, 26.9217, 27.9217]);
});
test("a short history never asks the forecaster", async () => {
  ahead(made(69));
  assert.equal(await learn(async () => assert.fail("asked")), false);
});
test("with the forecaster off, or when the simple way wins, the simple forecast stays", async () => {
  const d = made(120, 1);
  for (const say of [async () => null, async () => { throw new Error("off"); }, async (): Promise<Found> => ({ way: "simple" })]) { ahead(d); assert.equal(await learn(say), false); assert.deepEqual(ahead(d), forecast(d)); }
  assert.equal(await learn(async () => assert.fail("asked twice")), false);
});
test("a winning model takes over, for the chart and the chat alike", async () => {
  const csv = "Date,Item,Total\n" + made(120, 2).map((d) => `${d.day},Tea,${d.value}`).join("\n"), t = readTable(csv, "x"), q = "What will next week look like?";
  assert.doesNotMatch(askData(t, q)!.say, /trained model/);
  let told = 0; const stop = watch(() => told++), was = learned();
  assert.equal(await learn(async (v) => { assert.equal(v.length, 120); return won; }), true);
  stop();
  assert.deepEqual([told, learned() - was], [1, 1]);
  const a = askData(t, q)!;
  assert.match(a.say, /about 721 .*off by 8% a day/i);
  assert.match(a.steps.at(-1)!.found, /did best on your past sales/);
});
test("a model that was far off gives no forecast", async () => {
  const d = made(120, 3); ahead(d);
  await learn(async () => ({ ...won, miss: 0.6 }));
  assert.equal(ahead(d), null);
});
