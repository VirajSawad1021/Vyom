import { googleBack } from "@/server/http";

/** Google sends them back here with a code that works once. */
export const GET = (r: Request) => googleBack(r);
