import { Router } from 'express';
import { CapturePayloadSchema } from '@agent-bridge/common';
import type { ItemsRepository } from '../../db/repositories/items.js';
import type { AuditLogger } from '../../audit/auditLogger.js';
import type { WebhookDispatchInput } from '../webhooks.js';
import { redactUnknown, finalizeSummary } from '../../security/redaction.js';
import { requireScopes } from '../../auth/tokens.js';

export function createCaptureRoutes(
  itemsRepo: ItemsRepository,
  auditLogger: AuditLogger,
  dispatchWebhook: (input: WebhookDispatchInput) => Promise<void>,
): Router {
  const router = Router();

  /**
   * POST /api/captures
   * Store a captured item from the extension.
   */
  router.post('/captures', requireScopes(['capture:write']), (req, res) => {
    const parsed = CapturePayloadSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid capture payload', details: parsed.error.issues });
      return;
    }

    // SECURITY: redact server-side before persistence/logging/webhooks.
    const redactionState = { applied: false, rules: new Map<string, number>() };
    const redactedPayload = {
      ...parsed.data,
      rawText: redactUnknown(parsed.data.rawText, redactionState) as string,
      rawJson: parsed.data.rawJson ? (redactUnknown(parsed.data.rawJson, redactionState) as any) : undefined,
      cleanCapture: parsed.data.cleanCapture ? (redactUnknown(parsed.data.cleanCapture, redactionState) as any) : undefined,
      redactionSummary: finalizeSummary(redactionState),
    };

    const item = itemsRepo.create(redactedPayload);
    auditLogger.log('capture_redacted', 'system', {
      itemId: item.id,
      metadata: { redaction: redactedPayload.redactionSummary },
    });
    auditLogger.logCaptureReceived(item.id, 'extension', {
      sourceType: redactedPayload.sourceType,
      sourceUri: redactedPayload.sourceUri,
      domain: redactedPayload.domain,
      title: redactedPayload.title,
      capturedAt: redactedPayload.capturedAt,
      redactionSummary: redactedPayload.redactionSummary,
    });

    // Fire webhook asynchronously without blocking response
    dispatchWebhook({
      eventType: 'bridge.item_captured',
      payload: {
        itemId: item.id,
        sourceUri: item.sourceUri,
        domain: item.domain,
        title: item.title,
        sourceType: item.sourceType,
        capturedAt: item.capturedAt,
      },
    });

    console.log(`📥 Captured: "${item.title || item.sourceUri}" [${item.sourceType}]`);

    res.status(201).json({
      itemId: item.id,
      status: item.status,
    });
  });

  return router;
}
