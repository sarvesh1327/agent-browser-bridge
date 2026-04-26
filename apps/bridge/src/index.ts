import 'dotenv/config';
import { createServer } from './server/httpServer.js';
import { createDatabase } from './db/client.js';
import { runMigrations } from './db/migrations/index.js';
import { DEFAULT_BRIDGE_HOST, DEFAULT_BRIDGE_PORT } from '@agent-bridge/common';

const host = process.env.BRIDGE_HOST || DEFAULT_BRIDGE_HOST;
const port = parseInt(process.env.BRIDGE_PORT || String(DEFAULT_BRIDGE_PORT), 10);
const dbPath = process.env.BRIDGE_DB_PATH || './bridge.db';
const workspaceDir = process.env.BRIDGE_WORKSPACE_DIR || './workspace';

// Enforce loopback binding — never allow 0.0.0.0
if (host !== '127.0.0.1' && host !== 'localhost') {
  console.error(`SECURITY: Bridge must bind to 127.0.0.1, refusing to bind to ${host}`);
  process.exit(1);
}

async function main() {
  console.log('Agent Browser Bridge starting...');

  // Initialize database
  const db = createDatabase(dbPath);
  runMigrations(db);
  console.log(`Database initialized at ${dbPath}`);

  // Start HTTP server
  const app = createServer(db, workspaceDir);
  app.listen(port, host, () => {
    console.log(`Bridge listening on http://${host}:${port}`);
    console.log(`Workspace directory: ${workspaceDir}`);
  });
}

main().catch((err) => {
  console.error('Bridge failed to start:', err);
  process.exit(1);
});
