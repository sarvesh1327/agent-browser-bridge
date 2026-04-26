import { Router } from 'express';
import { ApprovalResponseSchema } from '@agent-bridge/common';
import type { ApprovalsRepository } from '../../db/repositories/approvals.js';
import type { ProposalsRepository } from '../../db/repositories/proposals.js';
import type { AuditLogger } from '../../audit/auditLogger.js';
import { dispatchWebhook } from '../webhooks.js';

export function createApprovalRoutes(
  approvalsRepo: ApprovalsRepository,
  proposalsRepo: ProposalsRepository,
  auditLogger: AuditLogger,
): Router {
  const router = Router();

  /**
   * GET /api/approvals
   * List approvals, optionally filtered by decision status.
   */
  router.get('/approvals', (req, res) => {
    const decision = (req.query.decision as string) || 'pending';
    const approvals = approvalsRepo.listByDecision(decision as any);
    res.json({ approvals });
  });

  /**
   * POST /api/approvals/:id/respond
   * Respond to a pending approval with allow_once, allow_run, or deny.
   */
  router.post('/approvals/:id/respond', (req, res) => {
    const parsed = ApprovalResponseSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid approval response', details: parsed.error.issues });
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

    if (parsed.data.decision === 'allow_once' || parsed.data.decision === 'allow_run') {
      if (approval.proposalId) {
        const proposal = proposalsRepo.getById(approval.proposalId);
      if (proposal) {
        dispatchWebhook({
          event_type: 'bridge.approval_allowed',
          approvalId: approval.id,
          proposalId: proposal.id,
          itemId: proposal.itemId,
          proposalType: proposal.proposalType,
        });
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
