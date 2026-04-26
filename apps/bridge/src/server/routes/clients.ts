import { Router } from 'express';
import crypto from 'node:crypto';
import type { PairedClientsRepository } from '../../db/repositories/pairedClients.js';
import type { AuditLogger } from '../../audit/auditLogger.js';
import { hashToken } from '../../auth/pairing.js';
import { requireScopes } from '../../auth/tokens.js';

export function createClientAdminRoutes(repo: PairedClientsRepository, auditLogger: AuditLogger): Router {
  const router = Router();

  router.get('/clients', requireScopes(['client:admin']), (_req, res) => {
    const clients = repo.listAll().map(c => ({
      id: c.id,
      extensionId: c.extension_id,
      clientName: c.client_name,
      clientType: c.client_type,
      scopes: JSON.parse(c.scopes_json || '[]'),
      createdAt: c.created_at,
      lastSeenAt: c.last_seen_at,
      revokedAt: c.revoked_at,
    }));
    res.json({ clients });
  });

  router.post('/clients/:id/revoke', requireScopes(['client:admin']), (req, res) => {
    const client = repo.getById(req.params.id);
    if (!client) {
      res.status(404).json({ error: 'Client not found' });
      return;
    }
    repo.revoke(client.id);
    auditLogger.log('client_revoked', 'system', { metadata: { clientId: client.id } });
    res.json({ ok: true });
  });

  router.post('/tokens/rotate', requireScopes(['client:admin']), (req, res) => {
    const { clientId } = req.body as { clientId?: string };
    if (!clientId) {
      res.status(400).json({ error: 'clientId is required' });
      return;
    }
    const client = repo.getById(clientId);
    if (!client) {
      res.status(404).json({ error: 'Client not found' });
      return;
    }
    const newToken = crypto.randomBytes(32).toString('hex');
    repo.rotateToken(client.id, hashToken(newToken));
    auditLogger.log('token_rotated', 'system', { metadata: { clientId: client.id } });
    res.json({ clientId: client.id, accessToken: newToken });
  });

  return router;
}

