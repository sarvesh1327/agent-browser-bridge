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

export const ProposalStatusSchema = z.enum(['draft', 'approved', 'rejected', 'built']);
export type ProposalStatus = z.infer<typeof ProposalStatusSchema>;

export const ProposalCreateSchema = z.object({
  proposalType: ProposalTypeSchema,
});
export type ProposalCreate = z.infer<typeof ProposalCreateSchema>;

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
  'item_classified',
  'score_created',
  'proposal_created',
  'approval_created',
  'approval_decision',
  'artifact_written',
  'policy_denial',
  'auth_failure',
]);
export type AuditEventType = z.infer<typeof AuditEventTypeSchema>;

export const AuditActorSchema = z.enum(['extension', 'mcp_agent', 'user', 'system']);
export type AuditActor = z.infer<typeof AuditActorSchema>;

// ─── Pairing ─────────────────────────────────────────────────────────────────

export const PairStartRequestSchema = z.object({
  extensionId: z.string(),
  clientName: z.string(),
});
export type PairStartRequest = z.infer<typeof PairStartRequestSchema>;

export const PairStartResponseSchema = z.object({
  pairingCode: z.string(),
  pairingSessionId: z.string(),
  expiresAt: z.string().datetime(),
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
