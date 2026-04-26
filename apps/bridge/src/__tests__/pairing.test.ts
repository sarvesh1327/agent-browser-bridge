import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import Database from 'better-sqlite3';
import { PairingManager } from '../auth/pairing.js';
import { PairedClientsRepository } from '../db/repositories/pairedClients.js';

describe('PairingManager', () => {
  let db: Database.Database;
  let repo: PairedClientsRepository;
  let manager: PairingManager;

  beforeEach(() => {
    db = new Database(':memory:');
    db.exec(`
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
    `);
    repo = new PairedClientsRepository(db);
    manager = new PairingManager(repo);
  });

  afterEach(() => {
    db.close();
  });

  it('generates pairing code and session', () => {
    const result = manager.startPairing('test-ext-id', 'Test Client');
    expect(result.pairingCode).toHaveLength(6);
    expect(result.pairingSessionId).toBeTruthy();
    expect(result.expiresAt).toBeTruthy();
  });

  it('confirms pairing with correct code', () => {
    const start = manager.startPairing('test-ext-id', 'Test Client');
    const confirm = manager.confirmPairing(start.pairingSessionId, start.pairingCode);
    expect(confirm).not.toBeNull();
    expect(confirm!.accessToken).toBeTruthy();
    expect(confirm!.bridgeId).toBeTruthy();
  });

  it('rejects wrong pairing code', () => {
    const start = manager.startPairing('test-ext-id', 'Test Client');
    const confirm = manager.confirmPairing(start.pairingSessionId, '000000');
    if (start.pairingCode !== '000000') {
      expect(confirm).toBeNull();
    }
  });

  it('rejects invalid session ID', () => {
    const confirm = manager.confirmPairing('nonexistent', '123456');
    expect(confirm).toBeNull();
  });

  it('validates issued token', () => {
    const start = manager.startPairing('test-ext-id', 'Test Client');
    const confirm = manager.confirmPairing(start.pairingSessionId, start.pairingCode);
    expect(confirm).not.toBeNull();

    const client = manager.validateToken(confirm!.accessToken);
    expect(client).not.toBeNull();
    expect(client!.extension_id).toBe('test-ext-id');
  });

  it('rejects invalid token', () => {
    expect(manager.validateToken('invalid-token')).toBeNull();
  });

  it('reports paired status correctly', () => {
    expect(manager.isPaired()).toBe(false);
    const start = manager.startPairing('test-ext-id', 'Test Client');
    manager.confirmPairing(start.pairingSessionId, start.pairingCode);
    expect(manager.isPaired()).toBe(true);
  });

  it('prevents double confirmation', () => {
    const start = manager.startPairing('test-ext-id', 'Test Client');
    manager.confirmPairing(start.pairingSessionId, start.pairingCode);
    const second = manager.confirmPairing(start.pairingSessionId, start.pairingCode);
    expect(second).toBeNull();
  });
});
