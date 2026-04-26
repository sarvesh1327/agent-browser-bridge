import type Database from 'better-sqlite3';

export interface PairedClientRecord {
  id: string;
  extension_id: string | null;
  client_name: string;
  client_type: 'extension_user' | 'mcp_agent' | 'cli_admin';
  scopes_json: string;
  token_hash: string;
  bridge_id: string;
  created_at: string;
  last_seen_at: string | null;
  revoked_at: string | null;
}

export class PairedClientsRepository {
  constructor(private db: Database.Database) {}

  create(client: PairedClientRecord): void {
    this.db.prepare(`
      INSERT INTO paired_clients (
        id, extension_id, client_name, client_type, scopes_json, token_hash, bridge_id, created_at
      ) VALUES (
        @id, @extension_id, @client_name, @client_type, @scopes_json, @token_hash, @bridge_id, @created_at
      )
    `).run(client);
  }

  findByTokenHash(tokenHash: string): PairedClientRecord | null {
    return this.db.prepare(`
      SELECT * FROM paired_clients
      WHERE token_hash = ? AND revoked_at IS NULL
    `).get(tokenHash) as PairedClientRecord | null;
  }

  revoke(id: string): void {
    this.db.prepare(`
      UPDATE paired_clients
      SET revoked_at = ?
      WHERE id = ?
    `).run(new Date().toISOString(), id);
  }

  getById(id: string): PairedClientRecord | null {
    return this.db.prepare('SELECT * FROM paired_clients WHERE id = ?').get(id) as PairedClientRecord | null;
  }

  rotateToken(id: string, newTokenHash: string): void {
    this.db.prepare(
      `UPDATE paired_clients
       SET token_hash = ?, revoked_at = NULL
       WHERE id = ?`
    ).run(newTokenHash, id);
  }

  listActive(): PairedClientRecord[] {
    return this.db.prepare(`
      SELECT * FROM paired_clients
      WHERE revoked_at IS NULL
    `).all() as PairedClientRecord[];
  }

  listAll(): PairedClientRecord[] {
    return this.db.prepare(`
      SELECT * FROM paired_clients
      ORDER BY created_at DESC
    `).all() as PairedClientRecord[];
  }

  touch(id: string): void {
    this.db.prepare(`
      UPDATE paired_clients
      SET last_seen_at = ?
      WHERE id = ?
    `).run(new Date().toISOString(), id);
  }
}
