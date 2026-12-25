import { body, signedIn } from "@/server/http";

export const GET = signedIn(async (m, _r, id) => m.file(id));
export const PATCH = signedIn(async (m, r, id) => { const b = await body(r); return b.restore ? m.restore(id) : m.rename(id, b.name); });
export const DELETE = signedIn(async (m, _r, id) => m.remove(id));
