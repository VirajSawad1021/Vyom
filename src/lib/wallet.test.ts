import assert from "node:assert/strict";
import { test } from "node:test";
import { readTable } from "./data.ts";
import { readStatement } from "./statement.ts";
import { madeUp, WALLETS } from "./wallet.ts";

test("the made-up statement of each wallet reads as payments received", () => {
  for (const { name } of WALLETS) {
    const text = madeUp(name, "2027-01-03"), s = readStatement(text, "statement")!;
    assert.equal(s.from, name);
    assert.deepEqual([s.first, s.last], ["2026-11-09", "2027-01-03"]);
    assert.equal(s.left.out, 8);
    assert.equal(s.left.moved, 4);
    assert.ok(s.left.failed > 0);
    // Every row of the statement is either counted or explained.
    assert.equal(s.count + Object.values(s.left).reduce((a, b) => a + b, 0), text.split("\r\n").length - 2);
    assert.equal(readTable(s.csv, "statement").rows.length, s.count);
  }
});
