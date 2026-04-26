import type {
  ActionClass,
  SourceType,
  Classification,
  Score,
  ProposalType,
  ProposalStatus,
  ApprovalDecision,
  AuditEventType,
  AuditActor,
} from './schemas.js';

// ─── Domain types (not schema-derived) ──────────────────────────────────────

export interface Item {
  id: string;
  sourceType: SourceType;
  sourceUri: string;
  externalId?: string;
  domain?: string;
  title?: string;
  author?: string;
  capturedAt: string;
  rawText?: string;
  rawJson?: Record<string, unknown>;
  cleanCapture?: Record<string, unknown>;
  redactionSummary?: { applied: boolean; rules: Array<{ name: string; count: number }> };
  status: 'new' | 'classified' | 'proposed' | 'built' | 'archived';
}

export interface StoredClassification extends Classification {
  itemId: string;
  createdAt: string;
}

export interface StoredScore extends Score {
  itemId: string;
  createdAt: string;
}

export interface Proposal {
  id: string;
  itemId: string;
  proposalType: ProposalType;
  title: string;
  specMd: string;
  status: ProposalStatus;
  createdAt: string;
}

export interface Approval {
  id: string;
  proposalId?: string;
  actionClass: ActionClass;
  domainScope?: string;
  payloadJson: string;
  decision: ApprovalDecision;
  createdAt: string;
  decidedAt?: string;
}

export interface Artifact {
  id: string;
  proposalId: string;
  artifactType: string;
  path: string;
  createdAt: string;
}

export interface Run {
  id: string;
  triggerType: string;
  itemId?: string;
  agentName?: string;
  startedAt: string;
  finishedAt?: string;
  outcome?: string;
  logPath?: string;
}

export interface AuditEvent {
  id: string;
  runId?: string;
  eventType: AuditEventType;
  actor: AuditActor;
  itemId?: string;
  actionClass?: ActionClass;
  payloadHash?: string;
  metadataJson?: string;
  createdAt: string;
}

// ─── Policy types ────────────────────────────────────────────────────────────

export interface PolicyRequest {
  actionClass: ActionClass;
  domain?: string;
  sourceType?: string;
  actor: AuditActor;
  payload: unknown;
}

export type PolicyDecision =
  | { kind: 'allow'; reason: string }
  | { kind: 'requires_approval'; reason: string; approvalPayload: unknown }
  | { kind: 'deny'; reason: string };
