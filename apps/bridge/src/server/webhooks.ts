import crypto from 'node:crypto';
import type Database from 'better-sqlite3';
import { v7 as uuidv7 } from 'uuid';
import type { AuditLogger } from '../audit/auditLogger.js';
import { WebhookEnvelopeSchema } from '@agent-bridge/common';
import { WebhookDeliveriesRepository } from '../db/repositories/webhookDeliveries.js';

export type WebhookDispatchInput = { eventType: string; payload: unknown };

export function createWebhookDispatcher(db: Database.Database, auditLogger: AuditLogger, bridgeId: string) {
  const webhookUrl = process.env.WEBHOOK_URL;
  const webhookSecret = process.env.WEBHOOK_SECRET;
  const deliveriesRepo = new WebhookDeliveriesRepository(db);

  if (!webhookUrl) {
    return async (_input: WebhookDispatchInput): Promise<void> => {
      // no-op
    };
  }

  if (!webhookSecret) {
    throw new Error('WEBHOOK_URL is set but WEBHOOK_SECRET is missing');
  }

  return async (input: WebhookDispatchInput): Promise<void> => {
    const occurredAt = new Date().toISOString();
    const eventId = uuidv7();
    const envelope = {
      eventId,
      eventType: input.eventType as any,
      occurredAt,
      bridgeId,
      payload: input.payload,
    };

    const parsed = WebhookEnvelopeSchema.safeParse(envelope);
    if (!parsed.success) {
      auditLogger.log('webhook_failed', 'system', {
        metadata: { reason: 'invalid_envelope', issues: parsed.error.issues, eventType: input.eventType },
      });
      return;
    }

    const delivery = deliveriesRepo.create({
      eventId,
      eventType: input.eventType,
      occurredAt,
      url: webhookUrl,
    });

    const rawBody = JSON.stringify(envelope);
    const timestamp = Math.floor(Date.now() / 1000).toString();
    const signature = crypto.createHmac('sha256', webhookSecret).update(`${timestamp}.${rawBody}`).digest('hex');

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'X-Agent-Bridge-Event': input.eventType,
      'X-Agent-Bridge-Delivery': delivery.id,
      'X-Agent-Bridge-Timestamp': timestamp,
      'X-Agent-Bridge-Signature': `v1=${signature}`,
    };

    // Retry transient failures a few times with short backoff.
    const attempts = [0, 250, 750];
    for (let i = 0; i < attempts.length; i++) {
      if (attempts[i] > 0) await new Promise(r => setTimeout(r, attempts[i]));
      try {
        const resp = await fetch(webhookUrl, { method: 'POST', headers, body: rawBody });
        if (resp.ok) {
          deliveriesRepo.recordAttempt(delivery.id, true);
          auditLogger.log('webhook_dispatched', 'system', { metadata: { eventType: input.eventType, deliveryId: delivery.id } });
          return;
        }
        const msg = `http_${resp.status}`;
        if (i === attempts.length - 1) {
          deliveriesRepo.recordAttempt(delivery.id, false, msg);
          auditLogger.log('webhook_failed', 'system', { metadata: { eventType: input.eventType, deliveryId: delivery.id, error: msg } });
        }
      } catch (e) {
        const msg = e instanceof Error ? e.message : 'unknown_error';
        if (i === attempts.length - 1) {
          deliveriesRepo.recordAttempt(delivery.id, false, msg);
          auditLogger.log('webhook_failed', 'system', { metadata: { eventType: input.eventType, deliveryId: delivery.id, error: msg } });
        }
      }
    }
  };
}
