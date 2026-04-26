import { Router } from 'express';
import { ProposalCreateSchema, CustomProposalCreateSchema } from '@agent-bridge/common';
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
import { requireScopes } from '../../auth/tokens.js';
import { validateCustomProposalSpec } from '../../artifacts/proposalValidation.js';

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
  router.post('/items/:id/proposals', requireScopes(['proposal:create']), (req, res) => {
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
  router.post('/items/:id/proposals/custom', requireScopes(['proposal:create']), (req, res) => {
    const item = itemsRepo.getById(req.params.id);
    if (!item) {
      res.status(404).json({ error: 'Item not found' });
      return;
    }

    const parsed = CustomProposalCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid custom proposal', details: parsed.error.issues });
      return;
    }

    const v = validateCustomProposalSpec(parsed.data.proposalType, parsed.data.title, parsed.data.specMd);
    if (!v.ok) {
      res.status(400).json({
        error: 'Custom proposal validation failed',
        requiredSections: v.requiredSections,
        missingSections: v.missingSections,
        errors: v.errors,
      });
      return;
    }

    const proposal = proposalsRepo.create(item.id, parsed.data.proposalType, parsed.data.title, parsed.data.specMd);
    auditLogger.logProposalCreated(item.id, proposal.id);

    // Create approval record for the custom proposal
    const approval = approvalsRepo.create(
      proposal.id,
      'draft',
      item.domain,
      JSON.stringify({ proposalType: parsed.data.proposalType, itemId: item.id })
    );
    auditLogger.logApprovalCreated(approval.id, proposal.id);

    // Update item status
    itemsRepo.updateStatus(item.id, 'proposed');

    console.log(`📋 Custom proposal created: "${parsed.data.title}" [${parsed.data.proposalType}]`);

    res.status(201).json({
      proposal: {
        id: proposal.id,
        itemId: item.id,
        proposalType: parsed.data.proposalType,
        title: parsed.data.title,
        specMd: parsed.data.specMd,
        status: proposal.status,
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
   * POST /api/proposals/validate_custom
   * Validate a custom proposal without creating it.
   */
  router.post('/proposals/validate_custom', requireScopes(['proposal:create']), (req, res) => {
    const parsed = CustomProposalCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid custom proposal', details: parsed.error.issues });
      return;
    }
    const v = validateCustomProposalSpec(parsed.data.proposalType, parsed.data.title, parsed.data.specMd);
    res.json(v);
  });

  /**
   * GET /api/proposals/:id
   * Get proposal details.
   */
  router.get('/proposals/:id', requireScopes(['proposal:read']), (req, res) => {
    // proposal details may contain untrusted markdown; treat as data
    // (rendering safety is enforced in the extension)
    const proposal = proposalsRepo.getById(req.params.id);
    if (!proposal) {
      res.status(404).json({ error: 'Proposal not found' });
      return;
    }
    res.json({ proposal });
  });

  /**
   * GET /api/proposals/:id/artifacts
   * List artifacts built from this proposal.
   */
  router.get('/proposals/:id/artifacts', requireScopes(['artifact:read']), (req, res) => {
    const proposal = proposalsRepo.getById(req.params.id);
    if (!proposal) {
      res.status(404).json({ error: 'Proposal not found' });
      return;
    }
    const artifacts = artifactsRepo.listByProposalId(proposal.id);
    res.json({ artifacts });
  });

  /**
   * GET /api/artifacts/:id
   * Get a single artifact metadata record.
   */
  router.get('/artifacts/:id', requireScopes(['artifact:read']), (req, res) => {
    const artifact = artifactsRepo.getById(req.params.id);
    if (!artifact) {
      res.status(404).json({ error: 'Artifact not found' });
      return;
    }
    res.json({ artifact });
  });

  /**
   * POST /api/proposals/:id/build
   * Build artifact from an approved proposal.
   */
  router.post('/proposals/:id/build', requireScopes(['artifact:build']), (req, res) => {
    const proposal = proposalsRepo.getById(req.params.id);
    if (!proposal) {
      res.status(404).json({ error: 'Proposal not found' });
      return;
    }

    if (proposal.status !== 'approved') {
      auditLogger.log('artifact_build_denied', 'system', {
        metadata: { reason: 'proposal_not_approved', proposalId: proposal.id, status: proposal.status },
      });
      res.status(403).json({ error: 'Proposal must be approved before building' });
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

    // Check if there's an approval for this proposal, and consume allow_once.
    const approvals = approvalsRepo.listByDecision('allow_once')
      .concat(approvalsRepo.listByDecision('allow_run'));
    const matched = approvals.find(a => a.proposalId === proposal.id);
    if (!matched) {
      res.status(403).json({ error: 'No active approval found for this proposal' });
      return;
    }
    if (matched.decision === 'allow_once') {
      const consumed = approvalsRepo.consumeAllowOnce(matched.id);
      if (!consumed) {
        res.status(403).json({ error: 'allow_once approval already consumed; re-approve to build again' });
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
    let paths: string[];
    try {
      paths = artifactWriter.write(proposal, item, classification, score);
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Artifact write failed';
      if (msg.startsWith('File already exists:')) {
        res.status(409).json({ error: msg });
        return;
      }
      res.status(500).json({ error: msg });
      return;
    }

    // Record artifacts in DB
    const artifacts = paths.map(p =>
      artifactsRepo.create(proposal.id, item.id, proposal.proposalType, p)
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
