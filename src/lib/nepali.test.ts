import assert from "node:assert/strict";
import test from "node:test";
import { hide, nepali, unhide } from "./nepali.ts";
import { askData } from "./ask.ts";
import { shopTable } from "./shops.ts";
import { spoken } from "./spoken.ts";

test("a translator sees no figures, and they come back as they were", () => {
  const { text, kept } = hide("Momo: Rs. 88,660 for sales, 27% of 1,204. It fell −4%, by −Rs. 300.");
  assert.equal(text, "Momo: {1} for sales, {2} of {3}. It fell {4}, by {5}.");
  assert.deepEqual(kept, ["Rs. 88,660", "27%", "1,204", "−4%", "−Rs. 300"]);
  assert.equal(unhide("Momo को बिक्री {1}, {3} को {2}। {4} घट्यो, {5}।", kept), "Momo को बिक्री रु. 88,660, 1,204 को 27%। −4% घट्यो, −रु. 300।");
});
test("a translation that loses, repeats or invents a figure is not used", () => {
  const kept = ["Rs. 100", "5%"];
  for (const bad of ["बिक्री {1}", "बिक्री {1} {1} {2}", "बिक्री {1} {2} {3}", "बिक्री {1} {2} र ५ दिन", "बिक्री {1} {2} र 5 दिन", "Sales {1} {2}"]) assert.equal(unhide(bad, kept), null, bad);
});
test("Nepali is told apart, and money in it is said in rupees", () => {
  assert.ok(nepali("हिजो कति बिक्री भयो?")); assert.ok(!nepali("How much yesterday?"));
  assert.equal(spoken("बिक्री रु. 1,05,000 भयो, −रु. 300।"), "बिक्री 105000 रुपैयाँ भयो, माइनस 300 रुपैयाँ।");
});
test("a day of the week is a weekday, not a date, and low means the least", () => {
  assert.match(askData(shopTable("cafe"), "Which day of the week has the most sales?")!.say, /^Most sales: (Friday|Saturday)/);
  assert.match(askData(shopTable("cafe"), "Sales by day of the week")!.say, /^Most sales: (Friday|Saturday)/);
  assert.match(askData(shopTable("salon"), "Which time of day has the most bookings?")!.say, /^Most bookings: (Morning|Afternoon|Evening)/);
  assert.match(askData(shopTable("grocery"), "Which item has low profit?")!.say, /^Least profit/);
});
