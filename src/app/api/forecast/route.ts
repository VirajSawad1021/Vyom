import { z } from "zod";
import { ENOUGH, MOST } from "@/lib/ahead";
import { Refusal } from "@/server/db";
import { body, open } from "@/server/http";

const total = z.number().min(0).max(1e12), sent = z.object({ values: z.array(total).min(ENOUGH).max(MOST) });
const found = z.union([z.object({ way: z.literal("simple") }), z.object({ way: z.literal("trained"), miss: z.number(), simple: z.number(), repeat: z.number(), days: z.array(z.object({ value: total, low: total, high: z.number().min(0) })).length(7) })]);

// On Vercel the forecaster runs next to the app, in api/ahead.py. Elsewhere it is `npm run forecast`.
const home = process.env.VERCEL_PROJECT_PRODUCTION_URL, AT = process.env.FORECAST_URL || (home ? `https://${home}/api/ahead` : "http://127.0.0.1:8310");

/** Passes daily totals to the Python forecaster. When it is off or slow the answer is empty, and the simple forecast stays. */
export const POST = open(async (r) => {
  const ok = sent.safeParse(await body(r));
  if (!ok.success) throw new Refusal("Those daily totals could not be read.");
  try {
    const got = await fetch(AT, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(ok.data), signal: AbortSignal.timeout(25000), cache: "no-store" });
    return got.ok ? found.parse(await got.json()) : {};
  } catch { return {}; }
});
