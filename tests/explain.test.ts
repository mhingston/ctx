import { describe, expect, it } from "vitest";
import { explainDecision } from "../src/explain/explain.js";
import type { ArtifactRow, EdgeRow, NodeRow } from "../src/storage/queries.js";

const nodes: NodeRow[] = [
  {
    node_id: "assumption-1",
    trace_id: "t1",
    type: "Assumption",
    summary: "Assume X",
    data_json: "{}",
    confidence: null,
    metadata_json: "{}",
    created_at: 1,
  },
  {
    node_id: "decision-1",
    trace_id: "t1",
    type: "Decision",
    summary: "Decide Y",
    data_json: "{}",
    confidence: null,
    metadata_json: "{}",
    created_at: 2,
  },
  {
    node_id: "outcome-1",
    trace_id: "t1",
    type: "Outcome",
    summary: "Outcome Z",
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
    from_node_id: "assumption-1",
    to_node_id: "decision-1",
    relation_type: "justified_by",
    data_json: "{}",
    created_at: 1,
  },
  {
    edge_id: "e2",
    trace_id: "t1",
    from_node_id: "decision-1",
    to_node_id: "outcome-1",
    relation_type: "causes",
    data_json: "{}",
    created_at: 2,
  },
];

const artifacts: ArtifactRow[] = [
  {
    artifact_id: "artifact-1",
    trace_id: "t1",
    node_id: "decision-1",
    artifact_type: "log",
    content: "decision detail",
    redaction_level: "internal",
    metadata_json: "{}",
    sha256: "abc",
    created_at: 2,
  },
];

describe("explainDecision", () => {
  it("groups upstream nodes and finds outcome", () => {
    const explanation = explainDecision("decision-1", nodes, edges, artifacts, 3);

    expect(explanation.assumptions).toHaveLength(1);
    expect(explanation.outcome?.node_id).toBe("outcome-1");
    expect(explanation.artifacts).toHaveLength(1);
  });
});
