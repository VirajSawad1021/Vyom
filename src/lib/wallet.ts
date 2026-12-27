import { addDays } from "./engine.ts";

/** Wallets and QR services whose statements Vyom opens. The colour only helps to tell them apart. */
export const WALLETS = [{ name: "eSewa", color: "#2f7d1f" }, { name: "Khalti", color: "#5c2d91" }, { name: "Fonepay", color: "#c0202c" }] as const;
export type Wallet = (typeof WALLETS)[number]["name"];

/** Eight weeks of a shop that doesn't exist, up to the given day, for trying the reader without a real statement. */
export function madeUp(wallet: Wallet, last: string): string {
  let seed = 7;
  const r = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }, two = (n: number) => String(n).padStart(2, "0"), rows = [`${wallet} Statement (made up)`, "Reference Code,Date Time,Description,Dr.,Cr.,Status"];
  let ref = 1000;
  const put = (day: string, hour: number, about: string, out: number, come: number, state = "COMPLETE") => rows.push([`SAMPLE${ref++}`, `${day} ${two(hour)}:${two(Math.floor(r() * 60))}:00`, about, out.toFixed(2), come.toFixed(2), state].join(","));
  for (let i = 55; i >= 0; i--) {
    const day = addDays(last, -i), week = new Date(`${day}T00:00:00Z`).getUTCDay(), n = [8, 9, 9, 10, 11, 16, 14][week] + Math.floor(r() * 3);
    for (let k = 0; k < n; k++) put(day, r() < 0.6 ? 17 + Math.floor(r() * 4) : 9 + Math.floor(r() * 8), "Payment received by QR", 0, Math.round((60 + r() ** 3 * 1400) / 10) * 10, r() < 0.03 ? "PENDING" : "COMPLETE");
    if (i % 7 === 3) put(day, 11, "Paid to supplier", 2500 + Math.round(r() * 20) * 100, 0);
    if (i % 14 === 5) put(day, 12, "Cashback", 0, 25);
  }
  return rows.join("\r\n");
}
