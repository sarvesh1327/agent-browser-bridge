import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import BetterSqlite3 from 'better-sqlite3';
import type Database from 'better-sqlite3';
import { runMigrations } from '../db/migrations/index.js';
import { ItemsRepository } from '../db/repositories/items.js';

describe('ItemsRepository', () => {
  let db: Database.Database;
  let repo: ItemsRepository;

  beforeEach(() => {
    db = new BetterSqlite3(':memory:');
    db.pragma('foreign_keys = ON');
    runMigrations(db);
    repo = new ItemsRepository(db);
  });

  afterEach(() => { db.close(); });

  it('creates and retrieves an item', () => {
    const item = repo.create({
      sourceType: 'page_capture',
      sourceUri: 'https://example.com/test',
      domain: 'example.com',
      title: 'Test Page',
      rawText: 'Hello world',
      capturedAt: '2026-04-26T12:00:00.000Z',
    });

    expect(item.id).toBeTruthy();
    expect(item.status).toBe('new');

    const retrieved = repo.getById(item.id);
    expect(retrieved).not.toBeNull();
    expect(retrieved!.title).toBe('Test Page');
    expect(retrieved!.sourceType).toBe('page_capture');
  });

  it('lists items', () => {
    repo.create({ sourceType: 'page_capture', sourceUri: 'https://a.com', rawText: 'a', capturedAt: '2026-04-26T12:00:00.000Z' });
    repo.create({ sourceType: 'selection', sourceUri: 'https://b.com', rawText: 'b', capturedAt: '2026-04-26T12:01:00.000Z' });

    const items = repo.list();
    expect(items).toHaveLength(2);
  });

  it('filters by status', () => {
    const item = repo.create({ sourceType: 'page_capture', sourceUri: 'https://a.com', rawText: 'a', capturedAt: '2026-04-26T12:00:00.000Z' });
    repo.updateStatus(item.id, 'classified');

    expect(repo.list({ status: 'new' })).toHaveLength(0);
    expect(repo.list({ status: 'classified' })).toHaveLength(1);
  });

  it('returns null for nonexistent ID', () => {
    expect(repo.getById('nonexistent')).toBeNull();
  });
});
