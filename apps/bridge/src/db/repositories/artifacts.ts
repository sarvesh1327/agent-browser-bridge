import type Database from 'better-sqlite3';
import { v7 as uuidv7 } from 'uuid';
import type { Artifact } from '@agent-bridge/common';

export class ArtifactsRepository {
  constructor(private db: Database.Database) {}

  create(proposalId: string, itemId: string, artifactType: string, filePath: string): Artifact {
    const id = uuidv7();
    const now = new Date().toISOString();

    this.db.prepare(`
      INSERT INTO artifacts (id, proposal_id, item_id, artifact_type, path, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(id, proposalId, itemId, artifactType, filePath, now);

    return {
      id,
      proposalId,
      artifactType,
      path: filePath,
      createdAt: now,
    };
  }

  getById(id: string): Artifact | null {
    const row = this.db.prepare('SELECT * FROM artifacts WHERE id = ?').get(id) as any;
    if (!row) return null;
    return this.rowToArtifact(row);
  }

  listByProposalId(proposalId: string): Artifact[] {
    const rows = this.db.prepare(
      'SELECT * FROM artifacts WHERE proposal_id = ? ORDER BY created_at DESC'
    ).all(proposalId) as any[];
    return rows.map(this.rowToArtifact);
  }

  list(limit = 50): Artifact[] {
    const rows = this.db.prepare(
      'SELECT * FROM artifacts ORDER BY created_at DESC LIMIT ?'
    ).all(limit) as any[];
    return rows.map(this.rowToArtifact);
  }

  private rowToArtifact(row: any): Artifact {
    return {
      id: row.id,
      proposalId: row.proposal_id,
      artifactType: row.artifact_type,
      path: row.path,
      createdAt: row.created_at,
    };
  }
}
