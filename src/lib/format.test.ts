import assert from "node:assert/strict";
import test from "node:test";
import { count, date, day3, plain, rs, short, weekday } from "./format.ts";

test("rs uses a non-breaking space and puts the minus before the currency", () => {
  assert.equal(rs(0), "Rs.\u00a00");
  assert.equal(rs(-12345678), "−Rs.\u00a01,23,45,678");
});

test("plain groups digits in the Indian numbering system", () => {
  assert.equal(plain(0), "0");
  assert.equal(plain(-12345678), "-1,23,45,678");
});

test("short rounds thousands to the nearest tenth", () => {
  assert.equal(short(0), "0k");
  assert.equal(short(1250), "1.3k");
  assert.equal(short(-1240), "-1.2k");
});

test("weekday, day3 and date use the UTC day across a year boundary", () => {
  const iso = "2025-01-01T01:00:00+05:30";
  assert.equal(weekday(iso), "Tuesday");
  assert.equal(day3(iso), "Tue");
  assert.equal(date(iso), "31 Dec");
});

test("count uses the singular only for one and accepts irregular plurals", () => {
  assert.equal(count(0, "shop"), "0 shops");
  assert.equal(count(1, "shop"), "1 shop");
  assert.equal(count(2, "person", "people"), "2 people");
});
