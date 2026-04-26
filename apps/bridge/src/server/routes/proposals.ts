import { Router } from 'express';
import { ProposalCreateSchema } from '@agent-bridge/common';
import type { ProposalsRepository } from '../../db/repositories/proposals.js';
import type { ItemsRepository } from '../../db/repositories/items.js';
import type { ClassificationsRepository } from '../../db/repositories/classifications.js';
import type { ScoresRepository } from '../../db/repositories/scores.js';
import type { ApprovalsRepository } from '../../db/repositories/approvals.js';
import type { ArtifactsRepository } from '../../db/repositories/artifacts.js';
import type { AuditLogger } from '../../audit/auditLogger.js';
import type { PolicyEngine } from '../../policies/policyEngine.js';
import { generateProposalSpec } from '../../artifacts/proposalGenerator.js';
import { ArtifactWriter } from '../../artifacts/artifactWriter.js';

export function createProposalRoutes(
  proposalsRepo: ProposalsRepository,
  itemsRepo: ItemsRepository,
  classificationsRepo: ClassificationsRepository,
  scoresRepo: ScoresRepository,
  approvalsRepo: ApprovalsRepository,
  artifactsRepo: ArtifactsRepository,
  auditLogger: AuditLogger,
  policyEngine: PolicyEngine,
  workspaceDir: string,
): Router {
  const router = Router();
  const artifactWriter = new ArtifactWriter(workspaceDir);

  /**
   * POST /api/items/:id/proposals
   * Create a proposal for an artifact type.
   */
  router.post('/items/:id/proposals', (req, res) => {
    const parsed = ProposalCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid proposal request', details: parsed.error.issues });
      return;
    }

    const item = itemsRepo.getById(req.params.id);
    if (!item) {
      res.status(404).json({ error: 'Item not found' });
      return;
    }

    const classification = classificationsRepo.getByItemId(item.id);
    const score = scoresRepo.getByItemId(item.id);

    // Generate proposal spec
    const { title, specMd } = generateProposalSpec(
      parsed.data.proposalType, item, classification, score
    );

    const proposal = proposalsRepo.create(item.id, parsed.data.proposalType, title, specMd);
    auditLogger.logProposalCreated(item.id, proposal.id);

    // Create approval record
    const approval = approvalsRepo.create(
      proposal.id,
      'draft',
      item.domain,
      JSON.stringify({ proposalType: parsed.data.proposalType, itemId: item.id })
    );
    auditLogger.logApprovalCreated(approval.id, proposal.id);

    // Update item status
    itemsRepo.updateStatus(item.id, 'proposed');

    console.log(`📋 Proposal created: "${title}" [${parsed.data.proposalType}]`);

    res.status(201).json({
      proposalId: proposal.id,
      approvalId: approval.id,
      status: proposal.status,
      specMd: proposal.specMd,
    });
  });

  /**
   * POST /api/items/:id/proposals/custom
   * Create a custom proposal authored by Hermes/MCP.
   */
  router.post('/items/:id/proposals/custom', (req, res) => {
    const item = itemsRepo.getById(req.params.id);
    if (!item) {
      res.status(404).json({ error: 'Item not found' });
      return;
    }

    const { proposalType, title, specMd } = req.body;
    if (!proposalType || !title || !specMd) {
      res.status(400).json({ error: 'Missing required fields' });
      return;
    }

    const proposal = proposalsRepo.create(item.id, proposalType, title, specMd);
    auditLogger.logProposalCreated(item.id, proposal.id);

    // Create approval record for the custom proposal
    const approval = approvalsRepo.create(
      proposal.id,
      'draft',
      item.domain,
      JSON.stringify({ proposalType, itemId: item.id })
    );
    auditLogger.logApprovalCreated(approval.id, proposal.id);

    // Update item status
    itemsRepo.updateStatus(item.id, 'proposed');

    console.log(`📋 Custom proposal created: "${title}" [${proposalType}]`);

    res.status(201).json({
      proposal: {
        id: proposal.id,
        itemId: item.id,
        proposalType,
        title,
        specMd,
        status: 'awaiting_approval',
        createdAt: proposal.createdAt,
      },
      approval: {
        id: approval.id,
        actionClass: 'draft',
        decision: 'pending',
      }
    });
  });

  /**
   * GET /api/proposals/:id
   * Get proposal details.
   */
  router.get('/proposals/:id', (req, res) => {
    const proposal = proposalsRepo.getById(req.params.id);
    if (!proposal) {
      res.status(404).json({ error: 'Proposal not found' });
      return;
    }
    res.json({ proposal });
  });

  /**
   * POST /api/proposals/:id/build
   * Build artifact from an approved proposal.
   */
  router.post('/proposals/:id/build', (req, res) => {
    const proposal = proposalsRepo.getById(req.params.id);
    if (!proposal) {
      res.status(404).json({ error: 'Proposal not found' });
      return;
    }

    // Check policy
    const policyResult = policyEngine.evaluate({
      actionClass: 'draft',
      domain: undefined,
      actor: 'user',
      payload: { proposalId: proposal.id },
    });

    if (policyResult.kind === 'deny') {
      auditLogger.logPolicyDenial('draft', policyResult.reason, 'user');
      res.status(403).json({ error: policyResult.reason });
      return;
    }

    // Check if there's an approval for this proposal
    if (policyResult.kind === 'requires_approval') {
      const approvals = approvalsRepo.listByDecision('allow_once')
        .concat(approvalsRepo.listByDecision('allow_run'));
      const hasApproval = approvals.some(a => a.proposalId === proposal.id);

      if (!hasApproval) {
        res.status(403).json({
          error: 'Proposal requires approval before building',
          approvalRequired: true,
        });
        return;
      }
    }

    // Get item for artifact generation
    const item = itemsRepo.getById(proposal.itemId);
    if (!item) {
      res.status(404).json({ error: 'Associated item not found' });
      return;
    }

    const classification = classificationsRepo.getByItemId(item.id);
    const score = scoresRepo.getByItemId(item.id);

    // Write artifact files
    const paths = artifactWriter.write(proposal, item, classification, score);

    // Record artifacts in DB
    const artifacts = paths.map(p =>
      artifactsRepo.create(proposal.id, proposal.proposalType, p)
    );

    // Update statuses
    proposalsRepo.updateStatus(proposal.id, 'built');
    itemsRepo.updateStatus(item.id, 'built');

    auditLogger.logArtifactWritten(item.id, paths.join(', '));

    console.log(`✅ Artifact built: ${paths.join(', ')}`);

    res.json({
      artifactIds: artifacts.map(a => a.id),
      paths,
    });
  });

  return router;
}
