import type Database from 'better-sqlite3';
import type { StoredScore, Score } from '@agent-bridge/common';

export class ScoresRepository {
  constructor(private db: Database.Database) {}

  create(itemId: string, score: Score): StoredScore {
    const now = new Date().toISOString();

    this.db.prepare(`
      INSERT OR REPLACE INTO scores (item_id, actionability, reproducibility, novelty, credibility, personal_fit, hype_penalty, total, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      itemId,
      score.actionability,
      score.reproducibility,
      score.novelty,
      score.credibility,
      score.personalFit,
      score.hypePenalty,
      score.total,
      now
    );

    return {
      ...score,
      itemId,
      createdAt: now,
    };
  }

  getByItemId(itemId: string): StoredScore | null {
    const row = this.db.prepare('SELECT * FROM scores WHERE item_id = ?').get(itemId) as any;
    if (!row) return null;
    return {
      itemId: row.item_id,
      actionability: row.actionability,
      reproducibility: row.reproducibility,
      novelty: row.novelty,
      credibility: row.credibility,
      personalFit: row.personal_fit,
      hypePenalty: row.hype_penalty,
      total: row.total,
      createdAt: row.created_at,
    };
  }
}
