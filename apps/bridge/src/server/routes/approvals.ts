import { Router } from 'express';
import { ApprovalResponseSchema } from '@agent-bridge/common';
import type { ApprovalsRepository } from '../../db/repositories/approvals.js';
import type { ProposalsRepository } from '../../db/repositories/proposals.js';
import type { ItemsRepository } from '../../db/repositories/items.js';
import type { AuditLogger } from '../../audit/auditLogger.js';
import type { WebhookDispatchInput } from '../webhooks.js';
import { requireScopes } from '../../auth/tokens.js';
import { ArtifactWriter } from '../../artifacts/artifactWriter.js';

export function createApprovalRoutes(
  approvalsRepo: ApprovalsRepository,
  proposalsRepo: ProposalsRepository,
  itemsRepo: ItemsRepository,
  auditLogger: AuditLogger,
  dispatchWebhook: (input: WebhookDispatchInput) => Promise<void>,
  workspaceDir: string,
): Router {
  const router = Router();
  const artifactWriter = new ArtifactWriter(workspaceDir);

  /**
   * GET /api/approvals
   * List approvals, optionally filtered by decision status.
   */
  router.get('/approvals', requireScopes(['approval:read']), (req, res) => {
    const decision = (req.query.decision as string) || 'pending';
    const approvals = approvalsRepo.listByDecision(decision as any).map(a => {
      if (!a.proposalId) return a;
      const proposal = proposalsRepo.getById(a.proposalId);
      const item = proposal ? itemsRepo.getById(proposal.itemId) : null;
      const previewPaths = proposal && item ? artifactWriter.previewPaths(proposal, item) : undefined;
      return {
        ...a,
        proposal: proposal ? { id: proposal.id, proposalType: proposal.proposalType, title: proposal.title, itemId: proposal.itemId } : undefined,
        item: item ? { sourceUri: item.sourceUri, domain: item.domain, title: item.title } : undefined,
        previewPaths,
      };
    });
    res.json({ approvals });
  });

  /**
   * POST /api/approvals/:id/respond
   * Respond to a pending approval with allow_once, allow_run, or deny.
   */
  router.post('/approvals/:id/respond', requireScopes(['approval:respond']), (req, res) => {
    const parsed = ApprovalResponseSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid approval response', details: parsed.error.issues });
      return;
    }

    const client = (req as any).pairedClient as { client_type?: string; client_name?: string } | undefined;
    if (client?.client_type === 'mcp_agent') {
      auditLogger.log('scope_denied', 'mcp_agent', {
        metadata: { reason: 'mcp_agent cannot respond to approvals' },
      });
      res.status(403).json({ error: 'mcp_agent tokens cannot approve/reject' });
      return;
    }

    const approval = approvalsRepo.getById(req.params.id);
    if (!approval) {
      res.status(404).json({ error: 'Approval not found' });
      return;
    }

    if (approval.decision !== 'pending') {
      res.status(409).json({ error: 'Approval already decided' });
      return;
    }

    if (parsed.data.editedSpecMd && approval.proposalId) {
      const proposal = proposalsRepo.getById(approval.proposalId);
      if (proposal) {
        proposalsRepo.updateStatus(proposal.id, proposal.status, parsed.data.editedSpecMd);
      }
    }

    approvalsRepo.respond(req.params.id, parsed.data.decision);
    auditLogger.logApprovalDecision(req.params.id, parsed.data.decision, 'user');

    console.log(`🗳️  Approval ${req.params.id}: ${parsed.data.decision}`);

    if (approval.proposalId) {
      const proposal = proposalsRepo.getById(approval.proposalId);
      if (proposal) {
        if (parsed.data.decision === 'allow_once' || parsed.data.decision === 'allow_run') {
          proposalsRepo.updateStatus(proposal.id, 'approved');
          dispatchWebhook({
            eventType: 'bridge.approval_allowed',
            payload: {
              approvalId: approval.id,
              proposalId: proposal.id,
              itemId: proposal.itemId,
              proposalType: proposal.proposalType,
              decision: parsed.data.decision,
            },
          });
        } else if (parsed.data.decision === 'deny') {
          proposalsRepo.updateStatus(proposal.id, 'rejected');
        }
      }
    }

  res.json({
      approvalId: req.params.id,
      decision: parsed.data.decision,
    });
  });

  return router;
}
