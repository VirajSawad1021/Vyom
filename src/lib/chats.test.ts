import assert from "node:assert/strict";
import test from "node:test";
import { byDay, parse, put, type Talk } from "./chats.ts";

const talk = (id: string, at: number, q = "What stands out?"): Talk => ({ id, at, sample: "cafe", name: "Lakeside Café", turns: [{ id: 1, q, got: { steps: [], say: "Evening.", act: { kind: "order" } as never, next: [] } }], pins: [] });

test("a conversation moves to the top only when it changed, and never repeats what it did", () => {
  const list = put(put([], talk("a", 1)), talk("b", 2));
  assert.deepEqual(list.map((c) => c.id), ["b", "a"]);
  assert.equal(put(list, talk("a", 9)), list);
  assert.deepEqual(put(list, talk("a", 9, "Which day is the busiest?")).map((c) => c.id), ["a", "b"]);
  assert.ok(!("act" in list[0].turns[0].got));
  assert.equal(Array.from({ length: 80 }, (_, i) => talk(`t${i}`, i)).reduce(put, []).length, 60);
});

test("a name given to a conversation stays when it goes on", () => {
  assert.equal(put([{ ...talk("a", 1), title: "Friday plan" }], talk("a", 2, "Which day is the busiest?"))[0].title, "Friday plan");
});

test("what is kept can be read back, and anything broken is left out", () => {
  const list = put([], talk("a", 1));
  assert.deepEqual(parse(JSON.stringify(list)), list);
  for (const bad of [null, "", "{", "{}", "[1]", '[{"id":"x"}]', '[{"id":"x","at":1,"sample":"cafe","pins":[],"turns":[{}]}]']) assert.deepEqual(parse(bad), []);
});

test("conversations are grouped by day", () => {
  const now = new Date(2026, 11, 25, 0, 30).getTime(), h = 36e5;
  assert.deepEqual(byDay([talk("a", now - 72 * h), talk("b", now - h), talk("c", now), talk("d", now - 400 * h)], now).map((g) => [g.when, g.talks[0].id]), [["Today", "c"], ["Yesterday", "b"], ["This week", "a"], ["Earlier", "d"]]);
});
