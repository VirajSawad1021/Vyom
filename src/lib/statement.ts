import { toCsv } from "./csv.ts";
import { cellsOf, dates, number } from "./data.ts";

/**
 * Reads a statement from a wallet, a QR service or a bank as payments received. Each service names its columns its own way
 * and changes them, so nothing here depends on one layout: it goes by what the headings mean. Names, phone numbers,
 * references and balances are never passed on.
 */
export type Statement = {
  /** Whose statement it is, or empty if the file doesn't say. */ from: string;
  /** The payments, as a table Vyom can read. */ csv: string;
  count: number; total: number; first: string; last: string;
  /** Rows that are not counted, and why. */ left: { out: number; failed: number; moved: number; twice: number; unread: number };
};

const BRANDS: [RegExp, string][] = [[/e-?sewa/i, "eSewa"], [/khalti/i, "Khalti"], [/fone ?pay/i, "Fonepay"], [/ime ?pay/i, "IME Pay"], [/connect ?ips/i, "connectIPS"], [/nepal ?pay/i, "NepalPay"]];
const UNIT = "( amount| amt| npr| nrs| rs)*$";
const IN = new RegExp(`^(amount |amt )?(credit|credited|cr|money in|cash in|deposits?|received)${UNIT}`), OUT = new RegExp(`^(amount |amt )?(debit|debited|dr|money out|cash out|withdrawals?|withdrawn|withdraw|paid out)${UNIT}`);
const AMOUNT = /^(total |transaction |txn |paid |payment )?(amount|amt)( npr| nrs| rs)*$/, WHEN = /\bdate\b|\bdate ?time\b|^time ?stamp$|^created (at|on)$|^transacted (at|on)$/, CLOCK = /^(transaction |txn )?time$/;
const STATE = /\bstatus$|^state$/, WAY = /^(type|cr dr|dr cr|(transaction|txn|entry) type)$/, REF = /\b(reference|ref|prn|rrn|trace|utr)\b|^(transaction|txn|tran)( id| no| number| code)?$/;
const ABOUT = /description|remark|particular|narration|purpose|detail|service|title|type/, WITH = /^(issuer|issuer name|issuer bank|issuing bank|bank|bank name|payer bank|payment (method|mode|channel)|channel|wallet|instrument)$/, PLACE = /^(terminal|terminal name|terminal id|outlet|outlet name|branch|branch name|store|store name|counter)$/;
const ITEM = /^(item|product|dish|menu|sku|qty|quantity)( name)?s?$/;
const FAILED = /fail|pending|cancel|reject|declin|revers|refund|expir|processing|initiat|incomplete|unsuccess|not complete/i;
/** Money that came in without anything being sold: the owner's own top-ups, and what the service gives back. */
const MOVED = /\b(load|loaded|cash ?back|refund(ed)?|revers(al|ed)|bonus|reward|interest|opening balance|self transfer|own account)\b/i;
const SIZES: [number, string][] = [[100, "Under Rs. 100"], [500, "Rs. 100 to 499"], [1000, "Rs. 500 to 999"], [5000, "Rs. 1,000 to 4,999"], [Infinity, "Rs. 5,000 or more"]];

/** "Cr. (NPR)" and "Cr/Dr" become "cr npr" and "cr dr". */
const word = (s: string) => s.replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase().replace(/[^a-z]+/g, " ").trim();
const money = (s: string) => number(s.replace(/^\+\s*/, "").replace(/\s*\b(cr|dr)\b\.?$/i, "").trim());
/** 14:05, from "14:05:11", "2:05 PM" or a cell that has the date in it too. */
const clock = (s: string) => { const m = s.match(/(\d{1,2}):(\d{2})(?::\d{2}(?:\.\d+)?)?\s*([ap]\.?m)?/i); if (!m) return ""; const h = m[3] ? (Number(m[1]) % 12) + (/^p/i.test(m[3]) ? 12 : 0) : Number(m[1]); return h < 24 ? `${String(h).padStart(2, "0")}:${m[2]}` : ""; };

