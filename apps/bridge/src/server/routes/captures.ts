import { Router } from 'express';
import { CapturePayloadSchema } from '@agent-bridge/common';
import type { ItemsRepository } from '../../db/repositories/items.js';
import type { AuditLogger } from '../../audit/auditLogger.js';
import { dispatchWebhook } from '../webhooks.js';

export function createCaptureRoutes(itemsRepo: ItemsRepository, auditLogger: AuditLogger): Router {
  const router = Router();

  /**
   * POST /api/captures
   * Store a captured item from the extension.
   */
  router.post('/captures', (req, res) => {
    const parsed = CapturePayloadSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid capture payload', details: parsed.error.issues });
      return;
    }

    const item = itemsRepo.create(parsed.data);
    auditLogger.logCaptureReceived(item.id, 'extension', parsed.data);

    // Fire webhook asynchronously without blocking response
    dispatchWebhook({
      event_type: 'bridge.item_captured',
      itemId: item.id,
      sourceUri: item.sourceUri,
      domain: item.domain,
    });

    console.log(`📥 Captured: "${item.title || item.sourceUri}" [${item.sourceType}]`);

    res.status(201).json({
      itemId: item.id,
      status: item.status,
    });
  });

  return router;
}
