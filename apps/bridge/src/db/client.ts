import BetterSqlite3 from 'better-sqlite3';
import type Database from 'better-sqlite3';

/**
 * Creates and returns a better-sqlite3 database instance.
 * Enables WAL mode for better concurrent read performance.
 */
export function createDatabase(dbPath: string): Database.Database {
  const db = new BetterSqlite3(dbPath);

  // Enable WAL mode for better performance
  db.pragma('journal_mode = WAL');
  // Enable foreign keys
  db.pragma('foreign_keys = ON');

  return db;
}
