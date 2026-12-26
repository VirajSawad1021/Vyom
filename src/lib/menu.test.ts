import assert from "node:assert/strict";
import { test } from "node:test";
import { pulled, USUAL, wideOf, wideText } from "./menu.ts";

test("the menu's width is kept, and nonsense falls back to the usual one", () => {
  assert.deepEqual(wideOf("300"), { width: 300, fold: false });
  assert.deepEqual(wideOf(wideText({ width: 260, fold: true })), { width: 260, fold: true });
  assert.deepEqual(["", undefined, "abc", "-5"].map((s) => wideOf(s).width), [USUAL, USUAL, USUAL, USUAL]);
  assert.equal(wideOf("9999").width, 400);
});
test("pulling the edge in folds the menu, and pulling it out opens it", () => {
  const was = { width: 300, fold: false };
  assert.deepEqual(pulled(90, was), { width: 300, fold: true });
  assert.deepEqual(pulled(170, was), { width: 208, fold: false });
  assert.deepEqual(pulled(900, { width: 300, fold: true }), { width: 400, fold: false });
});
