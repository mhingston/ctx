CREATE TABLE IF NOT EXISTS traces (
  trace_id TEXT PRIMARY KEY,
  workflow_id TEXT,
  actor TEXT,
  intent TEXT NOT NULL,
  tags_json TEXT NOT NULL,
  metadata_json TEXT NOT NULL,
  started_at INTEGER NOT NULL,
  finished_at INTEGER,
  status TEXT,
  outcome_json TEXT
);

CREATE TABLE IF NOT EXISTS nodes (
  node_id TEXT PRIMARY KEY,
  trace_id TEXT NOT NULL,
  type TEXT NOT NULL,
  summary TEXT NOT NULL,
  data_json TEXT NOT NULL,
  confidence REAL,
  metadata_json TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS edges (
  edge_id TEXT PRIMARY KEY,
  trace_id TEXT NOT NULL,
  from_node_id TEXT NOT NULL,
  to_node_id TEXT NOT NULL,
  relation_type TEXT NOT NULL,
  data_json TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS artifacts (
  artifact_id TEXT PRIMARY KEY,
  trace_id TEXT NOT NULL,
  node_id TEXT,
  artifact_type TEXT NOT NULL,
  content TEXT NOT NULL,
  redaction_level TEXT NOT NULL,
  metadata_json TEXT NOT NULL,
  sha256 TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_nodes_trace ON nodes(trace_id);
CREATE INDEX IF NOT EXISTS idx_nodes_trace_type ON nodes(trace_id, type);
CREATE INDEX IF NOT EXISTS idx_edges_from ON edges(trace_id, from_node_id);
CREATE INDEX IF NOT EXISTS idx_edges_to ON edges(trace_id, to_node_id);
CREATE INDEX IF NOT EXISTS idx_artifacts_trace ON artifacts(trace_id);
CREATE INDEX IF NOT EXISTS idx_artifacts_node ON artifacts(node_id);
