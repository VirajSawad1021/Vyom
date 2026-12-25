import { body, open, signIn, signOut } from "@/server/http";

export const POST = open(async (r) => signIn(await body(r)));
export const DELETE = open(async () => signOut());
