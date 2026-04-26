import type Database from 'better-sqlite3';
import { v7 as uuidv7 } from 'uuid';
import type { Item, CapturePayload } from '@agent-bridge/common';

export class ItemsRepository {
  constructor(private db: Database.Database) {}

  create(payload: CapturePayload): Item {
    const id = uuidv7();
    const now = new Date().toISOString();

    this.db.prepare(`
      INSERT INTO items (id, source_type, source_uri, external_id, domain, title, author, captured_at, raw_text, raw_json, clean_json, redaction_summary_json, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      payload.sourceType,
      payload.sourceUri,
      null,
      payload.domain || null,
      payload.title || null,
      payload.author || null,
      payload.capturedAt,
      payload.rawText,
      payload.rawJson ? JSON.stringify(payload.rawJson) : null,
      payload.cleanCapture ? JSON.stringify(payload.cleanCapture) : null,
      payload.redactionSummary ? JSON.stringify(payload.redactionSummary) : null,
      'new'
    );

    return {
      id,
      sourceType: payload.sourceType,
      sourceUri: payload.sourceUri,
      domain: payload.domain,
      title: payload.title,
      author: payload.author,
      capturedAt: payload.capturedAt,
      rawText: payload.rawText,
      rawJson: payload.rawJson,
      cleanCapture: payload.cleanCapture as any,
      redactionSummary: payload.redactionSummary as any,
      status: 'new',
    };
  }

  getById(id: string): Item | null {
    const row = this.db.prepare('SELECT * FROM items WHERE id = ?').get(id) as any;
    if (!row) return null;
    return this.rowToItem(row);
  }

  list(options: { status?: string; limit?: number; offset?: number } = {}): Item[] {
    const { status, limit = 50, offset = 0 } = options;
    let sql = 'SELECT * FROM items';
    const params: any[] = [];

    if (status) {
      sql += ' WHERE status = ?';
      params.push(status);
    }

    sql += ' ORDER BY captured_at DESC LIMIT ? OFFSET ?';
    params.push(limit, offset);

    const rows = this.db.prepare(sql).all(...params) as any[];
    return rows.map(this.rowToItem);
  }

  updateStatus(id: string, status: string) {
    this.db.prepare('UPDATE items SET status = ? WHERE id = ?').run(status, id);
  }

  private rowToItem(row: any): Item {
    return {
      id: row.id,
      sourceType: row.source_type,
      sourceUri: row.source_uri,
      externalId: row.external_id || undefined,
      domain: row.domain || undefined,
      title: row.title || undefined,
      author: row.author || undefined,
      capturedAt: row.captured_at,
      rawText: row.raw_text || undefined,
      rawJson: row.raw_json ? JSON.parse(row.raw_json) : undefined,
      cleanCapture: row.clean_json ? JSON.parse(row.clean_json) : undefined,
      redactionSummary: row.redaction_summary_json ? JSON.parse(row.redaction_summary_json) : undefined,
      status: row.status,
    };
  }
}
