import crypto from 'node:crypto';
import type Database from 'better-sqlite3';
import type { AuditEventType, AuditActor, ActionClass } from '@agent-bridge/common';
import { AuditEventsRepository } from '../db/repositories/auditEvents.js';

/**
 * High-level audit logger that wraps the audit events repository.
 * Provides semantic logging methods for each auditable event type.
 * Computes payload hashes (SHA-256) instead of storing raw sensitive data.
 */
export class AuditLogger {
  private repo: AuditEventsRepository;

  constructor(db: Database.Database) {
    this.repo = new AuditEventsRepository(db);
  }

  log(
    eventType: AuditEventType,
    actor: AuditActor,
    options: {
      runId?: string;
      itemId?: string;
      actionClass?: ActionClass;
      payload?: unknown;
      metadata?: Record<string, unknown>;
    } = {}
  ) {
    const payloadHash = options.payload
      ? crypto.createHash('sha256').update(JSON.stringify(options.payload)).digest('hex')
      : undefined;

    this.repo.create({
      runId: options.runId,
      eventType,
      actor,
      itemId: options.itemId,
      actionClass: options.actionClass,
      payloadHash,
      metadataJson: options.metadata ? JSON.stringify(options.metadata) : undefined,
    });
  }

  // ─── Convenience methods ────────────────────────────────────────────────

  logPairingStarted(extensionId: string) {
    this.log('pairing_started', 'extension', {
      metadata: { extensionId },
    });
  }

  logPairingConfirmed(extensionId: string) {
    this.log('pairing_confirmed', 'extension', {
      metadata: { extensionId },
    });
  }

  logCaptureReceived(itemId: string, actor: AuditActor, payload: unknown) {
    this.log('capture_received', actor, { itemId, payload });
  }

  logItemClassified(itemId: string, classification: unknown) {
    this.log('item_classified', 'system', { itemId, payload: classification });
  }

  logScoreCreated(itemId: string, score: unknown) {
    this.log('score_created', 'system', { itemId, payload: score });
  }

  logProposalCreated(itemId: string, proposalId: string) {
    this.log('proposal_created', 'system', {
      itemId,
      metadata: { proposalId },
    });
  }

  logApprovalCreated(approvalId: string, proposalId: string) {
    this.log('approval_created', 'system', {
      metadata: { approvalId, proposalId },
    });
  }

  logApprovalDecision(approvalId: string, decision: string, actor: AuditActor) {
    this.log('approval_decision', actor, {
      metadata: { approvalId, decision },
    });
  }

  logArtifactWritten(itemId: string, artifactPath: string) {
    this.log('artifact_written', 'system', {
      itemId,
      metadata: { artifactPath },
    });
  }

  logPolicyDenial(actionClass: ActionClass, reason: string, actor: AuditActor) {
    this.log('policy_denial', actor, {
      actionClass,
      metadata: { reason },
    });
  }

  logAuthFailure(reason: string) {
    this.log('auth_failure', 'system', {
      metadata: { reason },
    });
  }
}
