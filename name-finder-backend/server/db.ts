import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export interface StudentRecord {
  roll: string;
  name: string;
}

export interface RangeHistoryItem {
  id: number;
  startRoll: string;
  endRoll: string;
  totalCount: number;
  foundCount: number;
  results: StudentRecord[];
  searchedAt: string;
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_PATH = path.join(DATA_DIR, 'retina.db');

let dbInstance: DatabaseSync | null = null;

function getDb(): DatabaseSync {
  if (dbInstance) {
    return dbInstance;
  }

  fs.mkdirSync(DATA_DIR, { recursive: true });
  const db = new DatabaseSync(DB_PATH);

  db.exec(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS range_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      start_roll TEXT NOT NULL,
      end_roll TEXT NOT NULL,
      total_count INTEGER NOT NULL,
      found_count INTEGER NOT NULL,
      results_json TEXT NOT NULL,
      searched_at TEXT NOT NULL,
      UNIQUE(start_roll, end_roll)
    );
  `);

  dbInstance = db;
  return db;
}

export function getRecentRangeSearches(limit: number = 15): RangeHistoryItem[] {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT id, start_roll, end_roll, total_count, found_count, results_json, searched_at
       FROM range_history
       ORDER BY searched_at DESC, id DESC
       LIMIT ?`,
    )
    .all(limit) as Array<{
    id: number;
    start_roll: string;
    end_roll: string;
    total_count: number;
    found_count: number;
    results_json: string;
    searched_at: string;
  }>;

  return rows.map((row) => {
    let parsedResults: StudentRecord[] = [];
    try {
      const raw = JSON.parse(row.results_json);
      if (Array.isArray(raw)) {
        parsedResults = raw
          .filter(
            (item): item is StudentRecord =>
              typeof item === 'object' &&
              item !== null &&
              typeof (item as StudentRecord).roll === 'string' &&
              typeof (item as StudentRecord).name === 'string',
          )
          .map((item) => ({ roll: item.roll, name: item.name }));
      }
    } catch {
      parsedResults = [];
    }

    return {
      id: row.id,
      startRoll: row.start_roll,
      endRoll: row.end_roll,
      totalCount: row.total_count,
      foundCount: row.found_count,
      results: parsedResults,
      searchedAt: row.searched_at,
    };
  });
}

export function saveRangeSearchHistory(entry: {
  startRoll: string;
  endRoll: string;
  totalCount: number;
  results: StudentRecord[];
}): void {
  const db = getDb();
  const now = new Date().toISOString();
  // Strictly persist ONLY roll and name fields
  const sanitizedResults = entry.results.map((r) => ({
    roll: r.roll,
    name: r.name,
  }));

  db.prepare(
    `INSERT INTO range_history (start_roll, end_roll, total_count, found_count, results_json, searched_at)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(start_roll, end_roll) DO UPDATE SET
       total_count = excluded.total_count,
       found_count = excluded.found_count,
       results_json = excluded.results_json,
       searched_at = excluded.searched_at`,
  ).run(
    entry.startRoll,
    entry.endRoll,
    entry.totalCount,
    sanitizedResults.length,
    JSON.stringify(sanitizedResults),
    now,
  );

  // Keep recent range history compact (max 30 entries)
  db.prepare(
    `DELETE FROM range_history
     WHERE id NOT IN (
       SELECT id FROM range_history ORDER BY searched_at DESC, id DESC LIMIT 30
     )`,
  ).run();
}

export function clearRangeSearchHistory(): void {
  const db = getDb();
  db.prepare('DELETE FROM range_history').run();
}
