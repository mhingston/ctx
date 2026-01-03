import { describe, expect, it } from "vitest";
import { buildGraph, extractSubgraph, findPaths } from "../src/graph/graph.js";
import type { EdgeRow, NodeRow } from "../src/storage/queries.js";

const nodes: NodeRow[] = [
  {
    node_id: "a",
    trace_id: "t1",
    type: "Intent",
    summary: "Start",
    data_json: "{}",
    confidence: null,
    metadata_json: "{}",
    created_at: 1,
  },
  {
    node_id: "b",
    trace_id: "t1",
    type: "Decision",
    summary: "Decide",
    data_json: "{}",
    confidence: null,
    metadata_json: "{}",
    created_at: 2,
  },
  {
    node_id: "c",
    trace_id: "t1",
    type: "Action",
    summary: "Act",
    data_json: "{}",
    confidence: null,
    metadata_json: "{}",
    created_at: 3,
  },
];

const edges: EdgeRow[] = [
  {
    edge_id: "e1",
    trace_id: "t1",
    from_node_id: "a",
    to_node_id: "b",
    relation_type: "justified_by",
    data_json: "{}",
    created_at: 1,
  },
  {
    edge_id: "e2",
    trace_id: "t1",
    from_node_id: "b",
    to_node_id: "c",
    relation_type: "causes",
    data_json: "{}",
    created_at: 2,
  },
];

describe("graph", () => {
  it("extracts a subgraph around a node", () => {
    const graph = buildGraph(nodes, edges);
    const subgraph = extractSubgraph(graph, {
      center: "b",
      depth: 1,
      direction: "both",
      maxNodes: 10,
    });

    expect(subgraph.nodes.map((n) => n.node_id).sort()).toEqual(["a", "b", "c"]);
    expect(subgraph.edges).toHaveLength(2);
  });

  it("finds paths between nodes", () => {
    const graph = buildGraph(nodes, edges);
    const paths = findPaths(graph, {
      from: "a",
      to: "c",
      maxDepth: 3,
      maxPaths: 5,
    });

    expect(paths).toHaveLength(1);
    expect(paths[0].node_ids).toEqual(["a", "b", "c"]);
  });
});
