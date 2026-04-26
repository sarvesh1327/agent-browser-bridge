import type Database from 'better-sqlite3';
import { v7 as uuidv7 } from 'uuid';

export type WebhookDeliveryStatus = 'pending' | 'success' | 'failed';

export interface WebhookDeliveryRecord {
  id: string;
  eventId: string;
  eventType: string;
  occurredAt: string;
  url: string;
  status: WebhookDeliveryStatus;
  attemptCount: number;
  lastAttemptAt?: string;
  lastError?: string;
  createdAt: string;
}

export class WebhookDeliveriesRepository {
  constructor(private db: Database.Database) {}

  create(record: Omit<WebhookDeliveryRecord, 'id' | 'attemptCount' | 'createdAt' | 'status'> & { status?: WebhookDeliveryStatus }): WebhookDeliveryRecord {
    const id = uuidv7();
    const createdAt = new Date().toISOString();
    const status = record.status || 'pending';

    this.db.prepare(
      `INSERT INTO webhook_deliveries (id, event_id, event_type, occurred_at, url, status, attempt_count, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 0, ?)`
    ).run(id, record.eventId, record.eventType, record.occurredAt, record.url, status, createdAt);

    return { id, attemptCount: 0, createdAt, status, ...record };
  }

  recordAttempt(id: string, ok: boolean, error?: string) {
    const now = new Date().toISOString();
    if (ok) {
      this.db.prepare(
        `UPDATE webhook_deliveries
         SET status = 'success', attempt_count = attempt_count + 1, last_attempt_at = ?, last_error = NULL
         WHERE id = ?`
      ).run(now, id);
    } else {
      this.db.prepare(
        `UPDATE webhook_deliveries
         SET status = 'failed', attempt_count = attempt_count + 1, last_attempt_at = ?, last_error = ?
         WHERE id = ?`
      ).run(now, id, error || 'unknown_error');
    }
  }
}

