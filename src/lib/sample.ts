import { addDays, type OrderLine, type Status, type Store } from "./engine.ts";

/** Urban Threads is made up. The counts are chosen so the arithmetic can be checked by hand. */
const COUNTS = [
  { sku: "JKT", kept: 24, returned: 6, cancelled: 10 },
  { sku: "JNS", kept: 27, returned: 1, cancelled: 2 },
  { sku: "TEE", kept: 30, returned: 2, cancelled: 4 },
];

function orders(): OrderLine[] {
  const rows: OrderLine[] = [];
  for (const c of COUNTS) {
    const total = c.kept + c.returned + c.cancelled;
    for (let i = 0; i < total; i++) {
      // 7 shares no factor with 40, 30 or 36 orders, so this spreads the outcomes over the two weeks.
      const at = (i * 7) % total;
      const status: Status = at < c.cancelled ? "cancelled" : at < c.cancelled + c.returned ? "returned" : "kept";
      rows.push({
        orderId: `${c.sku}-${String(i + 1).padStart(3, "0")}`, lineId: "1", sku: c.sku, units: 1, status,
        date: addDays("2026-12-08", Math.floor((i * 14) / total)),
        channel: status === "cancelled" || i % 3 ? "Cash on delivery" : "In store",
      });
    }
  }
  return rows;
}

export function sampleStore(): Store {
  const all = orders();
  const cod = (sku: string, skip: number) => all.filter((o) => o.sku === sku && o.status === "kept" && o.channel === "Cash on delivery").at(-1 - skip)!.orderId;
  return {
    shop: "Urban Threads", today: "2027-01-05", cash: 48000, reserve: 10000,
    bill: { name: "Supplier bill", amount: 20000, due: "2027-01-08" },
    products: [
      { sku: "JKT", name: "Jackets", supplier: "Himal Outerwear", cost: 1500, contribution: 800, stock: 14, pack: 2 },
      { sku: "JNS", name: "Jeans", supplier: "Bagmati Denim", cost: 1000, contribution: 700, stock: 17, pack: 2 },
      { sku: "TEE", name: "T-shirts", supplier: "Patan Knits", cost: 500, contribution: 250, stock: 6, pack: 6 },
    ],
    orders: all,
    // Net of the courier's fee: Rs. 2,400 a jacket, 1,800 a pair of jeans, 850 a T-shirt.
    payouts: [
      { id: "C-17", courier: "Valley Courier", due: "2027-01-07", received: 0, orders: [{ orderId: cod("JKT", 0), net: 2400 }, { orderId: cod("JNS", 0), net: 1800 }, { orderId: cod("JNS", 1), net: 1800 }] },
      { id: "C-14", courier: "Hilltop Express", due: "2027-01-02", received: 0, orders: [{ orderId: cod("JKT", 1), net: 2400 }, { orderId: cod("TEE", 0), net: 850 }] },
      { id: "C-12", courier: "Valley Courier", due: "2026-12-28", received: 3600, orders: [{ orderId: cod("JNS", 2), net: 1800 }, { orderId: cod("JNS", 3), net: 1800 }, { orderId: cod("TEE", 1), net: 850 }] },
    ],
    committed: {},
  };
}
