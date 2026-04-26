import type Database from 'better-sqlite3';
import { v7 as uuidv7 } from 'uuid';
import type { Proposal, ProposalType, ProposalStatus } from '@agent-bridge/common';

export class ProposalsRepository {
  constructor(private db: Database.Database) {}

  create(itemId: string, proposalType: ProposalType, title: string, specMd: string): Proposal {
    const id = uuidv7();
    const now = new Date().toISOString();

    this.db.prepare(`
      INSERT INTO proposals (id, item_id, proposal_type, title, spec_md, status, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(id, itemId, proposalType, title, specMd, 'awaiting_approval', now);

    return {
      id,
      itemId,
      proposalType,
      title,
      specMd,
      status: 'awaiting_approval',
      createdAt: now,
    };
  }

  getById(id: string): Proposal | null {
    const row = this.db.prepare('SELECT * FROM proposals WHERE id = ?').get(id) as any;
    if (!row) return null;
    return this.rowToProposal(row);
  }

  listByItemId(itemId: string): Proposal[] {
    const rows = this.db.prepare('SELECT * FROM proposals WHERE item_id = ? ORDER BY created_at DESC').all(itemId) as any[];
    return rows.map(this.rowToProposal);
  }

  updateStatus(id: string, status: ProposalStatus, specMd?: string) {
    if (specMd !== undefined) {
      this.db.prepare('UPDATE proposals SET status = ?, spec_md = ? WHERE id = ?').run(status, specMd, id);
    } else {
      this.db.prepare('UPDATE proposals SET status = ? WHERE id = ?').run(status, id);
    }
  }

  private rowToProposal(row: any): Proposal {
    return {
      id: row.id,
      itemId: row.item_id,
      proposalType: row.proposal_type,
      title: row.title,
      specMd: row.spec_md,
      status: row.status,
      createdAt: row.created_at,
    };
  }
}
