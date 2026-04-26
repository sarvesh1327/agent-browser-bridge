import type Database from 'better-sqlite3';
import { v7 as uuidv7 } from 'uuid';
import type { Run } from '@agent-bridge/common';

export class RunsRepository {
  constructor(private db: Database.Database) {}

  create(triggerType: string, itemId?: string, agentName?: string): Run {
    const id = uuidv7();
    const now = new Date().toISOString();

    this.db.prepare(`
      INSERT INTO runs (id, trigger_type, item_id, agent_name, started_at)
      VALUES (?, ?, ?, ?, ?)
    `).run(id, triggerType, itemId || null, agentName || null, now);

    return {
      id,
      triggerType,
      itemId,
      agentName,
      startedAt: now,
    };
  }

  finish(id: string, outcome: string, logPath?: string) {
    const now = new Date().toISOString();
    this.db.prepare(
      'UPDATE runs SET finished_at = ?, outcome = ?, log_path = ? WHERE id = ?'
    ).run(now, outcome, logPath || null, id);
  }

  getById(id: string): Run | null {
    const row = this.db.prepare('SELECT * FROM runs WHERE id = ?').get(id) as any;
    if (!row) return null;
    return {
      id: row.id,
      triggerType: row.trigger_type,
      itemId: row.item_id || undefined,
      agentName: row.agent_name || undefined,
      startedAt: row.started_at,
      finishedAt: row.finished_at || undefined,
      outcome: row.outcome || undefined,
      logPath: row.log_path || undefined,
    };
  }
}
