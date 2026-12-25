import { photoOf } from "@/lib/bill";
import { actOf, RECORDS, salesOf, type State } from "@/lib/records";
import type { Mine } from "@/server/vault";
import { body, signedIn } from "@/server/http";

const today = () => new Date().toLocaleDateString("en-CA"), number = (s: string | null) => (s && /^\d{1,15}$/.test(s) ? Number(s) : undefined), STATES = ["todo", "waiting", "back", "approved", "removed"];
/** What the charts can read changes with every step, so each answer says how it stands now. */
const after = async <T>(m: Mine, entries: T) => ({ entries, counts: (await m.book({ state: "todo" })).counts, file: (await m.home()).files.find((f) => f.id === RECORDS) ?? null });

export const GET = signedIn(async (m, r) => { const q = new URL(r.url).searchParams, state = q.get("state") ?? ""; return m.book({ state: STATES.includes(state) ? (state as State) : undefined, before: number(q.get("before")) }); });
export const POST = signedIn(async (m, r) => { const b = await body(r); return after(m, await m.add(salesOf(b, today()), b.photo ? photoOf(b.photo) : null)); });
export const PATCH = signedIn(async (m, r) => after(m, await m.act(actOf(await body(r), today()))));
