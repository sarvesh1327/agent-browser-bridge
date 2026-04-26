import type Database from 'better-sqlite3';
import type { StoredClassification, Classification } from '@agent-bridge/common';

export class ClassificationsRepository {
  constructor(private db: Database.Database) {}

  create(itemId: string, classification: Classification): StoredClassification {
    const now = new Date().toISOString();

    this.db.prepare(`
      INSERT OR REPLACE INTO classifications (item_id, content_kind, deliverable_kind, technical_domain, confidence, rationale, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(
      itemId,
      classification.contentKind,
      classification.deliverableKind,
      classification.technicalDomain || null,
      classification.confidence,
      classification.rationale,
      now
    );

    return {
      ...classification,
      itemId,
      createdAt: now,
    };
  }

  getByItemId(itemId: string): StoredClassification | null {
    const row = this.db.prepare('SELECT * FROM classifications WHERE item_id = ?').get(itemId) as any;
    if (!row) return null;
    return {
      itemId: row.item_id,
      contentKind: row.content_kind,
      deliverableKind: row.deliverable_kind,
      technicalDomain: row.technical_domain || undefined,
      confidence: row.confidence,
      rationale: row.rationale,
      createdAt: row.created_at,
    };
  }
}
