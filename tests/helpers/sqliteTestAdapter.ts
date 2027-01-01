/// <reference types="node" />
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import type { DbAdapter, SqlParam, SqlRunResult } from '../../src/db/adapter';
import { DEFAULT_SETTINGS_ENTRIES, SCHEMA_DDL } from '../../src/db/schema';

export interface TestDbHandle {
  db: DbAdapter;
  close: () => void;
}

export function createTestDb(): TestDbHandle {
  const raw = new DatabaseSync(':memory:');
  raw.exec('PRAGMA foreign_keys = ON;');
  raw.exec(SCHEMA_DDL);

  const seedStmt = raw.prepare('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)');
  for (const [key, value] of DEFAULT_SETTINGS_ENTRIES) {
    seedStmt.run(key, value);
  }

  let writeQueue: Promise<unknown> = Promise.resolve();

  const enqueueWrite = <T>(task: () => Promise<T>): Promise<T> => {
    const run = writeQueue.then(task, task);
    writeQueue = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  };

  const toInputValues = (params: SqlParam[]): SQLInputValue[] =>
    params.map((p) => p as SQLInputValue);

  const adapter: DbAdapter = {
    async execAsync(sql: string): Promise<void> {
      raw.exec(sql);
    },

    async runAsync(sql: string, params: SqlParam[] = []): Promise<SqlRunResult> {
      const stmt = raw.prepare(sql);
      const res = stmt.run(...toInputValues(params));
      return {
        changes: Number(res.changes),
        lastInsertRowId: Number(res.lastInsertRowid),
      };
    },

    async getFirstAsync<T>(sql: string, params: SqlParam[] = []): Promise<T | null> {
      const stmt = raw.prepare(sql);
      const row = stmt.get(...toInputValues(params));
      return (row === undefined ? null : row) as T | null;
    },

    async getAllAsync<T>(sql: string, params: SqlParam[] = []): Promise<T[]> {
      const stmt = raw.prepare(sql);
      return stmt.all(...toInputValues(params)) as T[];
    },

    async withWriteTransaction<T>(fn: () => Promise<T>): Promise<T> {
      return enqueueWrite(async () => {
        raw.exec('BEGIN');
        try {
          const result = await fn();
          raw.exec('COMMIT');
          return result;
        } catch (err) {
          try {
            raw.exec('ROLLBACK');
          } catch {
            // ignore rollback error if transaction already closed
          }
          throw err;
        }
      });
    },
  };

  return {
    db: adapter,
    close: () => raw.close(),
  };
}
