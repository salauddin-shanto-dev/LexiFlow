import type { SQLiteBindValue, SQLiteDatabase } from 'expo-sqlite';
import { DEFAULT_SETTINGS_ENTRIES, PRAGMA_INIT_SQL, SCHEMA_DDL } from './schema';
import { seedCoreLexiconIfNeeded } from './seeder';

export type SqlParam = string | number | null | Uint8Array;

export interface SqlRunResult {
  changes: number;
  lastInsertRowId: number;
}

export interface DbAdapter {
  execAsync(sql: string): Promise<void>;
  runAsync(sql: string, params?: SqlParam[]): Promise<SqlRunResult>;
  getFirstAsync<T>(sql: string, params?: SqlParam[]): Promise<T | null>;
  getAllAsync<T>(sql: string, params?: SqlParam[]): Promise<T[]>;
  withWriteTransaction<T>(fn: () => Promise<T>): Promise<T>;
}

export async function initDatabase(db: SQLiteDatabase): Promise<void> {
  await db.execAsync(PRAGMA_INIT_SQL);
  await db.execAsync(SCHEMA_DDL);
  for (const [key, value] of DEFAULT_SETTINGS_ENTRIES) {
    await db.runAsync('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)', [key, value]);
  }
  await seedCoreLexiconIfNeeded(createExpoDbAdapter(db));
}

export function createExpoDbAdapter(db: SQLiteDatabase): DbAdapter {
  let writeQueue: Promise<unknown> = Promise.resolve();

  const enqueueWrite = <T>(task: () => Promise<T>): Promise<T> => {
    const run = writeQueue.then(task, task);
    writeQueue = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  };

  return {
    async execAsync(sql: string): Promise<void> {
      await db.execAsync(sql);
    },

    async runAsync(sql: string, params: SqlParam[] = []): Promise<SqlRunResult> {
      const res = await db.runAsync(sql, ...(params as SQLiteBindValue[]));
      return {
        changes: res.changes,
        lastInsertRowId: res.lastInsertRowId,
      };
    },

    async getFirstAsync<T>(sql: string, params: SqlParam[] = []): Promise<T | null> {
      return db.getFirstAsync<T>(sql, ...(params as SQLiteBindValue[]));
    },

    async getAllAsync<T>(sql: string, params: SqlParam[] = []): Promise<T[]> {
      return db.getAllAsync<T>(sql, ...(params as SQLiteBindValue[]));
    },

    // Uses withTransactionAsync behind an app-level serialized write queue so
    // PRAGMA foreign_keys = ON stays active on the primary connection.
    async withWriteTransaction<T>(fn: () => Promise<T>): Promise<T> {
      return enqueueWrite(async () => {
        let result!: T;
        await db.withTransactionAsync(async () => {
          result = await fn();
        });
        return result;
      });
    },
  };
}
