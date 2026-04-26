CREATE TABLE IF NOT EXISTS paired_clients (
  id TEXT PRIMARY KEY,
  extension_id TEXT NOT NULL,
  client_name TEXT NOT NULL,
  token_hash TEXT NOT NULL,
  bridge_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  last_seen_at TEXT,
  revoked_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_paired_clients_token_hash
  ON paired_clients(token_hash);

CREATE INDEX IF NOT EXISTS idx_paired_clients_extension_id
  ON paired_clients(extension_id);
