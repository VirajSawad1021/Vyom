/**
 * Reads sales the way people say or note them: "5 tea at 20, 2 momo 150 each". For shops without a till.
 * It only fills in the lines. A person checks them, and whatever was guessed is pointed out.
 */
export type Jotted = { item: string; units: string; each: string; way: string; doubt: string; /** The price of one, if the number said was for all of them. */ shared?: string };
export type Known = { item: string; each: number; way: string };

const SMALL = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"], TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
const isNumber = (w: string) => SMALL.includes(w) || TENS.indexOf(w) > 1 || w === "hundred" || w === "thousand";
/** "one hundred and fifty" becomes 150. Nepali and Hindi digits become 0 to 9. */
function digits(s: string) {
  const t = s.replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 0x966)).replace(/(\d),(?=\d{2,3}(\D|$))/g, "$1").replace(/\bhalf a dozen\b/g, "6").replace(/\b(?:an? |one )?dozen\b/g, "12").replace(/\btwenty-|\b(thir|for|fif|six|seven|eigh|nine)ty-/g, (m) => m.replace("-", " ")).split(/(\s+)/);
  const out: string[] = [];
  for (let i = 0; i < t.length; i++) {
    if (!isNumber(t[i])) { out.push(t[i]); continue; }
    let sum = 0, part = 0, j = i;
    for (; j < t.length; j += 2) {
      const w = t[j];
      if (w === "and" && isNumber(t[j + 2] ?? "") && (part >= 100 || sum)) continue;
      if (!isNumber(w)) break;
      const small = SMALL.indexOf(w), ten = TENS.indexOf(w);
      // "two five" is two numbers, not one.
      if (small >= 0 && (part % 10 || (small > 9 && part % 100) || (part % 100 >= 10 && part % 100 < 20))) break;
      if (ten > 1 && part % 100) break;
      if (small >= 0) part += small; else if (ten > 1) part += ten * 10; else if (w === "hundred") part = (part || 1) * 100; else { sum += (part || 1) * 1000; part = 0; }
    }
    out.push(String(sum + part)); i = j - 1;
    if (j < t.length) i = j - 2;
  }
  return out.join("");
}
const N = "(\\d+(?:\\.\\d+)?)", RS = "(?:rs\\.?|npr|inr|₹|रु\\.?)\\s*", EACH = "each|ea|per (?:piece|plate|cup|kg|one)|apiece|/-", ALL = "total|in total|altogether|in all", PER = "kgs?|kilos?|g|grams?|litres?|liters?|ltrs?|packets?|packs?|plates?|cups?|bottles?|pieces?|pcs|boxes|box|metres?|meters?";
const same = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim().split(" ").map((w) => (w.length > 3 ? w.replace(/(ss)$|(?<=s|x|ch|sh)es$|s$/, "$1") : w)).join(" ");

/** One sale out of a few words, or null when there is nothing to sell in them. */
function one(said: string, known: Known[]): Jotted | null {
  let s = said.toLowerCase().replace(/\s+/g, " ").trim().replace(/^(?:and|then|also|today|yesterday|we|i|sold|have|has|just|\s|[-*•.])+(?=\s|\d)/, "").replace(/[.!]+$/, "").trim(), way = "";
  for (const w of new Set([...known.map((k) => k.way).filter(Boolean), "Online", "Phone", "Delivery", "Counter"])) { const l = w.toLowerCase(), m = s.match(new RegExp(`\\s(?:by|through|via|on|at the|from the|over the)?\\s*${l.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`)); if (m) { way = w; s = s.slice(0, m.index).trim(); break; } }
  let price: number | null = null, how: "each" | "all" | "" = "", units: number | null = null, m: RegExpMatchArray | null;
  if ((m = s.match(new RegExp(`(?:^|\\s)(?:(at|@|for|=|-|:|x|×|\\*)\\s*)?(${RS})?${N}\\s*(?:rupees|rs\\.?|rupaiya|npr)?\\s*(${EACH}|${ALL})?$`))) && m.index! > 0) {
    price = Number(m[3]); s = s.slice(0, m.index).trim();
    how = m[4] ? (new RegExp(`^(?:${ALL})$`).test(m[4]) ? "all" : "each") : /^(at|@|x|×|\*)$/.test(m[1] ?? "") ? "each" : m[1] === "for" || m[1] === "=" ? "all" : "";
  }
  if ((m = s.match(new RegExp(`^${N}\\s*(?:x|×|\\*)?\\s*(?=\\D)`)))) { units = Number(m[1]); s = s.slice(m[0].length); }
  else if ((m = s.match(new RegExp(`\\s(?:x|×|\\*|-)?\\s*${N}\\s*(${PER})?$`))) && m.index! > 0) { units = Number(m[1]); s = `${m[2] ?? ""} ${s.slice(0, m.index)}`.trim(); }
  else if ((m = s.match(/^(?:an?)\s+/))) { units = 1; s = s.slice(m[0].length); }
  // "2 kg of rice" and "2 plates of momo".
  const per = s.match(new RegExp(`^(${PER})\\b\\s*(?:of\\s+)?(?=\\S)`));
  if (per) s = s.slice(per[0].length);
  s = s.replace(/^of\s+/, "").replace(/[\s:=@x*-]+$/, (t) => (t === "x" ? t : "")).trim();
  if (!/\p{L}/u.test(s)) return null;
  const had = known.find((k) => same(k.item) === same(s)), weight = per && /^(kg|kilo|g$|gram|lit|ltr|met)/.test(per[1]) ? per[1].replace(/^kilos?$|^kgs$/, "kg") : "";
  const item = had?.item ?? `${s[0].toUpperCase()}${s.slice(1)}${weight ? ` (${weight})` : ""}`.slice(0, 80), doubt: string[] = [];
  // Ordinary talk has no number in it, and names nothing that was sold before.
  if (units === null && price === null && !had) return null;
  // With one number and no "at", a name sold before settles what it means.
  if (units !== null && price === null && !new RegExp(`^${N}`).test(said.trim()) && had && units === had.each) { price = units; units = null; }
  if (units === null) { units = 1; if (price === null) doubt.push("How many? This is set to one."); }
  let each = price, shared: string | undefined;
  if (price === null) { each = had?.each ?? null; doubt.push(each === null ? "What did one cost?" : `The price is from last time.`); }
  else if (units !== 1 && how !== "each") {
    if (had && how === "" && had.each === price) each = price;
    else if (how === "all" || (had && Math.abs(had.each * units - price) < 0.5)) each = price / units;
    else { doubt.push(`Is ${price} for one, or for all ${units}? It is taken as one.`); if (Number.isInteger(price / units)) shared = String(price / units); }
  }
  if (each !== null && !Number.isInteger(each)) { doubt.push(`${price} for ${units} is ${Math.round(each * 100) / 100} each. Use whole rupees.`); each = null; }
  return { item, units: String(units), each: each === null ? "" : String(each), way: way || had?.way || "", doubt: doubt.join(" "), ...(shared ? { shared } : {}) };
}

export function jot(said: string, known: Known[] = []): Jotted[] {
  // A comma, a new line, or an "and" with a number after it starts the next sale.
  return digits(said.toLowerCase()).split(/\n|;|,\s+|,(?=\D)|\bthen\b|\s+(?:and|plus|&)\s+(?=(?:an? )?\d|an?\s)|(?<!\brs)\.\s+(?=\d|an?\s)/).map((x) => one(x, known)).filter((x): x is Jotted => !!x).slice(0, 60);
}
