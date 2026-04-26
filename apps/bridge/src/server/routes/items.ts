import { Router } from 'express';
import type { ItemsRepository } from '../../db/repositories/items.js';
import type { ClassificationsRepository } from '../../db/repositories/classifications.js';
import type { ScoresRepository } from '../../db/repositories/scores.js';
import type { AuditLogger } from '../../audit/auditLogger.js';
import { classify } from '../../classifiers/classifier.js';
import { computeScore } from '../../classifiers/scorer.js';
import { requireScopes } from '../../auth/tokens.js';

export function createItemRoutes(
  itemsRepo: ItemsRepository,
  classificationsRepo: ClassificationsRepository,
  scoresRepo: ScoresRepository,
  auditLogger: AuditLogger,
): Router {
  const router = Router();

  /**
   * GET /api/items
   * List items with optional status filter.
   */
  router.get('/items', requireScopes(['item:read']), (req, res) => {
    const status = req.query.status as string | undefined;
    const limit = parseInt(req.query.limit as string || '50', 10);
    const offset = parseInt(req.query.offset as string || '0', 10);

    const items = itemsRepo.list({ status, limit, offset });
    res.json({ items });
  });

  /**
   * GET /api/items/:id
   * Get a single item with its classification and score.
   */
  router.get('/items/:id', requireScopes(['item:read']), (req, res) => {
    const item = itemsRepo.getById(req.params.id);
    if (!item) {
      res.status(404).json({ error: 'Item not found' });
      return;
    }

    const classification = classificationsRepo.getByItemId(item.id);
    const score = scoresRepo.getByItemId(item.id);

    res.json({ item, classification, score });
  });

  /**
   * POST /api/items/:id/classify
   * Classify and score an item.
   */
  router.post('/items/:id/classify', requireScopes(['item:read']), async (req, res) => {
    try {
      const item = itemsRepo.getById(req.params.id);
      if (!item) {
        res.status(404).json({ error: 'Item not found' });
        return;
      }

      // Classify the item
      const classification = classify(item);
      const storedClassification = classificationsRepo.create(item.id, classification);
      auditLogger.logItemClassified(item.id, classification);

      // Score the item
      const score = computeScore(classification, item);
      const storedScore = scoresRepo.create(item.id, score);
      auditLogger.logScoreCreated(item.id, score);

      // Update item status
      itemsRepo.updateStatus(item.id, 'classified');

      console.log(`🏷️  Classified: "${item.title}" → ${classification.contentKind} / ${classification.deliverableKind} (score: ${score.total.toFixed(2)})`);

      res.json({
        itemId: item.id,
        classification: storedClassification,
        score: storedScore,
      });
    } catch (err) {
      console.error('Classification error:', err);
      res.status(500).json({ error: 'Classification failed' });
    }
  });

  return router;
}
