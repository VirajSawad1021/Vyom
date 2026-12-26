import assert from "node:assert/strict";
import test from "node:test";
import { count, date, day3, plain, rs, short, weekday } from "./format.ts";

test("rupees get Indian commas, and a real minus sign before the Rs.", () => {
  // The space after "Rs." never breaks over two lines, so it is not an ordinary one.
  for (const [n, said] of [[0, "Rs.\u00a00"], [-0, "Rs.\u00a00"], [999, "Rs.\u00a0999"], [1000, "Rs.\u00a01,000"], [1234567, "Rs.\u00a012,34,567"], [123456789, "Rs.\u00a012,34,56,789"], [-1500, "\u2212Rs.\u00a01,500"], [-12345678, "\u2212Rs.\u00a01,23,45,678"]] as const) assert.equal(rs(n), said);
});

test("plain numbers get Indian commas and nothing else", () => {
  for (const [n, said] of [[0, "0"], [999, "999"], [100000, "1,00,000"], [1234567, "12,34,567"], [-1234567, "-12,34,567"]] as const) assert.equal(plain(n), said);
});

test("short numbers are in thousands, with one decimal at most", () => {
  for (const [n, said] of [[0, "0k"], [40, "0k"], [949, "0.9k"], [950, "1k"], [1000, "1k"], [1500, "1.5k"], [48000, "48k"], [123456, "123.5k"], [-1500, "-1.5k"]] as const) assert.equal(short(n), said);
});

test("days and dates are read from the date alone", () => {
  assert.equal(weekday("2027-01-05"), "Tuesday");
  assert.equal(day3("2027-01-05"), "Tue");
  assert.equal(date("2027-01-05"), "5 Jan");
  assert.equal(date("2026-12-31"), "31 Dec");
  assert.equal(date("2028-02-29"), "29 Feb");
  assert.deepEqual(["2027-01-04", "2027-01-05", "2027-01-06", "2027-01-07", "2027-01-08", "2027-01-09", "2027-01-10"].map(day3), ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]);
});

test("a date is the same day wherever the computer is", () => {
  const home = process.env.TZ;
  try {
    for (const zone of ["America/Los_Angeles", "Asia/Kathmandu", "Pacific/Kiritimati"]) {
      process.env.TZ = zone;
      assert.equal(date("2027-01-01"), "1 Jan", zone);
      assert.equal(weekday("2027-01-01"), "Friday", zone);
    }
  } finally { if (home === undefined) delete process.env.TZ; else process.env.TZ = home; }
});

test("only one of something is singular", () => {
  assert.equal(count(1, "order"), "1 order");
  for (const [n, said] of [[0, "0 orders"], [2, "2 orders"], [36, "36 orders"], [-1, "-1 orders"]] as const) assert.equal(count(n, "order"), said);
  assert.equal(count(1, "dish", "dishes"), "1 dish");
  assert.equal(count(2, "dish", "dishes"), "2 dishes");
});
