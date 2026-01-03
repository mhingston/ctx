import type { StorageEngine } from "./engine.js";

export type TraceRow = {
  trace_id: string;
  workflow_id: string | null;
  actor: string | null;
  intent: string;
  tags_json: string;
  metadata_json: string;
  started_at: number;
  finished_at: number | null;
  status: string | null;
  outcome_json: string | null;
};

export type NodeRow = {
  node_id: string;
  trace_id: string;
  type: string;
  summary: string;
  data_json: string;
  confidence: number | null;
  metadata_json: string;
  created_at: number;
};

export type EdgeRow = {
  edge_id: string;
  trace_id: string;
  from_node_id: string;
  to_node_id: string;
  relation_type: string;
  data_json: string;
  created_at: number;
};

export type ArtifactRow = {
  artifact_id: string;
  trace_id: string;
  node_id: string | null;
  artifact_type: string;
  content: string;
  redaction_level: string;
  metadata_json: string;
  sha256: string;
  created_at: number;
};

export function insertTrace(engine: StorageEngine, row: TraceRow): void {
  engine.exec(
    `INSERT INTO traces(
      trace_id, workflow_id, actor, intent, tags_json, metadata_json, started_at, finished_at, status, outcome_json
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
    [
      row.trace_id,
      row.workflow_id,
      row.actor,
      row.intent,
      row.tags_json,
      row.metadata_json,
      row.started_at,
      row.finished_at,
      row.status,
      row.outcome_json,
    ]
  );
}

export function insertNode(engine: StorageEngine, row: NodeRow): void {
  engine.exec(
    `INSERT INTO nodes(
      node_id, trace_id, type, summary, data_json, confidence, metadata_json, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?);`,
    [
      row.node_id,
      row.trace_id,
      row.type,
      row.summary,
      row.data_json,
      row.confidence,
      row.metadata_json,
      row.created_at,
    ]
  );
}

export function insertEdge(engine: StorageEngine, row: EdgeRow): void {
  engine.exec(
    `INSERT INTO edges(
      edge_id, trace_id, from_node_id, to_node_id, relation_type, data_json, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?);`,
    [
      row.edge_id,
      row.trace_id,
      row.from_node_id,
      row.to_node_id,
      row.relation_type,
      row.data_json,
      row.created_at,
    ]
  );
}

export function insertArtifact(engine: StorageEngine, row: ArtifactRow): void {
  engine.exec(
    `INSERT INTO artifacts(
      artifact_id, trace_id, node_id, artifact_type, content, redaction_level, metadata_json, sha256, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?);`,
    [
      row.artifact_id,
      row.trace_id,
      row.node_id,
      row.artifact_type,
      row.content,
      row.redaction_level,
      row.metadata_json,
      row.sha256,
      row.created_at,
    ]
  );
}

export function finishTrace(
  engine: StorageEngine,
  traceId: string,
  finishedAt: number,
  status: string | null,
  outcomeJson: string | null
): void {
  engine.exec(
    `UPDATE traces
      SET finished_at = ?, status = ?, outcome_json = ?
      WHERE trace_id = ?;`,
    [finishedAt, status, outcomeJson, traceId]
  );
}

export function getTrace(engine: StorageEngine, traceId: string): TraceRow | null {
  return engine.queryOne<TraceRow>("SELECT * FROM traces WHERE trace_id = ?;", [traceId]);
}

export function getAllTraces(engine: StorageEngine): TraceRow[] {
  return engine.queryAll<TraceRow>("SELECT * FROM traces ORDER BY started_at DESC;");
}

export function getNode(engine: StorageEngine, nodeId: string): NodeRow | null {
  return engine.queryOne<NodeRow>("SELECT * FROM nodes WHERE node_id = ?;", [nodeId]);
}

export function getTraceNodes(engine: StorageEngine, traceId: string): NodeRow[] {
  return engine.queryAll<NodeRow>("SELECT * FROM nodes WHERE trace_id = ? ORDER BY created_at ASC;", [traceId]);
}

export function getTraceEdges(engine: StorageEngine, traceId: string): EdgeRow[] {
  return engine.queryAll<EdgeRow>("SELECT * FROM edges WHERE trace_id = ? ORDER BY created_at ASC;", [traceId]);
}

export function getTraceArtifacts(engine: StorageEngine, traceId: string): ArtifactRow[] {
  return engine.queryAll<ArtifactRow>(
    "SELECT * FROM artifacts WHERE trace_id = ? ORDER BY created_at ASC;",
    [traceId]
  );
}

export function getArtifactsForNodes(engine: StorageEngine, nodeIds: string[]): ArtifactRow[] {
  if (nodeIds.length === 0) return [];
  const placeholders = nodeIds.map(() => "?").join(",");
  return engine.queryAll<ArtifactRow>(
    `SELECT * FROM artifacts WHERE node_id IN (${placeholders}) ORDER BY created_at ASC;`,
    nodeIds
  );
}

export function searchNodes(
  engine: StorageEngine,
  opts: {
    traceId?: string;
    type?: string;
    text?: string;
    limit: number;
    offset: number;
  }
): NodeRow[] {
  if (opts.text && hasFts(engine)) {
    const where: string[] = [];
    const params: unknown[] = [];

    if (opts.traceId) {
      where.push("n.trace_id = ?");
      params.push(opts.traceId);
    }
    if (opts.type) {
      where.push("n.type = ?");
      params.push(opts.type);
    }

    where.push("nodes_fts MATCH ?");
    params.push(opts.text);

    const clause = where.length ? `WHERE ${where.join(" AND ")}` : "";
    const sql = `SELECT n.* FROM nodes n JOIN nodes_fts ON nodes_fts.rowid = n.rowid ${clause}\n      ORDER BY n.created_at DESC LIMIT ? OFFSET ?;`;
    params.push(opts.limit, opts.offset);

    return engine.queryAll<NodeRow>(sql, params);
  }

  const where: string[] = [];
  const params: unknown[] = [];

  if (opts.traceId) {
    where.push("trace_id = ?");
    params.push(opts.traceId);
  }
  if (opts.type) {
    where.push("type = ?");
    params.push(opts.type);
  }
  if (opts.text) {
    where.push("summary LIKE ?");
    params.push(`%${opts.text}%`);
  }

  const clause = where.length ? `WHERE ${where.join(" AND ")}` : "";
  const sql = `SELECT * FROM nodes ${clause} ORDER BY created_at DESC LIMIT ? OFFSET ?;`;
  params.push(opts.limit, opts.offset);

  return engine.queryAll<NodeRow>(sql, params);
}

export function searchNodesForTraces(
  engine: StorageEngine,
  opts: {
    traceIds: string[];
    type?: string;
    text?: string;
    limit: number;
    offset: number;
  }
): NodeRow[] {
  if (opts.traceIds.length === 0) return [];

  const placeholders = opts.traceIds.map(() => "?").join(",");

  if (opts.text && hasFts(engine)) {
    const where: string[] = [`n.trace_id IN (${placeholders})`];
    const params: unknown[] = [...opts.traceIds];

    if (opts.type) {
      where.push("n.type = ?");
      params.push(opts.type);
    }

    where.push("nodes_fts MATCH ?");
    params.push(opts.text);

    const clause = `WHERE ${where.join(" AND ")}`;
    const sql = `SELECT n.* FROM nodes n JOIN nodes_fts ON nodes_fts.rowid = n.rowid ${clause}
      ORDER BY n.created_at DESC LIMIT ? OFFSET ?;`;
    params.push(opts.limit, opts.offset);

    return engine.queryAll<NodeRow>(sql, params);
  }

  const where: string[] = [`trace_id IN (${placeholders})`];
  const params: unknown[] = [...opts.traceIds];

  if (opts.type) {
    where.push("type = ?");
    params.push(opts.type);
  }
  if (opts.text) {
    where.push("summary LIKE ?");
    params.push(`%${opts.text}%`);
  }

  const clause = `WHERE ${where.join(" AND ")}`;
  const sql = `SELECT * FROM nodes ${clause} ORDER BY created_at DESC LIMIT ? OFFSET ?;`;
  params.push(opts.limit, opts.offset);

  return engine.queryAll<NodeRow>(sql, params);
}

const ftsCache = new WeakMap<StorageEngine, boolean>();

function hasFts(engine: StorageEngine): boolean {
  const cached = ftsCache.get(engine);
  if (cached !== undefined) return cached;
  const row = engine.queryOne<{ name: string }>(
    "SELECT name FROM sqlite_master WHERE type='table' AND name='nodes_fts';"
  );
  const enabled = Boolean(row?.name);
  ftsCache.set(engine, enabled);
  return enabled;
}
