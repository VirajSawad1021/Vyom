import { body, signedIn } from "@/server/http";

export const PUT = signedIn(async (m, r) => m.savePlan(await body(r)));
