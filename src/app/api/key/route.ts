import { signedIn } from "@/server/http";

export const POST = signedIn(async (m) => ({ key: await m.makeKey() }));
export const DELETE = signedIn(async (m) => m.dropKey());
