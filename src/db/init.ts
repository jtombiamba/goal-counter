import init from '@sqlite.org/sqlite-wasm';
import { migrate } from './migrations';
import type { Db } from './types';

const DB_NAME = 'goal-counter.sqlite3';

let db: Db | null = null;

export async function initDb(): Promise<Db> {
  if (db) return db;

  const sqlite3 = await init();

  if (!sqlite3.oo1.OpfsDb) {
    throw new Error('OPFS is not available in this browser');
  }

  db = new sqlite3.oo1.OpfsDb(DB_NAME, 'c');
  db.exec('PRAGMA foreign_keys = ON;');
  migrate(db);

  return db;
}

export function getDb(): Db {
  if (!db) throw new Error('Database has not been initialized yet');
  return db;
}
