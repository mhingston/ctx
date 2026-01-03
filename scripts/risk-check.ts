import { initStorage } from "../src/storage/db.js";
import { assessDecisionRisk, findSimilarDecisions } from "../src/similarity/similarity.js";

function usage(): void {
  console.log("Usage: npm run risk-check -- <decision_node_id>");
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
    limit: 5,
    depth: 4,
    maxTraces: 200,
  });

  const assessment = assessDecisionRisk(engine, decisionNodeId, {
    scope: "all",
    limit: 10,
    depth: 4,
    threshold: 0.6,
    maxTraces: 200,
  });

  console.log("Top matches:");
  for (const match of matches) {
    console.log(`- ${match.node.node_id} (${match.score.toFixed(2)}) ${match.node.summary}`);
  }

  console.log("Risk assessment:");
  console.log(JSON.stringify(assessment, null, 2));
}

main().catch((err) => {
  console.error("Risk check failed", err);
  process.exit(1);
});
