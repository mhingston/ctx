import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { SqlJsEngine } from "../src/storage/sqljsEngine.js";
import {
  getTrace,
  insertArtifact,
  insertEdge,
  insertNode,
  insertTrace,
  type ArtifactRow,
  type EdgeRow,
  type NodeRow,
  type TraceRow,
} from "../src/storage/queries.js";

function makeTempDbPath(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ctx-test-"));
  return path.join(dir, "trace.db");
}

describe("SqlJsEngine", () => {
  it("persists data across flushes", async () => {
    const dbPath = makeTempDbPath();
    const engine = new SqlJsEngine({ dbPath, onLog: () => undefined });
    await engine.init();

    const trace: TraceRow = {
      trace_id: "trace-1",
      workflow_id: null,
      actor: "tester",
      intent: "test",
      tags_json: "[]",
      metadata_json: "{}",
      started_at: Date.now(),
      finished_at: null,
      status: null,
      outcome_json: null,
    };

    const node: NodeRow = {
      node_id: "node-1",
      trace_id: trace.trace_id,
      type: "Decision",
      summary: "Decide",
      data_json: "{}",
      confidence: null,
      metadata_json: "{}",
      created_at: Date.now(),
    };

    const edge: EdgeRow = {
      edge_id: "edge-1",
      trace_id: trace.trace_id,
      from_node_id: "node-1",
      to_node_id: "node-1",
      relation_type: "derived_from",
      data_json: "{}",
      created_at: Date.now(),
    };

    const artifact: ArtifactRow = {
      artifact_id: "artifact-1",
      trace_id: trace.trace_id,
      node_id: "node-1",
      artifact_type: "note",
      content: "payload",
      redaction_level: "internal",
      metadata_json: "{}",
      sha256: "hash",
      created_at: Date.now(),
    };

    engine.transaction(() => {
      insertTrace(engine, trace);
      insertNode(engine, node);
      insertEdge(engine, edge);
      insertArtifact(engine, artifact);
    });

    await engine.flushNow();

    const reloaded = new SqlJsEngine({ dbPath, onLog: () => undefined });
    await reloaded.init();

    const stored = getTrace(reloaded, trace.trace_id);
    expect(stored?.trace_id).toBe(trace.trace_id);
  });
});
