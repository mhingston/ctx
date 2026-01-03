import { initStorage } from "../src/storage/db.js";
import { findSimilarDecisions } from "../src/similarity/similarity.js";

function usage(): void {
  console.log("Usage: npm run similarity -- <decision_node_id>");
}

async function main() {
  const decisionNodeId = process.argv[2];
  if (!decisionNodeId) {
    usage();
    process.exit(1);
  }

  const engine = await initStorage({
    onLog: (msg) => console.error(`[ctx] ${msg}`),
  });

  const matches = findSimilarDecisions(engine, decisionNodeId, {
    scope: "all",
    limit: 10,
    depth: 4,
    maxTraces: 200,
  });

  console.log("Top matches:");
  for (const match of matches) {
    console.log(`- ${match.node.node_id} (${match.score.toFixed(2)}) ${match.node.summary}`);
  }
}

main().catch((err) => {
  console.error("Similarity check failed", err);
  process.exit(1);
});