/** Null when the file is not a statement. Throws when it is one that can't be used. */
export function readStatement(text: string, name: string): Statement | null {
  const rows = cellsOf(text), find = (r: string[], like: RegExp) => r.findIndex((h) => like.test(word(h)));
  // Above the headings a statement has the account's name, the dates asked for and sometimes a summary.
  const at = rows.slice(0, 40).findIndex((r) => find(r, WHEN) >= 0 && (find(r, AMOUNT) >= 0 || (find(r, IN) >= 0 && find(r, OUT) >= 0)));
  if (at < 0) return null;
  const head = rows[at], body = rows.slice(at + 1), when = find(head, WHEN), credit = find(head, IN), debit = find(head, OUT), both = credit >= 0 && debit >= 0;
  const amount = find(head, AMOUNT), state = find(head, STATE), way = find(head, WAY), ref = find(head, REF), about = head.flatMap((h, i) => (ABOUT.test(word(h)) ? [i] : []));
  // The rows themselves are not searched for a name: a till's own file may well say "eSewa" beside each sale.
  const told = [name, ...rows.slice(0, at + 1).flat()].join(" "), from = BRANDS.find(([like]) => like.test(told))?.[1] ?? "";
  if (find(head, ITEM) >= 0 || (!both && !(from && (state >= 0 || way >= 0 || ref >= 0)))) return null;

  const what = from ? `This looks like ${/^[aeiou]/i.test(from) ? "an" : "a"} ${from} statement` : "This looks like a payment statement";
  const days = dates(body.map((r) => r[when] ?? ""));
  // A Nepali year such as 2083 would otherwise be read as a day far in the future.
  if (days.some((d) => d && Number(d.slice(0, 4)) >= 2070)) throw new Error(`${what} with Nepali (BS) dates, which Vyom can't read yet. Download it with English (AD) dates and try again.`);

  const time = find(head, CLOCK), paid = find(head, WITH), place = find(head, PLACE), seen = new Set<string>(), left: Statement["left"] = { out: 0, failed: 0, moved: 0, twice: 0, unread: 0 };
  const got: { day: string; time: string; paid: string; place: string; value: number }[] = [];
  body.forEach((r, i) => {
    const cell = (n: number) => (n >= 0 ? (r[n] ?? "") : ""), day = days[i];
    const raw = both ? cell(credit) : cell(amount), came = money(raw), went = both ? money(cell(debit)) : null, side = way >= 0 ? word(cell(way)) : "";
    // Totals, notes and the lines between pages have no date.
    if (!cell(when) || (came === null && went === null && !raw)) return;
    if (!day) return void (/\d/.test(cell(when)) && left.unread++);
    if (FAILED.test(cell(state))) return void left.failed++;
    if (both ? !came && !!went : (came ?? 0) < 0 || /\bdr\b\.?$/i.test(raw) || /^(dr|debit|debited|out|sent|send|withdraw|withdrawal|payment sent|money out)\b/.test(side)) return void left.out++;
    if (came === null) return void left.unread++;
    if (came <= 0) return;
    if (about.some((n) => MOVED.test(cell(n)))) return void left.moved++;
    const hour = clock(cell(time)) || clock(cell(when).slice(6)), key = cell(ref) && `${cell(ref)} ${day} ${hour} ${came}`;
    if (key && seen.has(key)) return void left.twice++;
    seen.add(key);
    got.push({ day, time: hour, paid: cell(paid), place: cell(place), value: came });
  });
  if (!got.length) throw new Error(`${what}, but Vyom found no payments received in it.`);
  got.sort((a, b) => (a.day + a.time < b.day + b.time ? -1 : a.day + a.time > b.day + b.time ? 1 : 0));

  // A column is only worth having if it can group the payments. One that differs on every row may be a customer.
  const useful = (k: "paid" | "place") => { const n = new Set(got.map((g) => g[k]).filter(Boolean)).size; return n > 1 && n <= Math.min(40, got.length / 2); };
  const timed = got.filter((g) => g.time).length >= got.length * 0.9, ways = useful("paid"), places = useful("place");
  const csv = toCsv([
    ["Date", ...(timed ? ["Time"] : []), "Payment size", ...(ways ? ["Paid with"] : []), ...(places ? ["Counter"] : []), "Amount"],
    ...got.map((g) => [g.day, ...(timed ? [g.time] : []), SIZES.find(([under]) => g.value < under)![1], ...(ways ? [g.paid] : []), ...(places ? [g.place] : []), `Rs. ${g.value}`]),
  ]);
  return { from, csv, count: got.length, total: Math.round(got.reduce((s, g) => s + g.value, 0) * 100) / 100, first: got[0].day, last: got.at(-1)!.day, left };
}
