import { signedIn } from "@/server/http";

/** The whole history, or that of one sale. It can only be read. */
export const GET = signedIn(async (m, r) => { const q = new URL(r.url).searchParams, before = q.get("before"); return m.history({ entry: q.get("entry") ?? undefined, before: before && /^\d{1,15}$/.test(before) ? Number(before) : undefined }); });
