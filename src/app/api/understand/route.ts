import { z } from "zod";
import { Refusal } from "@/server/db";
import { body, open } from "@/server/http";
import { limit } from "@/server/limit";
import { rephrase } from "@/server/read";

const name = z.string().max(80), sent = z.object({ q: z.string().min(1).max(200), before: z.string().max(200).optional(), what: name, columns: z.array(name).max(40), measures: z.array(name).max(40) }), ok = limit(1500, 86_400_000);
/** Puts a question the written rules did not follow into words they do. It sees column names, never the rows. */
export const POST = open(async (r) => {
  const a = sent.safeParse(await body(r));
  if (!a.success) throw new Refusal("That question could not be read.");
  return { q: ok("everyone") ? await rephrase(a.data) : null };
});
