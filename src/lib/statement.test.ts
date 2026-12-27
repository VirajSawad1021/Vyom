import assert from "node:assert/strict";
import test from "node:test";
import { measures, readTable } from "./data.ts";
import { SHOPS, shopCsv } from "./shops.ts";
import { readStatement } from "./statement.ts";

// Every statement here is made up, and so are the layouts: none was copied from a real one.
const WALLET = `eSewa Statement
Account,98XXXXXXXX
From,2026-12-01,To,2026-12-09

Reference Code,Date Time,Description,Dr.,Cr.,Status,Balance (NPR)
A1,2026-12-01 09:12:44,Payment from Sita Example,0.00,250.00,COMPLETE,1250.00
A2,2026-12-01 18:40:02,Payment from Ram Example,0.00,"1,200.00",COMPLETE,2450.00
A3,2026-12-02 10:00:00,Mobile topup,100.00,0.00,COMPLETE,2350.00
A4,2026-12-02 12:30:00,Load fund from bank,0.00,"5,000.00",COMPLETE,7350.00
A5,2026-12-03 13:05:00,Payment from Hari Example,0.00,80.00,PENDING,7350.00
A6,2026-12-04 19:20:00,Payment from Gita Example,0.00,80.00,COMPLETE,7430.00
A6,2026-12-04 19:20:00,Payment from Gita Example,0.00,80.00,COMPLETE,7430.00
A7,2026-12-05 11:20:00,Cashback,0.00,5.00,COMPLETE,7435.00
,,Total,100.00,"6,615.00",,
`;

test("a wallet statement becomes the payments that came in, and nothing about who paid", () => {
  const s = readStatement(WALLET, "statement")!;
  assert.equal(s.from, "eSewa");
  assert.deepEqual([s.count, s.total, s.first, s.last], [3, 1530, "2026-12-01", "2026-12-04"]);
  assert.deepEqual(s.left, { out: 1, failed: 1, moved: 2, twice: 1, unread: 0 });
  assert.doesNotMatch(s.csv, /Sita|Example|98XX|A1|1250/);
  const t = readTable(s.csv, "eSewa");
  assert.equal(t.currency, "Rs.");
  assert.equal(measures(t)[0].name, "Amount");
  assert.ok(t.columns.some((c) => c.name === "Time of day") && t.columns.some((c) => c.name === "Payment size"));
  assert.equal(readStatement(s.csv, "esewa-statement"), null, "the result is not read as a statement again");
});

test("a merchant report with one amount column is read by its name, status and type", () => {
  const rows = [1, 2, 3, 4, 5, 6].map((d) => `P${d},"Dec ${d}, 2026 2:0${d} PM",${d % 2 ? "First Bank" : "Second Bank"},NPR ${d}00.50,Success`);
  const s = readStatement(["PRN;Transaction Date;Issuer;Amount (NPR);Status".replaceAll(";", ","), ...rows, `P7,"Dec 7, 2026 1:00 PM",First Bank,NPR 900,Failed`].join("\n"), "Fonepay report")!;
  assert.deepEqual([s.from, s.count, s.total, s.left.failed], ["Fonepay", 6, 2103, 1]);
  assert.match(s.csv, /^Date,Time,Payment size,Paid with,Amount\r\n2026-12-01,14:01,Rs. 100 to 499,First Bank,Rs. 100.5/);
  const k = readStatement("Khalti\nTransaction ID,Date,Type,Amount\nx1,01/12/2026,Credit,+500\nx2,02/12/2026,Debit,300\nx3,13/12/2026,Credit,250 Cr\nx4,14/12/2026,Credit,-40", "s")!;
  assert.deepEqual([k.from, k.count, k.total, k.left.out], ["Khalti", 2, 750, 2]);
});

test("a statement with separate columns needs no name", () => {
  const s = readStatement("Txn Date\tParticulars\tWithdraw\tDeposit\tBalance\n2026-12-01\tQR settlement\t\t4,500.00\t9,000\n2026-12-02\tCheque\t2,000\t\t7,000\n2026-12-03\tQR settlement\t-\t3,100.00\t10,100", "december")!;
  assert.deepEqual([s.from, s.count, s.total, s.left.out], ["", 2, 7600, 1]);
});

test("an ordinary sales file is never taken for a statement", () => {
  for (const { id, name } of SHOPS) assert.equal(readStatement(shopCsv(id), name), null);
  assert.equal(readStatement("Date,Item,Amount,Paid by,Status\n2026-12-01,Tea,20,eSewa,Paid\n2026-12-02,Tea,20,Cash,Paid", "sales"), null);
  assert.equal(readStatement("Date,Customer,Amount,Status\n2026-12-01,A,20,Paid\n2026-12-02,B,20,Paid", "sales"), null);
  assert.equal(readStatement("Date,Product,Amount,Status\n2026-12-01,Tea,20,Paid\n2026-12-02,Tea,20,Paid", "esewa sales"), null);
});

test("what can't be used says why", () => {
  assert.throws(() => readStatement("Date,Debit,Credit\n2083-09-11,0,500\n2083-09-12,0,300", "esewa"), /Nepali \(BS\) dates/);
  assert.throws(() => readStatement("Date,Debit,Credit\n2026-12-01,500,0\n2026-12-02,300,0", "khalti"), /a Khalti statement, but Vyom found no payments/);
});
