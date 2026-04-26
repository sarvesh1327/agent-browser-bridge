-- P0/P1 hardening: client scopes/types, clean capture, redaction, approvals consumption, webhook deliveries, artifact metadata.

-- Paired clients: support non-extension clients and scoped auth
ALTER TABLE paired_clients RENAME TO paired_clients_old;

CREATE TABLE IF NOT EXISTS paired_clients (
  id TEXT PRIMARY KEY,
  extension_id TEXT,
  client_name TEXT NOT NULL,
  client_type TEXT NOT NULL DEFAULT 'extension_user',
  scopes_json TEXT NOT NULL,
  token_hash TEXT NOT NULL,
  bridge_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  last_seen_at TEXT,
  revoked_at TEXT
);

INSERT INTO paired_clients (id, extension_id, client_name, client_type, scopes_json, token_hash, bridge_id, created_at, last_seen_at, revoked_at)
SELECT id, extension_id, client_name, 'extension_user', '["capture:write","item:read","proposal:read","approval:read","approval:respond","artifact:read"]', token_hash, bridge_id, created_at, last_seen_at, revoked_at
FROM paired_clients_old;

DROP TABLE paired_clients_old;

CREATE INDEX IF NOT EXISTS idx_paired_clients_token_hash ON paired_clients(token_hash);
CREATE INDEX IF NOT EXISTS idx_paired_clients_extension_id ON paired_clients(extension_id);

-- Items: store structured clean capture and redaction summary
ALTER TABLE items ADD COLUMN clean_json TEXT;
ALTER TABLE items ADD COLUMN redaction_summary_json TEXT;

-- Proposals: add awaiting_approval status in lifecycle
-- (no schema change needed in SQLite; values are free-form TEXT)

-- Approvals: allow_once consumption tracking
ALTER TABLE approvals ADD COLUMN consumed_at TEXT;

CREATE INDEX IF NOT EXISTS idx_approvals_proposal_id ON approvals(proposal_id);

-- Artifacts: link back to item for metadata endpoints
ALTER TABLE artifacts ADD COLUMN item_id TEXT;
CREATE INDEX IF NOT EXISTS idx_artifacts_proposal_id ON artifacts(proposal_id);

-- Webhook deliveries
CREATE TABLE IF NOT EXISTS webhook_deliveries (
  id TEXT PRIMARY KEY,
  event_id TEXT NOT NULL,
  event_type TEXT NOT NULL,
  occurred_at TEXT NOT NULL,
  url TEXT NOT NULL,
  status TEXT NOT NULL,
  attempt_count INTEGER NOT NULL DEFAULT 0,
  last_attempt_at TEXT,
  last_error TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_webhook_deliveries_event_id ON webhook_deliveries(event_id);
CREATE INDEX IF NOT EXISTS idx_webhook_deliveries_status ON webhook_deliveries(status);

