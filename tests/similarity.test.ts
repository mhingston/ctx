import { describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { SqlJsEngine } from "../src/storage/sqljsEngine.js";
import {
  insertNode,
  insertTrace,
  type NodeRow,
  type TraceRow,
} from "../src/storage/queries.js";
import { assessDecisionRisk, findSimilarDecisions } from "../src/similarity/similarity.js";

function makeTempDbPath(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ctx-similarity-"));
  return path.join(dir, "trace.db");
}

function makeEngine(): SqlJsEngine {
  return new SqlJsEngine({ dbPath: makeTempDbPath(), onLog: () => undefined });
}

describe("similarity and risk", () => {
  it("detects similar decisions and failed matches", async () => {
    const engine = makeEngine();
    await engine.init();

    const traceA: TraceRow = {
      trace_id: "trace-a",
      workflow_id: null,
      actor: "tester",
      intent: "demo",
      tags_json: JSON.stringify(["alpha"]),
      metadata_json: "{}",
      started_at: Date.now(),
      finished_at: null,
      status: null,
      outcome_json: null,
    };

    const traceB: TraceRow = {
      trace_id: "trace-b",
      workflow_id: null,
      actor: "tester",
      intent: "demo",
      tags_json: JSON.stringify(["alpha"]),
      metadata_json: "{}",
      started_at: Date.now(),
      finished_at: Date.now(),
      status: "fail",
      outcome_json: null,
    };

    const decisionA: NodeRow = {
      node_id: "decision-a",
      trace_id: traceA.trace_id,
      type: "Decision",
      summary: "Roll back release",
      data_json: "{}",
      confidence: null,
      metadata_json: "{}",
      created_at: Date.now(),
    };

    const decisionB: NodeRow = {
      node_id: "decision-b",
      trace_id: traceB.trace_id,
      type: "Decision",
      summary: "Roll back release",
      data_json: "{}",
      confidence: null,
      metadata_json: "{}",
      created_at: Date.now(),
    };

    engine.transaction(() => {
      insertTrace(engine, traceA);
      insertTrace(engine, traceB);
      insertNode(engine, decisionA);
      insertNode(engine, decisionB);
    });

    const similar = findSimilarDecisions(engine, decisionA.node_id, {
      scope: "all",
      limit: 5,
      depth: 2,
      maxTraces: 50,
    });

    expect(similar.length).toBeGreaterThan(0);

    const assessment = assessDecisionRisk(engine, decisionA.node_id, {
      scope: "all",
      limit: 5,
      depth: 2,
      threshold: 0.2,
      maxTraces: 50,
    });

    expect(assessment.similar_failures.length).toBeGreaterThan(0);
    expect(assessment.signature_failed_match).toBe(true);
  });
});
