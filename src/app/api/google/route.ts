import { googleStart } from "@/server/http";

/** Sends someone to Google to sign in. */
export const GET = (r: Request) => googleStart(r);
