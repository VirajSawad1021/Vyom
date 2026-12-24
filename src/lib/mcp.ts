import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { Store } from "./engine";
import type { Table } from "./data";
import { DATA_TOOLS, OWN_FILE, runData, type DataArgs } from "./explore";
import { sampleStore } from "./sample";
import { SHOPS } from "./shops";
import { runTool, TOOLS, type Found } from "./tools";

const rupees = (about: string) => z.number().int().min(0).max(99_999_999).optional().describe(about), word = (about: string) => z.string().max(80).optional().describe(about);
const FIELDS: Record<string, (about: string) => z.ZodType> = {
  shop: (a) => z.enum(SHOPS.map((s) => s.id) as [string, ...string[]]).optional().describe(a),
  csv: (a) => z.string().max(2_000_000).optional().describe(a),
  file: word, measure: word, by: word, and: word,
  only: (a) => z.record(z.string().max(80), z.string().max(200)).optional().describe(a),
  payout_arrives_on: (a) => z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().describe(a),
  cash: rupees, bill: rupees, keep_aside: rupees,
  cancelled: (a) => z.record(z.string(), z.number().int().min(0).max(100_000)).optional().describe(a),
};

/** Vyom as an MCP server: read-only tools for any business's table, and for the clothes shop's cash plan. A new one is made for every request, so nothing is kept between calls. */
export function vyomServer(shop?: { name: string; names: string[]; table: (name?: string) => Promise<Table>; plan: Store | null }) {
  const server = new McpServer({ name: "vyom", version: "0.2.0" }, { instructions: shop ? `You are connected to ${shop.name}'s own data in Vyom, an intelligence layer for small and medium businesses. ${shop.names.length ? `Its saved files, newest first: ${shop.names.slice(0, 20).join("; ")}.` : "It has no saved files yet."} Start with describe_data, then find_insights, then split_data to look closer. The cash tools read the cash plan the owner saved, in Nepali rupees. No tool changes anything. Give people the figures these tools return instead of working them out again, and don't call a difference a cause.` : "Vyom is an intelligence layer for small and medium businesses. Give it any business's table as CSV, or name a sample business: start with describe_data, then find_insights, then split_data to look closer. The cash and restocking tools work on one sample, the clothes shop Urban Threads, in Nepali rupees. All sample businesses are made up. No tool changes anything. Give people the figures these tools return instead of working them out again, and don't call a difference a cause." });
  const add = (t: { name: string; title: string; about: string; args: Record<string, string | undefined> }, run: (args: Record<string, unknown>) => Found | Promise<Found>) =>
    server.registerTool(t.name, { title: t.title, description: t.about, inputSchema: Object.fromEntries(Object.entries(t.args).map(([k, about]) => [k, FIELDS[k](about!)])), annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false } }, async (args: Record<string, unknown>) => {
      try {
        const found = await run(args);
        return { content: [{ type: "text" as const, text: `${found.said}\n\n${JSON.stringify(found.data)}` }] };
      } catch (e) {
        return { isError: true, content: [{ type: "text" as const, text: e instanceof Error ? e.message : "That did not work." }] };
      }
    });
  for (const t of DATA_TOOLS) add(shop ? { ...t, args: { file: OWN_FILE, ...t.args, shop: "A made-up sample business, only for trying things out" } } : t, async (args: DataArgs) => {
    if (!shop) return runData(t.name, args);
    const own = args.csv || args.shop ? null : await shop.table(args.file);
    return runData(t.name, args, { names: shop.names, table: () => own! });
  });
  for (const t of TOOLS) add(t, (args) => { if (shop && !shop.plan) throw new Error("No cash plan is saved yet. Open Cash in Vyom and fill in your cash and your next bill."); return runTool(shop?.plan ?? sampleStore(), { payoutOn: null, cancelled: {} }, t.name, args); });
  return server;
}
