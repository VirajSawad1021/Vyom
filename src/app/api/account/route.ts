import { body, open, signedIn, signOut, signUp } from "@/server/http";

export const GET = signedIn(async (m) => m.home());
export const POST = open(async (r) => signUp(r, await body(r)));
export const DELETE = signedIn(async (m, r) => { await m.leave((await body(r)).password); await signOut(); });
