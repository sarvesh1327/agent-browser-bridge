import { z } from 'zod';

// ─── Action Classes ──────────────────────────────────────────────────────────

export const ActionClassSchema = z.enum([
  'read',
  'extract',
  'draft',
  'click',
  'navigate',
  'submit',
  'post',
  'dm',
  'purchase',
  'sign_transaction',
]);
export type ActionClass = z.infer<typeof ActionClassSchema>;

// ─── Capture ─────────────────────────────────────────────────────────────────

export const SourceTypeSchema = z.enum([
  'page_capture',
  'selection',
  'visible_thread',
  'x_bookmark',
  'manual',
]);
export type SourceType = z.infer<typeof SourceTypeSchema>;

export const CapturePayloadSchema = z.object({
  sourceType: SourceTypeSchema,
  sourceUri: z.string().url(),
  domain: z.string().optional(),
  title: z.string().optional(),
  author: z.string().optional(),
  rawText: z.string().max(200_000),
  rawJson: z.record(z.any()).optional(),
  cleanCapture: z.object({
    mainText: z.string().max(200_000).optional(),
    headings: z.array(z.object({ level: z.number().int().min(1).max(6), text: z.string() })).optional(),
    links: z.array(z.object({
      text: z.string(),
      href: z.string().url(),
      kind: z.enum(['source', 'docs', 'download', 'external']).optional(),
    })).optional(),
    codeBlocks: z.array(z.object({ language: z.string().optional(), text: z.string() })).optional(),
    repoMetadata: z.object({
      host: z.enum(['github', 'gitlab', 'other']),
      owner: z.string().optional(),
      repo: z.string().optional(),
      description: z.string().optional(),
      defaultBranch: z.string().optional(),
      topics: z.array(z.string()).optional(),
      stars: z.number().optional(),
      forks: z.number().optional(),
      license: z.string().optional(),
      readmeText: z.string().max(500_000).optional(),
    }).optional(),
    threadItems: z.array(z.object({
      author: z.string().optional(),
      text: z.string(),
      url: z.string().url().optional(),
      createdAt: z.string().datetime().optional(),
    })).optional(),
    extractionWarnings: z.array(z.string()).optional(),
  }).optional(),
  redactionSummary: z.object({
    applied: z.boolean(),
    rules: z.array(z.object({ name: z.string(), count: z.number() })),
  }).optional(),
  capturedAt: z.string().datetime(),
});
export type CapturePayload = z.infer<typeof CapturePayloadSchema>;

export const CaptureDraftSchema = z.object({
  mode: z.enum(["current_page", "selection", "visible_thread"]),
  url: z.string().url(),
  domain: z.string(),
  title: z.string().optional(),
  capturedAt: z.string().datetime(),
  visibleText: z.string().max(200_000),
  selectedText: z.string().optional(),
  threadItems: z.array(z.object({
    author: z.string().optional(),
    text: z.string(),
    url: z.string().optional()
  })).optional(),
  metadata: z.record(z.unknown()).optional()
});
export type CaptureDraft = z.infer<typeof CaptureDraftSchema>;


// ─── Classification ──────────────────────────────────────────────────────────

export const ContentKindSchema = z.enum([
  'tutorial',
  'workflow',
  'tool',
  'product_idea',
  'research',
  'hype',
  'noise',
]);
export type ContentKind = z.infer<typeof ContentKindSchema>;

export const DeliverableKindSchema = z.enum([
  'note',
  'research_brief',
  'skill',
  'project_seed',
  'ignore',
]);
export type DeliverableKind = z.infer<typeof DeliverableKindSchema>;

export const ClassificationSchema = z.object({
  contentKind: ContentKindSchema,
  deliverableKind: DeliverableKindSchema,
  technicalDomain: z.string().optional(),
  confidence: z.number().min(0).max(1),
  rationale: z.string(),
});
export type Classification = z.infer<typeof ClassificationSchema>;

// ─── Scoring ─────────────────────────────────────────────────────────────────

export const ScoreSchema = z.object({
  actionability: z.number().min(0).max(5),
  reproducibility: z.number().min(0).max(5),
  novelty: z.number().min(0).max(5),
  credibility: z.number().min(0).max(5),
  personalFit: z.number().min(0).max(5),
  hypePenalty: z.number().min(0).max(5),
  total: z.number(),
});
export type Score = z.infer<typeof ScoreSchema>;

// ─── Proposals ───────────────────────────────────────────────────────────────

export const ProposalTypeSchema = z.enum([
  'note',
  'research_brief',
  'skill',
  'project_seed',
]);
export type ProposalType = z.infer<typeof ProposalTypeSchema>;

export const ProposalStatusSchema = z.enum(['draft', 'awaiting_approval', 'approved', 'rejected', 'built']);
export type ProposalStatus = z.infer<typeof ProposalStatusSchema>;

export const ProposalCreateSchema = z.object({
  proposalType: ProposalTypeSchema,
});
export type ProposalCreate = z.infer<typeof ProposalCreateSchema>;

