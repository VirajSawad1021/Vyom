import { decide } from "@/lib/engine";
import { lower } from "@/lib/say";
import { sampleStore } from "@/lib/sample";
import { breakDown, clues, listed } from "@/lib/tools";

/** The page tells the sample shop's real numbers, from the same calculation as the app. */
export const STORE = sampleStore();
export const NOW = decide(STORE, { payoutOn: null, cancelled: {} });
export const LIST = NOW.lines.filter((l) => l.add);
export const BUY = listed(LIST.map((l) => `${l.add} ${lower(l.product.name)}`));
export const PRODUCTS = breakDown(STORE, "product").data;
export const CHANNELS = breakDown(STORE, "channel").data;
export const CLUE = clues(STORE).data[0];
