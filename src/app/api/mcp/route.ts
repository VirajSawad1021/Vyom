import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { readTable } from "@/lib/data";
import { vyomServer } from "@/lib/mcp";
import { onDay } from "@/lib/tools";
import { byKey } from "@/server/http";

export const runtime = "nodejs";

const refuse = (status: number, message: string, headers: Record<string, string>) => Response.json({ jsonrpc: "2.0", error: { code: -32000, message }, id: null }, { status, headers });
/** With a shop's key the tools read that shop's saved files and cash plan. Without one they use the samples. */
async function shopOf(key: string) {
  const s = await byKey(key);
  if (!s) return null;
  const { files, plan } = s;
  return {
    name: s.shop, names: files.map((f) => f.name), plan: plan && onDay(plan, new Date().toLocaleDateString("en-CA")),
    table: async (name?: string) => {
      if (!files.length) throw new Error("This business has no saved files yet. Add one in Vyom, or pass a table as csv.");
      const f = name ? files.find((x) => x.name.toLowerCase() === name.toLowerCase()) : files[0];
      if (!f) throw new Error(`There is no file called "${name}". The files are ${files.map((x) => x.name).join(", ")}.`);
      return readTable(await s.csv(f.id), f.name);
    },
  };
}

export async function POST(request: Request) {
  const sent = request.headers.get("authorization"), shop = sent ? await shopOf(sent.replace(/^Bearer\s+/i, "").trim()).catch((e: Error) => { console.error(e); return "away" as const; }) : undefined;
  if (shop === "away") return refuse(503, "Vyom can't reach this business's data right now. Try again in a moment.", {});
  if (shop === null) return refuse(401, "This key does not work any more. Make a new one in Vyom, under Connect AI.", { "www-authenticate": "Bearer" });
  const server = vyomServer(shop), transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  await server.connect(transport);
  return transport.handleRequest(request);
}

/** No live stream and no sessions: every question is answered in its own request. */
const no = () => refuse(405, "Send MCP requests to this address with POST.", { allow: "POST" });
export { no as GET, no as DELETE };
