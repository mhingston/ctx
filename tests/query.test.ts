import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { SqlJsEngine } from "../src/storage/sqljsEngine.js";
import { insertNode, insertTrace, type NodeRow, type TraceRow } from "../src/storage/queries.js";
import { registerTools } from "../src/mcp/tools.js";

function makeTempDbPath(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ctx-query-"));
  return path.join(dir, "trace.db");
}

describe("trace.query tool", () => {
  it("filters by tag and text across traces", async () => {
    const dbPath = makeTempDbPath();
    const engine = new SqlJsEngine({ dbPath, onLog: () => undefined });
    await engine.init();

    const traceWithTag: TraceRow = {
      trace_id: "trace-1",
      workflow_id: null,
      actor: "tester",
      intent: "demo",
      tags_json: JSON.stringify(["alpha", "beta"]),
      metadata_json: "{}",
      started_at: Date.now(),
      finished_at: null,
      status: null,
      outcome_json: null,
    };

    const traceWithoutTag: TraceRow = {
      trace_id: "trace-2",
      workflow_id: null,
      actor: "tester",
      intent: "demo",
      tags_json: JSON.stringify(["gamma"]),
      metadata_json: "{}",
      started_at: Date.now(),
      finished_at: null,
      status: null,
      outcome_json: null,
    };

    const nodeMatch: NodeRow = {
      node_id: "node-1",
      trace_id: "trace-1",
      type: "Observation",
      summary: "Searchable text",
      data_json: JSON.stringify({ note: "hit" }),
      confidence: null,
      metadata_json: "{}",
      created_at: Date.now(),
    };

    const nodeNoMatch: NodeRow = {
      node_id: "node-2",
      trace_id: "trace-2",
      type: "Observation",
      summary: "Other text",
      data_json: "{}",
      confidence: null,
      metadata_json: "{}",
      created_at: Date.now(),
    };

    engine.transaction(() => {
      insertTrace(engine, traceWithTag);
      insertTrace(engine, traceWithoutTag);
      insertNode(engine, nodeMatch);
      insertNode(engine, nodeNoMatch);
    });

    const handlers = new Map<string, (input: unknown) => Promise<unknown>>();
    const fakeServer = {
      tool: (name: string, _schema: unknown, handler: (input: unknown) => Promise<unknown>) => {
        handlers.set(name, handler);
      },
    } as any;

    registerTools(fakeServer, engine);

    const handler = handlers.get("trace.query");
    if (!handler) throw new Error("trace.query not registered");

    const result = (await handler({ tags: ["alpha"], text: "Searchable" })) as {
      ok: boolean;
      nodes: Array<{ node_id: string; data: Record<string, unknown> }>;
    };

    expect(result.ok).toBe(true);
    expect(result.nodes).toHaveLength(1);
    expect(result.nodes[0].node_id).toBe("node-1");
    expect(result.nodes[0].data.note).toBe("hit");
  });

  it("respects tags when trace_id is provided", async () => {
    const dbPath = makeTempDbPath();
    const engine = new SqlJsEngine({ dbPath, onLog: () => undefined });
    await engine.init();

    const traceWithTag: TraceRow = {
      trace_id: "trace-1",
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

    const traceWithoutTag: TraceRow = {
      trace_id: "trace-2",
      workflow_id: null,
      actor: "tester",
      intent: "demo",
      tags_json: JSON.stringify(["beta"]),
      metadata_json: "{}",
      started_at: Date.now(),
      finished_at: null,
      status: null,
      outcome_json: null,
    };

    const nodeMatch: NodeRow = {
      node_id: "node-1",
      trace_id: "trace-1",
      type: "Observation",
      summary: "Searchable text",
      data_json: JSON.stringify({ note: "hit" }),
      confidence: null,
      metadata_json: "{}",
      created_at: Date.now(),
    };

    engine.transaction(() => {
      insertTrace(engine, traceWithTag);
      insertTrace(engine, traceWithoutTag);
      insertNode(engine, nodeMatch);
    });

    const handlers = new Map<string, (input: unknown) => Promise<unknown>>();
    const fakeServer = {
      tool: (name: string, _schema: unknown, handler: (input: unknown) => Promise<unknown>) => {
        handlers.set(name, handler);
      },
    } as any;

    registerTools(fakeServer, engine);

    const handler = handlers.get("trace.query");
    if (!handler) throw new Error("trace.query not registered");

    const matchResult = (await handler({
      trace_id: "trace-1",
      tags: ["alpha"],
    })) as {
      ok: boolean;
      nodes: Array<{ node_id: string }>;
    };

    expect(matchResult.ok).toBe(true);
    expect(matchResult.nodes).toHaveLength(1);
    expect(matchResult.nodes[0].node_id).toBe("node-1");

    const noMatchResult = (await handler({
      trace_id: "trace-1",
      tags: ["beta"],
    })) as {
      ok: boolean;
      nodes: Array<{ node_id: string }>;
    };

    expect(noMatchResult.ok).toBe(true);
    expect(noMatchResult.nodes).toHaveLength(0);
  });

  it("paginates tag queries across traces with global ordering", async () => {
    const dbPath = makeTempDbPath();
    const engine = new SqlJsEngine({ dbPath, onLog: () => undefined });
    await engine.init();

    const traceA: TraceRow = {
      trace_id: "trace-a",
      workflow_id: null,
      actor: "tester",
      intent: "demo",
      tags_json: JSON.stringify(["alpha"]),
      metadata_json: "{}",
      started_at: 1,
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
      started_at: 2,
      finished_at: null,
      status: null,
      outcome_json: null,
    };

    const olderNode: NodeRow = {
      node_id: "node-old",
      trace_id: "trace-a",
      type: "Observation",
      summary: "Older",
      data_json: "{}",
      confidence: null,
      metadata_json: "{}",
      created_at: 100,
    };

    const newerNode: NodeRow = {
      node_id: "node-new",
      trace_id: "trace-b",
      type: "Observation",
      summary: "Newer",
      data_json: "{}",
      confidence: null,
      metadata_json: "{}",
      created_at: 200,
    };

    engine.transaction(() => {
      insertTrace(engine, traceA);
      insertTrace(engine, traceB);
      insertNode(engine, olderNode);
      insertNode(engine, newerNode);
    });

    const handlers = new Map<string, (input: unknown) => Promise<unknown>>();
    const fakeServer = {
      tool: (name: string, _schema: unknown, handler: (input: unknown) => Promise<unknown>) => {
        handlers.set(name, handler);
      },
    } as any;

    registerTools(fakeServer, engine);

    const handler = handlers.get("trace.query");
    if (!handler) throw new Error("trace.query not registered");

    const firstPage = (await handler({
      tags: ["alpha"],
      limit: 1,
      offset: 0,
    })) as { ok: boolean; nodes: Array<{ node_id: string }> };

    const secondPage = (await handler({
      tags: ["alpha"],
      limit: 1,
      offset: 1,
    })) as { ok: boolean; nodes: Array<{ node_id: string }> };

    expect(firstPage.ok).toBe(true);
    expect(firstPage.nodes).toHaveLength(1);
    expect(firstPage.nodes[0].node_id).toBe("node-new");

    expect(secondPage.ok).toBe(true);
    expect(secondPage.nodes).toHaveLength(1);
    expect(secondPage.nodes[0].node_id).toBe("node-old");
  });
});
