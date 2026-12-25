import { photoOf } from "@/lib/bill";
import { Not, seenAs } from "@/lib/records";
import { body, signedIn } from "@/server/http";
import { limit } from "@/server/limit";
import { readBill } from "@/server/read";

const ok = limit(60, 3_600_000);
/** Reads a bill photo into lines. Nothing is kept here: the photo is saved with the sales once someone has checked them. */
export const POST = signedIn(async (m, r) => {
  const photo = photoOf((await body(r)).photo), no = await m.billSeen(photo);
  if (no) throw new Not(seenAs(no), 409);
  if (!ok((await m.home()).user.id)) throw new Not("That is a lot of photos in one hour. Type this one in, or try again later.", 429);
  return readBill(photo, new Date().toLocaleDateString("en-CA"));
});
