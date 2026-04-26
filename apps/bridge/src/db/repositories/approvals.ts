import type Database from 'better-sqlite3';
import { v7 as uuidv7 } from 'uuid';
import type { Approval, ApprovalDecision, ActionClass } from '@agent-bridge/common';

export class ApprovalsRepository {
  constructor(private db: Database.Database) {}

  create(
    proposalId: string | null,
    actionClass: ActionClass,
    domainScope: string | undefined,
    payloadJson: string
  ): Approval {
    const id = uuidv7();
    const now = new Date().toISOString();

    this.db.prepare(`
      INSERT INTO approvals (id, proposal_id, action_class, domain_scope, payload_json, decision, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(id, proposalId, actionClass, domainScope || null, payloadJson, 'pending', now);

    return {
      id,
      proposalId: proposalId || undefined,
      actionClass,
      domainScope,
      payloadJson,
      decision: 'pending',
      createdAt: now,
    };
  }

  getById(id: string): Approval | null {
    const row = this.db.prepare('SELECT * FROM approvals WHERE id = ?').get(id) as any;
    if (!row) return null;
    return this.rowToApproval(row);
  }

  listByDecision(decision: ApprovalDecision): Approval[] {
    const rows = this.db.prepare(
      'SELECT * FROM approvals WHERE decision = ? ORDER BY created_at DESC'
    ).all(decision) as any[];
    return rows.map(this.rowToApproval);
  }

  respond(id: string, decision: 'allow_once' | 'allow_run' | 'deny') {
    const now = new Date().toISOString();
    this.db.prepare(
      'UPDATE approvals SET decision = ?, decided_at = ? WHERE id = ?'
    ).run(decision, now, id);
  }

  /**
   * Consumes an allow_once approval. Returns true if consumption succeeded.
   * Safe for repeated calls (only first one wins).
   */
  consumeAllowOnce(id: string): boolean {
    const now = new Date().toISOString();
    const result = this.db.prepare(
      `UPDATE approvals
       SET consumed_at = ?
       WHERE id = ? AND decision = 'allow_once' AND consumed_at IS NULL`
    ).run(now, id);
    return result.changes > 0;
  }

  private rowToApproval(row: any): Approval {
    return {
      id: row.id,
      proposalId: row.proposal_id || undefined,
      actionClass: row.action_class,
      domainScope: row.domain_scope || undefined,
      payloadJson: row.payload_json,
      decision: row.decision,
      createdAt: row.created_at,
      decidedAt: row.decided_at || undefined,
    };
  }
}
