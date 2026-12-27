import { z } from "zod";
import { Refusal } from "@/server/db";
import { body, open } from "@/server/http";
import { limit } from "@/server/limit";
import { fromNepali, toNepali } from "@/server/read";

const name = z.string().max(80), ok = limit(3000, 86_400_000);
const sent = z.union([z.object({ say: z.string().min(1).max(1500) }), z.object({ q: z.string().min(1).max(200), before: z.string().max(200).optional(), what: name, columns: z.array(name).max(40), measures: z.array(name).max(40) })]);
/** Nepali in and out: a question becomes one the written rules follow, and their answer is translated without its figures. */
export const POST = open(async (r) => {
  const a = sent.safeParse(await body(r));
  if (!a.success) throw new Refusal("That could not be read.");
  return { text: !ok("everyone") ? null : "say" in a.data ? await toNepali(a.data.say) : await fromNepali(a.data) };
});
