import { signedIn } from "@/server/http";

export const GET = signedIn(async (m, _r, id) => ({ photo: await m.billPhoto(id) }));
