import { initStorage } from "../src/storage/db.js";
import {
  insertArtifact,
  insertEdge,
  insertNode,
  insertTrace,
  type ArtifactRow,
  type EdgeRow,
  type NodeRow,
  type TraceRow,
} from "../src/storage/queries.js";
import { newId } from "../src/util/ids.js";
import { sha256 } from "../src/util/hashing.js";
import { redactSecrets } from "../src/util/redact.js";

async function main() {
  const engine = await initStorage({
    onLog: (msg) => console.error(`[ctx] ${msg}`),
  });

  const now = Date.now();
  const traceId = newId();

  const trace: TraceRow = {
    trace_id: traceId,
    workflow_id: "demo",
    actor: "local-user",
    intent: "Example trace",
    tags_json: JSON.stringify(["example", "seed"]),
    metadata_json: JSON.stringify({ source: "seed-script" }),
    started_at: now,
    finished_at: null,
    status: null,
    outcome_json: null,
  };

  const decisionId = newId();
  const actionId = newId();
  const observationId = newId();
  const outcomeId = newId();

  const nodes: NodeRow[] = [
    {
      node_id: decisionId,
      trace_id: traceId,
      type: "Decision",
      summary: "Ship with feature flag",
      data_json: JSON.stringify({ reason: "Reduce rollout risk" }),
      confidence: 0.7,
      metadata_json: "{}",
      created_at: now + 1,
    },
    {
      node_id: actionId,
      trace_id: traceId,
      type: "Action",
      summary: "Deploy with gradual rollout",
      data_json: JSON.stringify({ percent: 10 }),
      confidence: null,
      metadata_json: "{}",
      created_at: now + 2,
    },
    {
      node_id: observationId,
      trace_id: traceId,
      type: "Observation",
      summary: "No errors in canary",
      data_json: JSON.stringify({ errorRate: 0 }),
      confidence: null,
      metadata_json: "{}",
      created_at: now + 3,
    },
    {
      node_id: outcomeId,
      trace_id: traceId,
      type: "Outcome",
      summary: "Rollout completed",
      data_json: JSON.stringify({ status: "success" }),
      confidence: null,
      metadata_json: "{}",
      created_at: now + 4,
    },
  ];

  const edges: EdgeRow[] = [
    {
      edge_id: newId(),
      trace_id: traceId,
      from_node_id: decisionId,
      to_node_id: actionId,
      relation_type: "causes",
      data_json: "{}",
      created_at: now + 2,
    },
    {
      edge_id: newId(),
      trace_id: traceId,
      from_node_id: actionId,
      to_node_id: observationId,
      relation_type: "derived_from",
      data_json: "{}",
      created_at: now + 3,
    },
    {
      edge_id: newId(),
      trace_id: traceId,
      from_node_id: observationId,
      to_node_id: outcomeId,
      relation_type: "causes",
      data_json: "{}",
      created_at: now + 4,
    },
  ];

  const artifactContent = "deploy log: no errors";
  const redacted = redactSecrets(artifactContent);
  const artifact: ArtifactRow = {
    artifact_id: newId(),
    trace_id: traceId,
    node_id: observationId,
    artifact_type: "log",
    content: redacted.redacted,
    redaction_level: redacted.wasRedacted ? "scrubbed" : "internal",
    metadata_json: JSON.stringify({ source: "seed-script" }),
    sha256: sha256(redacted.redacted),
    created_at: now + 3,
  };

  engine.transaction(() => {
    insertTrace(engine, trace);
    for (const node of nodes) insertNode(engine, node);
    for (const edge of edges) insertEdge(engine, edge);
    insertArtifact(engine, artifact);
  });

  await engine.flushNow();

  console.log(`Seeded trace ${traceId}`);
}

main().catch((err) => {
  console.error("Seed failed", err);
  process.exit(1);
});
