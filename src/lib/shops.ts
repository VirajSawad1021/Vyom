import { sampleStore } from "./sample.ts";
import { readTable, type Table } from "./data.ts";
import { addDays } from "./engine.ts";
import { toCsv } from "./csv.ts";

/** Four made-up shops. Three are built with a few habits hidden in them, so there is something real for Vyom to find. */
export const SHOPS = [
  { id: "cafe", kind: "Café", name: "Lakeside Café" },
  { id: "grocery", kind: "Grocery", name: "Corner Grocery" },
  { id: "salon", kind: "Salon", name: "Mirror Salon" },
  { id: "clothes", kind: "Clothes shop", name: "Urban Threads" },
] as const;
export type ShopId = (typeof SHOPS)[number]["id"];

function dice(seed: number) {
  let s = seed;
  const next = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  return { next, pick: <T,>(l: readonly (readonly [T, number])[]): T => { let r = next() * l.reduce((a, [, w]) => a + w, 0); for (const [v, w] of l) if ((r -= w) < 0) return v; return l[0][0]; }, near: (n: number, by: number) => n * (1 + (next() * 2 - 1) * by) };
}
const FROM = "2026-11-23", DAYS = 42, sold = (d: string) => new Date(d).getUTCDay();
const at = (h: number, r: number) => `${String(h).padStart(2, "0")}:${String(Math.floor(r * 60)).padStart(2, "0")}`;

function cafe() {
  const { next, pick } = dice(11), rows: (string | number)[][] = [["Date", "Time", "Dish", "Sold through", "Sales", "Minutes to serve", "Outcome"]];
  const dishes = [["Momo", 260, 30], ["Thakali set", 480, 17], ["Chowmein", 220, 15], ["Coffee", 150, 20], ["Pizza", 650, 9], ["Lemon tea", 80, 12]] as const;
  for (let d = 0; d < DAYS; d++) {
    const day = addDays(FROM, d), busy = [5, 6].includes(sold(day)) ? 27 : 17;
    for (let i = 0; i < busy; i++) {
      const hour = pick([[9, 2], [11, 2], [12, 4], [13, 4], [15, 2], [17, 3], [18, 5], [19, 6], [20, 4]]), way = pick([["Table", 48], ["Takeaway", 20], ["Delivery app", hour >= 17 ? 42 : 18]]), dish = pick(dishes.map((x) => [x, hour < 12 && /Coffee|tea/.test(x[0]) ? x[2] * 3 : x[2]] as const));
      const late = way === "Delivery app" && hour >= 17, n = pick([[1, 6], [2, 3], [3, 1]]), end = next() < (late ? 0.27 : 0.045) ? "Cancelled" : next() < 0.02 ? "Sent back" : "Served";
      rows.push([day, at(hour, next()), dish[0], way, dish[1] * n, Math.round(8 + next() * 10 + (late ? 16 : 0) + (dish[0] === "Thakali set" ? 5 : 0)), end]);
    }
  }
  return rows;
}
function grocery() {
  const { next, pick, near } = dice(29), rows: (string | number)[][] = [["Bill no", "Date", "Time", "Item", "Category", "Customer", "Paid by", "Quantity", "Sales", "Profit"]];
  const items = [["Rice 5 kg", "Staples", 620, 0.16, 13], ["Lentils", "Staples", 190, 0.18, 12], ["Cooking oil", "Staples", 310, 0.13, 11], ["Milk", "Dairy", 60, 0.09, 17], ["Curd", "Dairy", 110, 0.14, 8], ["Noodles", "Snacks", 140, 0.24, 18], ["Biscuits", "Snacks", 90, 0.26, 14], ["Phone top-up", "Top-ups", 500, 0.03, 17], ["Soap", "Home care", 85, 0.22, 9], ["Detergent", "Home care", 240, 0.2, 7]] as const;
  const people = Array.from({ length: 64 }, (_, i) => [`House ${String(i + 1).padStart(2, "0")}`, i < 7 ? 13 : 1.4] as const);
  let bill = 4100;
  for (let d = 0; d < DAYS; d++) for (let i = 0, n = sold(addDays(FROM, d)) === 6 ? 34 : 21; i < n; i++) {
    const hour = pick([[7, 5], [8, 4], [10, 2], [12, 2], [14, 2], [17, 4], [18, 5], [19, 4]]), it = pick(items.map((x) => [x, x[1] === "Dairy" ? x[4] * (1.35 - (0.9 * d) / DAYS) * (hour < 11 ? 2 : 0.7) : x[4]] as const));
    const q = it[1] === "Top-ups" ? 1 : pick([[1, 6], [2, 3], [3, 1]]), amount = Math.round((it[2] * q) / 5) * 5, who = pick(people);
    rows.push([bill++, addDays(FROM, d), at(hour, next()), it[0], it[1], who, pick([["Cash", 46], ["QR", 38], ["Credit", 16]]), q, amount, Math.round(near(amount * it[3], 0.12))]);
  }
  return rows;
}
function salon() {
  const { next, pick } = dice(5), rows: (string | number)[][] = [["Date", "Time", "Service", "Stylist", "Booked by", "Booking value", "Outcome"]];
  const services = [["Haircut", 500, 40], ["Beard trim", 250, 22], ["Hair colour", 2400, 9], ["Facial", 1500, 12], ["Bridal make-up", 9000, 2], ["Hair wash", 300, 15]] as const;
  for (let d = 0; d < DAYS; d++) {
    const day = addDays(FROM, d), w = sold(day);
    if (w === 2) continue;
    for (let i = 0, n = w === 6 ? 26 : w === 5 ? 19 : 13; i < n; i++) {
      const hour = pick([[10, 3], [11, 4], [13, 3], [15, 4], [17, 5], [18, 4]]), by = pick([["Walk-in", 34], ["Phone", 30], ["Online", 36]]), s = pick(services.map((x) => [x, x[2]] as const));
      rows.push([day, at(hour, next()), s[0], pick([["Asha", 5], ["Bikram", 4], ["Nima", 3]]), by, s[1], by !== "Walk-in" && next() < (by === "Online" && hour < 12 ? 0.36 : 0.06) ? "No-show" : "Came"]);
    }
  }
  return rows;
}
function clothes() {
  const s = sampleStore(), by = new Map(s.products.map((p) => [p.sku, p])), end = { kept: "Stayed sold", returned: "Sent back", cancelled: "Cancelled", open: "Too early to say" };
  return [["Order id", "Date", "Product", "Sold through", "Earnings", "Outcome"], ...s.orders.map((o) => [o.orderId, o.date, by.get(o.sku)!.name, o.channel, o.status === "kept" ? by.get(o.sku)!.contribution! * o.units : 0, end[o.status]])];
}
const MAKE: Record<ShopId, () => (string | number)[][]> = { cafe, grocery, salon, clothes }, WHAT: Record<ShopId, string> = { cafe: "orders", grocery: "purchases", salon: "bookings", clothes: "orders" };
const ready = new Map<ShopId, Table>();
/** The samples go through the same reader as an uploaded file. */
export function shopTable(id: ShopId): Table {
  if (!ready.has(id)) ready.set(id, readTable(shopCsv(id), SHOPS.find((s) => s.id === id)!.name, { what: WHAT[id], currency: "Rs.", sample: true }));
  return ready.get(id)!;
}
export const shopCsv = (id: ShopId) => toCsv(MAKE[id]());
