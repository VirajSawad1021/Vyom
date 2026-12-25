import assert from "node:assert/strict";
import test from "node:test";
import { runData } from "./explore.ts";
import { reply } from "./reply.ts";
import { sampleStore } from "./sample.ts";
import { shopTable, type ShopId } from "./shops.ts";

const ask = (id: ShopId, q: string, plan: "sample" | "own" | null = id === "clothes" ? "sample" : null) => reply(sampleStore(), { payoutOn: null, cancelled: {} }, shopTable(id), q, plan).say.replaceAll("\u00a0", " ");
test("one box answers both the data and the cash", () => {
  assert.match(ask("clothes", "What should I buy?"), /Buy 8 jackets and 6 jeans/);
  assert.match(ask("cafe", "What should I buy?"), /no cash, bills or stock/);
  assert.match(ask("cafe", "Who owes me money?", "own"), /Chase Valley Courier/);
  assert.match(ask("cafe", "start again", "own"), /own plan stays/);
  assert.match(reply(sampleStore(), { payoutOn: null, cancelled: {} }, null, "What stands out?", null).say, /Add a sales file/);
  assert.match(ask("cafe", "What stands out?"), /Evening, delivery app/);
  assert.match(ask("grocery", "sing me a song"), /couldn't match.*split its purchases by/);
});
test("everyday questions need no column names", () => {
  assert.match(ask("cafe", "What sells best?"), /^Most sales: Thakali set/);
  assert.match(ask("cafe", "What's my worst item?"), /^Least sales: Lemon tea/);
  assert.match(ask("cafe", "How much did I make?"), /^Rs\. 3,29,530 in sales, from 834 orders/);
  assert.match(ask("cafe", "How many orders did we get?"), /^834 orders, /);
  assert.match(ask("cafe", "Which day is slow?"), /tie for the lowest number of orders: 102/);
  assert.match(ask("cafe", "Which day has the slowest service?"), /minutes to serve/);
  assert.match(ask("cafe", "How's business going?"), /Evening, delivery app/);
});
test("a connected AI can bring any table", () => {
  const csv = "Plant,Pot,Total\nFern,Clay,100\nFern,Tin,300\nCactus,Clay,50\nCactus,Tin,50\n";
  assert.deepEqual((runData("split_data", { csv, by: "plant", measure: "total" }).data as { groups: unknown }).groups, [{ name: "Fern", value: 400, rows: 2 }, { name: "Cactus", value: 100, rows: 2 }]);
  assert.deepEqual((runData("split_data", { csv, by: "Plant", only: { pot: "tin" } }).data as { groups: unknown }).groups, [{ name: "Fern", value: 300, rows: 1 }, { name: "Cactus", value: 50, rows: 1 }]);
  assert.throws(() => runData("split_data", { csv, by: "Colour" }), /Try Plant, Pot/);
  assert.throws(() => runData("split_data", { csv, by: "Plant", only: { Pot: "Glass" } }), /No row has "Glass"/);
  assert.throws(() => runData("find_insights", { csv: "hello" }), /doesn't look like a table/);
});
test("a connected AI with a key reads the shop's own files first", () => {
  const own = { names: ["July"], table: () => shopTable("salon") }, about = (a: object) => (runData("describe_data", a, own).data as { made_up_sample: boolean; saved_files: string[] });
  assert.match(runData("describe_data", {}, own).said, /^Mirror Salon/);
  assert.match(runData("describe_data", { shop: "cafe" }, own).said, /^Lakeside Caf/);
  assert.deepEqual(about({}).saved_files, ["July"]);
});