export const CustomProposalCreateSchema = z.object({
  proposalType: ProposalTypeSchema,
  title: z.string().min(1).max(200),
  specMd: z.string().min(1).max(300_000),
  rationale: z.string().max(2_000).optional(),
  tags: z.array(z.string().max(50)).max(20).optional(),
  estimatedEffort: z.string().max(200).optional(),
});
export type CustomProposalCreate = z.infer<typeof CustomProposalCreateSchema>;

// ─── Approvals ───────────────────────────────────────────────────────────────

export const ApprovalDecisionSchema = z.enum([
  'pending',
  'allow_once',
  'allow_run',
  'deny',
]);
export type ApprovalDecision = z.infer<typeof ApprovalDecisionSchema>;

export const ApprovalResponseSchema = z.object({
  decision: z.enum(['allow_once', 'allow_run', 'deny']),
  editedSpecMd: z.string().optional(),
});
export type ApprovalResponse = z.infer<typeof ApprovalResponseSchema>;

// ─── Audit Events ────────────────────────────────────────────────────────────

export const AuditEventTypeSchema = z.enum([
  'pairing_started',
  'pairing_confirmed',
  'capture_received',
  'capture_redacted',
  'item_classified',
  'score_created',
  'proposal_created',
  'approval_created',
  'approval_decision',
  'artifact_written',
  'webhook_dispatched',
  'webhook_failed',
  'client_revoked',
  'token_rotated',
  'scope_denied',
  'origin_denied',
  'artifact_build_denied',
  'policy_denial',
  'auth_failure',
  'mcp_tool_called',
]);
export type AuditEventType = z.infer<typeof AuditEventTypeSchema>;

export const AuditActorSchema = z.enum(['extension', 'mcp_agent', 'user', 'system']);
export type AuditActor = z.infer<typeof AuditActorSchema>;

// ─── Pairing ─────────────────────────────────────────────────────────────────

export const PairStartRequestSchema = z.object({
  extensionId: z.string(),
  clientName: z.string(),
  clientType: z.enum(['extension_user', 'mcp_agent', 'cli_admin']).optional(),
});
export type PairStartRequest = z.infer<typeof PairStartRequestSchema>;

export const PairStartResponseSchema = z.object({
  pairingSessionId: z.string(),
  expiresAt: z.string().datetime(),
  bridgeId: z.string().optional(),
});
export type PairStartResponse = z.infer<typeof PairStartResponseSchema>;

export const PairConfirmRequestSchema = z.object({
  pairingSessionId: z.string(),
  pairingCode: z.string(),
});
export type PairConfirmRequest = z.infer<typeof PairConfirmRequestSchema>;

export const PairConfirmResponseSchema = z.object({
  accessToken: z.string(),
  bridgeId: z.string(),
});
export type PairConfirmResponse = z.infer<typeof PairConfirmResponseSchema>;

// ─── Clients / Auth scopes ────────────────────────────────────────────────────

export const ClientTypeSchema = z.enum(['extension_user', 'mcp_agent', 'cli_admin']);
export type ClientType = z.infer<typeof ClientTypeSchema>;

export const ScopeSchema = z.enum([
  'capture:write',
  'item:read',
  'proposal:create',
  'proposal:read',
  'approval:read',
  'approval:respond',
  'artifact:build',
  'artifact:read',
  'client:admin',
]);
export type Scope = z.infer<typeof ScopeSchema>;

// ─── Webhooks ────────────────────────────────────────────────────────────────

export const WebhookEventTypeSchema = z.enum(['bridge.item_captured', 'bridge.approval_allowed']);
export type WebhookEventType = z.infer<typeof WebhookEventTypeSchema>;

export const WebhookEnvelopeSchema = z.object({
  eventId: z.string(),
  eventType: WebhookEventTypeSchema,
  occurredAt: z.string().datetime(),
  bridgeId: z.string(),
  payload: z.unknown(),
});
export type WebhookEnvelope<T = unknown> = z.infer<typeof WebhookEnvelopeSchema> & { payload: T };

export const WebhookItemCapturedPayloadSchema = z.object({
  itemId: z.string(),
  sourceUri: z.string().url(),
  domain: z.string().optional(),
  title: z.string().optional(),
  sourceType: SourceTypeSchema,
  capturedAt: z.string().datetime(),
});
export type WebhookItemCapturedPayload = z.infer<typeof WebhookItemCapturedPayloadSchema>;

export const WebhookApprovalAllowedPayloadSchema = z.object({
  approvalId: z.string(),
  proposalId: z.string(),
  itemId: z.string(),
  proposalType: ProposalTypeSchema,
  decision: z.enum(['allow_once', 'allow_run']),
});
export type WebhookApprovalAllowedPayload = z.infer<typeof WebhookApprovalAllowedPayloadSchema>;

// ─── Artifacts metadata ──────────────────────────────────────────────────────

export const ArtifactMetadataSchema = z.object({
  id: z.string(),
  proposalId: z.string(),
  itemId: z.string().optional(),
  artifactType: ProposalTypeSchema,
  path: z.string(),
  createdAt: z.string().datetime(),
});
export type ArtifactMetadata = z.infer<typeof ArtifactMetadataSchema>;
