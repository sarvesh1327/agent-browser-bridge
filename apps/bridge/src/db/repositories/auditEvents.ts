import type Database from 'better-sqlite3';
import { v7 as uuidv7 } from 'uuid';
import type { AuditEvent, AuditEventType, AuditActor, ActionClass } from '@agent-bridge/common';

export class AuditEventsRepository {
  constructor(private db: Database.Database) {}

  create(event: {
    runId?: string;
    eventType: AuditEventType;
    actor: AuditActor;
    itemId?: string;
    actionClass?: ActionClass;
    payloadHash?: string;
    metadataJson?: string;
  }): AuditEvent {
    const id = uuidv7();
    const now = new Date().toISOString();

    this.db.prepare(`
      INSERT INTO audit_events (id, run_id, event_type, actor, item_id, action_class, payload_hash, metadata_json, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      event.runId || null,
      event.eventType,
      event.actor,
      event.itemId || null,
      event.actionClass || null,
      event.payloadHash || null,
      event.metadataJson || null,
      now
    );

    return {
      id,
      ...event,
      createdAt: now,
    };
  }

  list(limit = 100): AuditEvent[] {
    const rows = this.db.prepare(
      'SELECT * FROM audit_events ORDER BY created_at DESC LIMIT ?'
    ).all(limit) as any[];
    return rows.map(this.rowToEvent);
  }

  private rowToEvent(row: any): AuditEvent {
    return {
      id: row.id,
      runId: row.run_id || undefined,
      eventType: row.event_type,
      actor: row.actor,
      itemId: row.item_id || undefined,
      actionClass: row.action_class || undefined,
      payloadHash: row.payload_hash || undefined,
      metadataJson: row.metadata_json || undefined,
      createdAt: row.created_at,
    };
  }
}
