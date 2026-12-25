import { personOf } from "@/lib/records";
import { body, signedIn } from "@/server/http";

export const GET = signedIn(async (m) => ({ people: await m.people() }));
export const POST = signedIn(async (m, r) => { const p = personOf(await body(r)); return { code: await m.askIn(p.name, p.role) }; });
export const DELETE = signedIn(async (m, r) => m.dropPerson(String((await body(r)).id ?? "")));
