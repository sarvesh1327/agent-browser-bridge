import { Router } from 'express';
import { PairStartRequestSchema, PairConfirmRequestSchema } from '@agent-bridge/common';
import type { PairingManager } from '../../auth/pairing.js';
import type { AuditLogger } from '../../audit/auditLogger.js';

export function createPairingRoutes(pairingManager: PairingManager, auditLogger: AuditLogger): Router {
  const router = Router();

  /**
   * POST /pair/start
   * Start a new pairing session. Returns a pairing code to display.
   */
  router.post('/start', (req, res) => {
    const parsed = PairStartRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid pairing request', details: parsed.error.issues });
      return;
    }

    const { extensionId, clientName } = parsed.data;
    const result = pairingManager.startPairing(extensionId, clientName);

    auditLogger.logPairingStarted(extensionId);

    // Display pairing code in terminal for user verification
    console.log(`\n🔗 PAIRING REQUEST from "${clientName}"`);
    console.log(`   Code: ${result.pairingCode}`);
    console.log(`   Expires: ${result.expiresAt}\n`);

    res.json(result);
  });

  /**
   * POST /pair/confirm
   * Confirm pairing with the code. Returns an access token.
   */
  router.post('/confirm', (req, res) => {
    const parsed = PairConfirmRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid confirmation request', details: parsed.error.issues });
      return;
    }

    const { pairingSessionId, pairingCode } = parsed.data;
    const result = pairingManager.confirmPairing(pairingSessionId, pairingCode);

    if (!result) {
      auditLogger.logAuthFailure('Pairing confirmation failed');
      res.status(401).json({ error: 'Invalid or expired pairing session/code' });
      return;
    }

    auditLogger.logPairingConfirmed(req.body.extensionId || 'unknown');
    console.log('\n✅ Extension paired successfully!');
    console.log('🔑 YOUR BRIDGE TOKEN (for MCP and CLI):');
    console.log(`   ${result.accessToken}\n`);

    res.json(result);
  });

  return router;
}
