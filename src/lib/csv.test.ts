import assert from "node:assert/strict";
import test from "node:test";
import { parseCsv, toCsv } from "./csv.ts";

test("parseCsv handles quoted commas, line breaks, and doubled quotes", () => {
  const input = 'Name,Note\n"Asha, R.","First line\nSecond ""quoted"" line"';
  assert.deepEqual(parseCsv(input), [
    ["Name", "Note"],
    ["Asha, R.", 'First line\nSecond "quoted" line'],
  ]);
});

test("parseCsv handles Windows line endings, trailing empty lines, and Excel BOM", () => {
  const input = "\uFEFFItem,Qty\r\nTea,2\r\nCoffee,3\r\n\r\n";
  assert.deepEqual(parseCsv(input), [
    ["Item", "Qty"],
    ["Tea", "2"],
    ["Coffee", "3"],
  ]);
});

test("toCsv quotes special characters and escapes doubled quotes", () => {
  const output = toCsv([
    ["Name", "Note"],
    ["Asha, R.", 'Said "hi"\nagain'],
  ]);
  assert.equal(output, 'Name,Note\r\n"Asha, R.","Said ""hi""\nagain"');
});

test("toCsv prefixes spreadsheet formula characters on strings with an apostrophe", () => {
  const output = toCsv([
    ["=SUM(A1:A2)", "+1+1", "-cmd", "@foo", -5],
  ]);
  assert.equal(output, "'=SUM(A1:A2),'+1+1,'-cmd,'@foo,-5");
});

test("toCsv and parseCsv round-trip a table unchanged", () => {
  const table = [
    ["Item", "Notes", "Amount"],
    ["Rice, 5kg", 'Pack of "2"\nbags', "500"],
    ["Sugar", "Regular", "120"],
  ];
  assert.deepEqual(parseCsv(toCsv(table)), table);
});
