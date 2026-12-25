import { body, signedIn } from "@/server/http";

export const GET = signedIn(async (m) => ({ files: (await m.home()).files }));
export const POST = signedIn(async (m, r) => m.addFile(await body(r)));
