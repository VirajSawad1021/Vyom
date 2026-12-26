import type { Span } from "./board.ts";
import { addDays, daysBetween } from "./engine.ts";

/** Days named in a question: "in November", "last week", "on 5 December". `rest` is the question without them. */
export type When = { spans: Span[]; rest: string };

const NAMES = ["jan(?:uary)?", "feb(?:ruary)?", "mar(?:ch)?", "apr(?:il)?", "may", "june?", "july?", "aug(?:ust)?", "sept?(?:ember)?", "oct(?:ober)?", "nov(?:ember)?", "dec(?:ember)?"];
const M = `(${NAMES.join("|")})`, D = "(\\d{1,2})(?:st|nd|rd|th)?", Y = "(?:,? (20\\d\\d))?";
const two = (n: number) => String(n).padStart(2, "0"), first = (y: number, m: number) => `${m < 1 ? y - 1 : y}-${two(m < 1 ? m + 12 : m)}-01`;
const end = (from: string) => { const [y, m] = from.split("-").map(Number); return addDays(m === 12 ? `${y + 1}-01-01` : `${y}-${two(m + 1)}-01`, -1); };
const monday = (d: string) => addDays(d, -((new Date(d).getUTCDay() + 6) % 7));

/**
 * Months and days without a year are the latest ones the sales reach. "This" and "last" count from today, or from the
 * last day of the sales when those are more than a week old.
 */
export function when(q: string, whole: Span, today: string): When | null {
  const old = daysBetween(whole.to, today), now = old >= 0 && old <= 7 ? today : whole.to, [y, m] = now.split("-").map(Number), spans: (Span & { at: number })[] = [];
  const month = (s: string) => NAMES.findIndex((n) => new RegExp(`^${n}$`, "i").test(s)) + 1;
  const year = (n: number, given?: string) => (given ? Number(given) : Number(whole.to.slice(0, 4)) - (`${whole.to.slice(0, 4)}-${two(n)}` > whole.to.slice(0, 7) ? 1 : 0));
  let rest = q;
  const take = (x: string, make: (...g: string[]) => Span | null) => { rest = rest.replace(new RegExp(`\\b${x}\\b`, "gi"), (all: string, ...g) => { const s = make(...(g as string[])); if (!s) return all; spans.push({ ...s, at: q.toLowerCase().indexOf(all.trim().toLowerCase()) }); return " "; }); };
  const day = (d: string, name: string, given?: string): Span | null => { const n = month(name), s = `${year(n, given)}-${two(n)}-${two(Number(d))}`; return Number(d) >= 1 && s <= end(`${s.slice(0, 8)}01`) ? { from: s, to: s } : null; };
  take("(20\\d\\d-\\d\\d-\\d\\d)", (s) => (Number.isNaN(Date.parse(s)) ? null : { from: s, to: s }));
  take(`${D} (?:of )?${M}${Y}`, (d, n, g) => day(d, n, g));
  take(`${M} ${D}${Y}(?!\\d)`, (n, d, g) => day(d, n, g));
  take(`(since |in |for |during |of |and |vs |to |from |between |last )?${M}${Y}`, (lead, name, given) => {
    // "May" and "march" are also ordinary words.
    if (/^(may|march|mar)$/i.test(name) && !lead && !given && q.trim().split(/\s+/).length > 2) return null;
    const n = month(name), from = first(year(n, given), n);
    return { from, to: /since/i.test(lead ?? "") ? now : end(from) };
  });
  take("(?:in |the )*(?:last|past|previous) (\\d{1,3}) (day|week|month)s?", (n, unit) => ({ from: addDays(now, 1 - Number(n) * (/day/i.test(unit) ? 1 : /week/i.test(unit) ? 7 : 30)), to: now }));
  take("(?:in |the )*(this|last|past|previous) (week|month|year)", (which, unit) => {
    const now_ = /this/i.test(which), u = unit.toLowerCase();
    const from = u === "week" ? addDays(monday(now), now_ ? 0 : -7) : u === "month" ? first(y, now_ ? m : m - 1) : `${now_ ? y : y - 1}-01-01`;
    return { from, to: now_ ? now : u === "week" ? addDays(from, 6) : u === "month" ? end(from) : `${y - 1}-12-31` };
  });
  take("today", () => ({ from: now, to: now }));
  take("yesterday", () => ({ from: addDays(now, -1), to: addDays(now, -1) }));
  take("(?:in |during |for )(20\\d\\d)", (n) => ({ from: `${n}-01-01`, to: `${n}-12-31` }));
  if (!spans.length) return null;
  const list = spans.sort((a, b) => a.at - b.at).map(({ from, to }) => ({ from, to }));
  // "From October to November" is one stretch. "October and November" is two to compare.
  const joined = list.length === 2 && /\bfrom\b|\bbetween\b/i.test(q) && !/compar|differen/i.test(q) && list[0].from <= list[1].to;
  return { spans: joined ? [{ from: list[0].from, to: list[1].to }] : list, rest: rest.replace(/\s+/g, " ").trim() };
}
