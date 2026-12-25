import { cloudOn, googleOn } from "@/server/cloud";
import { open } from "@/server/http";

/** Whether signing in with Google is set up, so the button only shows when it works. */
export const GET = open(async () => ({ on: cloudOn() && (await googleOn()) }));
