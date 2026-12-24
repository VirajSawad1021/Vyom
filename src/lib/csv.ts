import type { OrderLine, Product, Status, Store } from "./engine.ts";

export function parseCsv(text: string, sep = ","): string[][] {
  const rows: string[][] = [[""]];
  let quoted = false;
  const src = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < src.length; i++) {
    const ch = src[i], row = rows[rows.length - 1];
    if (quoted) {
      if (ch !== '"') row[row.length - 1] += ch;
      else if (src[i + 1] === '"') { row[row.length - 1] += '"'; i++; }
      else quoted = false;
    } else if (ch === '"') quoted = true;
    else if (ch === sep) row.push("");
    else if (ch === "\n") rows.push([""]);
    else if (ch !== "\r") row[row.length - 1] += ch;
  }
  return rows.map((r) => r.map((c) => c.trim())).filter((r) => r.some(Boolean));
}

/** Quotes what needs it, and stops a spreadsheet from running a name as a formula. */
export const toCsv = (rows: (string | number)[][]) =>
  rows.map((r) => r.map((c) => {
    const s = typeof c === "string" && /^[=+\-@\t]/.test(c) ? `'${c}` : String(c);
    return /[",\r\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
  }).join(",")).join("\r\n");

export const COLUMNS = ["order_id", "line_id", "date", "sku", "channel", "units", "status"];
const STATUSES: Status[] = ["kept", "cancelled", "returned", "open"];
const realDate = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d)) && new Date(d).toISOString().startsWith(d);

export type Imported = { added: number; updated: number; same: number; rejected: { row: number; why: string }[]; newProducts: string[] };

/** One order line is one order_id plus line_id, so the same file twice changes nothing. */
export function importOrders(store: Store, text: string): { store: Store; report: Imported } {
  const [head, ...rows] = parseCsv(text);
  const names = (head ?? []).map((h) => h.toLowerCase());
  const lacking = COLUMNS.filter((c) => !names.includes(c));
  if (lacking.length) throw new Error(`This file has no ${lacking.join(", ")} column. It needs ${COLUMNS.join(", ")}.`);
  if (!rows.length) throw new Error("This file has headings but no orders.");
  const key = (o: OrderLine) => `${o.orderId}\u0000${o.lineId}`;
  const lines = new Map(store.orders.map((o) => [key(o), o]));
  const products = new Map(store.products.map((p) => [p.sku, p]));
  const report: Imported = { added: 0, updated: 0, same: 0, rejected: [], newProducts: [] };
  rows.forEach((r, i) => {
    const get = (c: string) => r[names.indexOf(c)] ?? "";
    const line: OrderLine = { orderId: get("order_id"), lineId: get("line_id") || "1", date: get("date"), sku: get("sku"), channel: get("channel"), units: Number(get("units")), status: get("status").toLowerCase() as Status };
    const why = !line.orderId ? "no order_id" : !line.sku ? "no sku" : !realDate(line.date) ? "date is not YYYY-MM-DD" : !get("units") || !Number.isInteger(line.units) || line.units < 1 ? "units is not a whole number above 0" : !STATUSES.includes(line.status) ? `status is not ${STATUSES.join(", ")}` : "";
    if (why) return void report.rejected.push({ row: i + 2, why });
    const old = lines.get(key(line));
    if (!old) report.added++;
    else if ((Object.keys(line) as (keyof OrderLine)[]).every((k) => old[k] === line[k])) report.same++;
    else report.updated++;
    lines.set(key(line), line);
    if (!products.has(line.sku)) {
      products.set(line.sku, { sku: line.sku, name: line.sku, supplier: "", cost: null, contribution: null, stock: null, pack: 1 } satisfies Product);
      report.newProducts.push(line.sku);
    }
  });
  return { store: { ...store, orders: [...lines.values()], products: [...products.values()] }, report };
}
export const ordersCsv = (orders: OrderLine[]) => toCsv([COLUMNS, ...orders.map((o) => [o.orderId, o.lineId, o.date, o.sku, o.channel, o.units, o.status])]);
