import type { ArtifactRow, EdgeRow, NodeRow } from "../storage/queries.js";
import { buildGraph } from "../graph/graph.js";

export type Explanation = {
  decision_node: NodeRow;
  assumptions: NodeRow[];
  evidence: NodeRow[];
  alternatives: NodeRow[];
  checks: NodeRow[];
  outcome: NodeRow | null;
  artifacts: ArtifactRow[];
};

export function explainDecision(
  decisionNodeId: string,
  nodes: NodeRow[],
  edges: EdgeRow[],
  artifacts: ArtifactRow[],
  depth: number
): Explanation {
  const graph = buildGraph(nodes, edges);
  const nodeById = new Map(nodes.map((node) => [node.node_id, node]));
  const decisionNode = nodeById.get(decisionNodeId);
  if (!decisionNode) {
    throw new Error(`Decision node ${decisionNodeId} not found`);
  }

  const upstream = new Set<string>();
  const queue: Array<{ id: string; depth: number }> = [{ id: decisionNodeId, depth: 0 }];

  while (queue.length > 0) {
    const current = queue.shift();
    if (!current) continue;
    if (current.depth >= depth) continue;

    const inbound = graph.inbound.get(current.id) ?? [];
    for (const edge of inbound) {
      if (upstream.has(edge.from)) continue;
      upstream.add(edge.from);
      queue.push({ id: edge.from, depth: current.depth + 1 });
    }
  }

  const assumptions: NodeRow[] = [];
  const evidence: NodeRow[] = [];
  const alternatives: NodeRow[] = [];
  const checks: NodeRow[] = [];

  for (const id of upstream) {
    const node = nodeById.get(id);
    if (!node) continue;
    switch (node.type) {
      case "Assumption":
        assumptions.push(node);
        break;
      case "Observation":
        evidence.push(node);
        break;
      case "Option":
        alternatives.push(node);
        break;
      case "Verification":
        checks.push(node);
        break;
      default:
        break;
    }
  }

  const outcome = findOutcome(decisionNodeId, graph, nodeById, depth);

  const artifactNodeIds = new Set<string>([
    decisionNodeId,
    ...assumptions.map((node) => node.node_id),
    ...evidence.map((node) => node.node_id),
    ...alternatives.map((node) => node.node_id),
    ...checks.map((node) => node.node_id),
    ...(outcome ? [outcome.node_id] : []),
  ]);

  const linkedArtifacts = artifacts.filter(
    (artifact) => artifact.node_id && artifactNodeIds.has(artifact.node_id)
  );

  return {
    decision_node: decisionNode,
    assumptions,
    evidence,
    alternatives,
    checks,
    outcome,
    artifacts: linkedArtifacts,
  };
}

function findOutcome(
  decisionNodeId: string,
  graph: ReturnType<typeof buildGraph>,
  nodeById: Map<string, NodeRow>,
  depth: number
): NodeRow | null {
  const queue: Array<{ id: string; depth: number }> = [{ id: decisionNodeId, depth: 0 }];
  const visited = new Set<string>([decisionNodeId]);

  while (queue.length > 0) {
    const current = queue.shift();
    if (!current) continue;

    const node = nodeById.get(current.id);
    if (node && node.type === "Outcome" && current.depth > 0) {
      return node;
    }

    if (current.depth >= depth) continue;

    const outbound = graph.out.get(current.id) ?? [];
    for (const edge of outbound) {
      if (visited.has(edge.to)) continue;
      visited.add(edge.to);
      queue.push({ id: edge.to, depth: current.depth + 1 });
    }
  }

  return null;
}
