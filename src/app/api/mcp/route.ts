import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { vyomServer } from "@/lib/mcp";

export const runtime = "nodejs";

/** Any AI that speaks MCP can ask about the sample businesses, or about a table it passes in. */
export async function POST(request: Request) {
  const server = vyomServer(), transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  await server.connect(transport);
  return transport.handleRequest(request);
}

/** No live stream and no sessions: every question is answered in its own request. */
const no = () => Response.json({ jsonrpc: "2.0", error: { code: -32000, message: "Send MCP requests to this address with POST." }, id: null }, { status: 405, headers: { allow: "POST" } });
export { no as GET, no as DELETE };
