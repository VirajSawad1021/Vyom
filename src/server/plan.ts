import { z } from "zod";

/** What a saved cash plan may hold. Anything else is refused, so a broken plan can never reach the calculation. */
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((d) => !Number.isNaN(Date.parse(d))), rupees = z.number().int().min(0).max(99_999_999), word = z.string().max(80), known = rupees.nullable();
export const planShape = z.object({
  shop: word, today: day, cash: rupees, reserve: rupees,
  bill: z.object({ name: word, amount: rupees, due: day }),
  products: z.array(z.object({ sku: word.min(1), name: word, supplier: word, cost: known, contribution: known, stock: known, pack: z.number().int().min(1).max(100_000) })).max(500),
  orders: z.array(z.object({ orderId: word, lineId: word, date: day, sku: word, channel: word, units: z.number().int().min(1).max(100_000), status: z.enum(["kept", "cancelled", "returned", "open"]) })).max(50_000),
  payouts: z.array(z.object({ id: word, courier: word, due: day, received: rupees, orders: z.array(z.object({ orderId: word, net: rupees })).max(5000) })).max(2000),
  committed: z.record(word, z.number().int().min(0).max(1_000_000)),
});
