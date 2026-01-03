CREATE VIRTUAL TABLE IF NOT EXISTS nodes_fts USING fts5(
  node_id,
  trace_id,
  type,
  summary
);

INSERT INTO nodes_fts(rowid, node_id, trace_id, type, summary)
  SELECT rowid, node_id, trace_id, type, summary FROM nodes;

CREATE TRIGGER IF NOT EXISTS nodes_ai AFTER INSERT ON nodes BEGIN
  INSERT INTO nodes_fts(rowid, node_id, trace_id, type, summary)
  VALUES (new.rowid, new.node_id, new.trace_id, new.type, new.summary);
END;

CREATE TRIGGER IF NOT EXISTS nodes_ad AFTER DELETE ON nodes BEGIN
  DELETE FROM nodes_fts WHERE rowid = old.rowid;
END;

CREATE TRIGGER IF NOT EXISTS nodes_au AFTER UPDATE ON nodes BEGIN
  UPDATE nodes_fts SET
    node_id = new.node_id,
    trace_id = new.trace_id,
    type = new.type,
    summary = new.summary
  WHERE rowid = old.rowid;
END;
