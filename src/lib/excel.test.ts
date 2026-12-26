import assert from "node:assert/strict";
import test from "node:test";
import { deflateRawSync } from "node:zlib";
import { readTable } from "./data.ts";
import { readExcel } from "./excel.ts";

/** Just enough of a zip for the reader: sizes and places, without checksums. */
function zip(files: Record<string, string>) {
  const parts: Buffer[] = [], list: Buffer[] = []; let at = 0;
  for (const [name, text] of Object.entries(files)) {
    const data = deflateRawSync(text), head = Buffer.alloc(30), entry = Buffer.alloc(46);
    head.writeUInt32LE(0x04034b50); head.writeUInt16LE(8, 8); head.writeUInt16LE(name.length, 26);
    entry.writeUInt32LE(0x02014b50); entry.writeUInt16LE(8, 10); entry.writeUInt32LE(data.length, 20); entry.writeUInt16LE(name.length, 28); entry.writeUInt32LE(at, 42);
    parts.push(head, Buffer.from(name), data); list.push(entry, Buffer.from(name)); at += 30 + name.length + data.length;
  }
  const end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50); end.writeUInt16LE(Object.keys(files).length, 10); end.writeUInt32LE(at, 16);
  const all = Buffer.concat([...parts, ...list, end]);
  return all.buffer.slice(all.byteOffset, all.byteOffset + all.length) as ArrayBuffer;
}
const book = (rows: string, more = "") => zip({
  "xl/workbook.xml": `<workbook><workbookPr/><sheets><sheet name="Lists" sheetId="1" state="hidden" r:id="rId2"/><sheet name="Sales" sheetId="2" r:id="rId1"/></sheets></workbook>`,
  "xl/_rels/workbook.xml.rels": `<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/><Relationship Target="/xl/worksheets/sheet2.xml" Id="rId2"/></Relationships>`,
  "xl/sharedStrings.xml": `<sst><si><t>Date</t></si><si><t>Item</t></si><si><r><t xml:space="preserve">Tea &amp; </t></r><r><t>toast</t></r></si><si><t>Total</t></si></sst>`,
  "xl/styles.xml": `<styleSheet><numFmts><numFmt numFmtId="164" formatCode="dd/mm/yyyy\\ hh:mm"/><numFmt numFmtId="165" formatCode="&quot;Paid&quot;\\ #,##0"/></numFmts><cellStyleXfs><xf numFmtId="14"/></cellStyleXfs><cellXfs><xf numFmtId="0"/><xf numFmtId="164"/><xf numFmtId="165"/></cellXfs></styleSheet>`,
  "xl/worksheets/sheet1.xml": `<worksheet><sheetData>${rows}</sheetData></worksheet>`,
  "xl/worksheets/sheet2.xml": `<worksheet><sheetData>${`<row><c><v>1</v></c><c><v>1</v></c></row>`.repeat(30)}</sheetData></worksheet>`,
  ...(more ? { "xl/media/image1.xml": more } : {}),
});
const HEAD = `<row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c><c r="D1" t="s"><v>3</v></c></row>`;

test("words, dates and money come out of an Excel file as they look", async () => {
  const csv = await readExcel(book(`${HEAD}<row r="2"><c r="A2" s="1"><v>46300.4375</v></c><c r="B2" t="s"><v>2</v></c><c r="C2"/><c r="D2" s="2"><v>1250.5</v></c></row><row r="3"><c r="A3" s="1"><v>46301</v></c><c r="B3" t="inlineStr"><is><t>Bun</t></is></c><c r="D3" t="str"><f>1+1</f><v>2</v></c></row>`));
  assert.equal(csv, "Date,Item,,Total\r\n2026-10-05 10:30,Tea & toast,,1250.5\r\n2026-10-06,Bun,,2");
});
test("a title above the headings and a total below the sales are left out", () => {
  const sales = Array.from({ length: 12 }, (_, i) => `2026-10-${String(i + 1).padStart(2, "0")},${i % 2 ? "Tea" : "Bun"},${i + 10}`).join("\n");
  const t = readTable(`Himal Store\nSales report,1 Oct to 12 Oct\n\nDate,Item,Amount\n${sales}\nGrand total,,186\n`, "till");
  assert.deepEqual(t.columns.filter((c) => !c.made).map((c) => c.name), ["Date", "Item", "Amount"]);
  assert.equal(t.rows.length, 12);
  // An item that is called Total is still a sale.
  assert.equal(readTable(`Date,Item,Amount\n${sales}\n2026-10-13,Total,5\n`, "x").rows.length, 13);
});
test("a running bill number is not an amount", () => {
  const t = readTable("Bill,Item,Qty\n" + Array.from({ length: 40 }, (_, i) => `${900 + Math.floor(i / 2)},${i % 3 ? "Tea" : "Bun"},${(i % 4) + 1}`).join("\n"), "x");
  assert.deepEqual([t.left, t.columns.map((c) => c.name)], [["Bill"], ["Item", "Qty"]]);
});
test("anything else says what to do", async () => {
  await assert.rejects(readExcel(new TextEncoder().encode("not a zip at all, just words").buffer as ArrayBuffer), /Save as/);
  await assert.rejects(readExcel(new Uint8Array([0xd0, 0xcf, 0x11, 0xe0]).buffer), /older or password-protected/);
  await assert.rejects(readExcel(book("")), /no rows/);
});
