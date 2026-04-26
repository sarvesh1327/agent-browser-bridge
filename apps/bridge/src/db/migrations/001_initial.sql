-- Initial schema for Agent Browser Bridge
-- All IDs are UUIDv7 text. Timestamps are ISO 8601 strings.

CREATE TABLE IF NOT EXISTS items (
  id TEXT PRIMARY KEY,
  source_type TEXT NOT NULL,
  source_uri TEXT NOT NULL,
  external_id TEXT,
  domain TEXT,
  title TEXT,
  author TEXT,
  captured_at TEXT NOT NULL,
  raw_text TEXT,
  raw_json TEXT,
  status TEXT NOT NULL DEFAULT 'new'
);

CREATE TABLE IF NOT EXISTS classifications (
  item_id TEXT PRIMARY KEY,
  content_kind TEXT NOT NULL,
  deliverable_kind TEXT NOT NULL,
  technical_domain TEXT,
  confidence REAL NOT NULL,
  rationale TEXT NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY(item_id) REFERENCES items(id)
);

CREATE TABLE IF NOT EXISTS scores (
  item_id TEXT PRIMARY KEY,
  actionability REAL NOT NULL,
  reproducibility REAL NOT NULL,
  novelty REAL NOT NULL,
  credibility REAL NOT NULL,
  personal_fit REAL NOT NULL,
  hype_penalty REAL NOT NULL,
  total REAL NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY(item_id) REFERENCES items(id)
);

CREATE TABLE IF NOT EXISTS proposals (
  id TEXT PRIMARY KEY,
  item_id TEXT NOT NULL,
  proposal_type TEXT NOT NULL,
  title TEXT NOT NULL,
  spec_md TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft',
  created_at TEXT NOT NULL,
  FOREIGN KEY(item_id) REFERENCES items(id)
);

CREATE TABLE IF NOT EXISTS approvals (
  id TEXT PRIMARY KEY,
  proposal_id TEXT,
  action_class TEXT NOT NULL,
  domain_scope TEXT,
  payload_json TEXT NOT NULL,
  decision TEXT NOT NULL DEFAULT 'pending',
  created_at TEXT NOT NULL,
  decided_at TEXT,
  FOREIGN KEY(proposal_id) REFERENCES proposals(id)
);

CREATE TABLE IF NOT EXISTS artifacts (
  id TEXT PRIMARY KEY,
  proposal_id TEXT NOT NULL,
  artifact_type TEXT NOT NULL,
  path TEXT NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY(proposal_id) REFERENCES proposals(id)
);

CREATE TABLE IF NOT EXISTS runs (
  id TEXT PRIMARY KEY,
  trigger_type TEXT NOT NULL,
  item_id TEXT,
  agent_name TEXT,
  started_at TEXT NOT NULL,
  finished_at TEXT,
  outcome TEXT,
  log_path TEXT,
  FOREIGN KEY(item_id) REFERENCES items(id)
);

CREATE TABLE IF NOT EXISTS audit_events (
  id TEXT PRIMARY KEY,
  run_id TEXT,
  event_type TEXT NOT NULL,
  actor TEXT NOT NULL,
  item_id TEXT,
  action_class TEXT,
  payload_hash TEXT,
  metadata_json TEXT,
  created_at TEXT NOT NULL,
  FOREIGN KEY(run_id) REFERENCES runs(id),
  FOREIGN KEY(item_id) REFERENCES items(id)
);

CREATE INDEX IF NOT EXISTS idx_items_source_type ON items(source_type);
CREATE INDEX IF NOT EXISTS idx_items_domain ON items(domain);
CREATE INDEX IF NOT EXISTS idx_items_status ON items(status);
CREATE INDEX IF NOT EXISTS idx_approvals_decision ON approvals(decision);
CREATE INDEX IF NOT EXISTS idx_audit_created_at ON audit_events(created_at);
