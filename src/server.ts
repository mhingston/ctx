import { McpServer, ResourceTemplate } from "@modelcontextprotocol/sdk/server/mcp";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio";

import { initStorage } from "./storage/db.js";
import { registerTools } from "./mcp/tools.js";
import { registerResources } from "./mcp/resources.js";

async function main() {
  const engine = await initStorage({
    onLog: (msg) => console.error(`[ctx] ${msg}`),
  });

  const server = new McpServer({
    name: "ctx",
    version: "0.1.0",
  });

  registerTools(server, engine);

  registerResources(server, engine, {
    base: new ResourceTemplate("trace://{trace_id}", { list: undefined }),
    timeline: new ResourceTemplate("trace://{trace_id}/timeline", { list: undefined }),
    graph: new ResourceTemplate("trace://{trace_id}/graph", { list: undefined }),
    subgraph: new ResourceTemplate("trace://{trace_id}/subgraph", { list: undefined }),
    explain: new ResourceTemplate("trace://{trace_id}/explain", { list: undefined }),
    search: new ResourceTemplate("trace://search", { list: undefined }),
    similarity: new ResourceTemplate("trace://{trace_id}/similarity", { list: undefined }),
    risk: new ResourceTemplate("trace://{trace_id}/risk", { list: undefined }),
  });

  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((err) => {
  console.error("[ctx] Failed to start server", err);
  process.exit(1);
});
