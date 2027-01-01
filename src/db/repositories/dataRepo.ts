import type { DbAdapter } from '../adapter';
import {
  CURRENT_CORE_SEED_VERSION,
  CURRENT_SCHEMA_VERSION,
  DEFAULT_SETTINGS_ENTRIES,
} from '../schema';
import { validateBackupPayload } from '../../domain/backup';
import { analyzeImportBatch } from '../../domain/importer';
import { canonicalizeTokens, formatSerial } from '../../domain/normalize';
import type {
  BackupPayload,
  ImportDryRunResult,
  MountainSessionRow,
  ReviewLogRow,
  SettingRow,
  VocabRow,
} from '../../types/vocab';

export async function dryRunImport(
  db: DbAdapter,
  rawItems: readonly unknown[],
): Promise<ImportDryRunResult> {
  const existingRows = await db.getAllAsync<VocabRow>('SELECT * FROM vocab');
  return analyzeImportBatch(rawItems, existingRows);
}

export async function commitImportBatch(
  db: DbAdapter,
  dryRun: ImportDryRunResult,
  now: Date = new Date(),
): Promise<{ inserted: number; merged: number; skipped: number }> {
  const nowIso = now.toISOString();

  return db.withWriteTransaction(async () => {
    const maxRow = await db.getFirstAsync<{ max_num: number | null }>(
      'SELECT MAX(serial_num) AS max_num FROM vocab',
    );
    let nextSerialNum = (maxRow?.max_num ?? 0) + 1;

    for (const row of dryRun.newRows) {
      let serialNum = row.serial_num;
      if (serialNum === null) {
        serialNum = nextSerialNum;
        nextSerialNum += 1;
      } else if (serialNum >= nextSerialNum) {
        nextSerialNum = serialNum + 1;
      }
      const serial = formatSerial(serialNum);

      await db.runAsync(
        `INSERT INTO vocab (
          serial, serial_num, letter, word, word_normalized,
          meaning_en, meaning_bn, synonyms_json, antonyms_json, examples_json,
          category, source, year, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          serial,
          serialNum,
          row.letter,
          row.word,
          row.word_normalized,
          row.meaning_en,
          row.meaning_bn,
          JSON.stringify(row.synonyms),
          JSON.stringify(row.antonyms),
          JSON.stringify(row.examples),
          row.category,
          row.source,
          row.year,
          nowIso,
          nowIso,
        ],
      );
    }

    for (const patch of dryRun.mergePatches) {
      await db.runAsync(
        `UPDATE vocab
         SET meaning_en = ?,
             meaning_bn = ?,
             synonyms_json = ?,
             antonyms_json = ?,
             examples_json = ?,
             source = ?,
             year = ?,
             updated_at = ?
         WHERE id = ?`,
        [
          patch.meaning_en,
          patch.meaning_bn,
          JSON.stringify(patch.synonyms),
          JSON.stringify(patch.antonyms),
          JSON.stringify(patch.examples),
          patch.source,
          patch.year,
          nowIso,
          patch.existingId,
        ],
      );
    }

    return {
      inserted: dryRun.newRows.length,
      merged: dryRun.mergePatches.length,
      skipped: dryRun.skippedCount,
    };
  });
}

export async function exportAllTables(
  db: DbAdapter,
  now: Date = new Date(),
): Promise<BackupPayload> {
  const [vocab, review_logs, mountain_sessions, settings] = await Promise.all([
    db.getAllAsync<VocabRow>('SELECT * FROM vocab ORDER BY id ASC'),
    db.getAllAsync<ReviewLogRow>('SELECT * FROM review_logs ORDER BY id ASC'),
    db.getAllAsync<MountainSessionRow>('SELECT * FROM mountain_sessions ORDER BY id ASC'),
    db.getAllAsync<SettingRow>('SELECT * FROM settings ORDER BY key ASC'),
  ]);

  return {
    app: 'LexiFlow',
    schema_version: CURRENT_SCHEMA_VERSION,
    exported_at: now.toISOString(),
    tables: {
      vocab,
      review_logs,
      mountain_sessions,
      settings,
    },
  };
}

export async function restoreAllTables(db: DbAdapter, rawPayload: unknown): Promise<void> {
  const payload = validateBackupPayload(rawPayload);

  await db.withWriteTransaction(async () => {
    // FK-safe delete order
    await db.runAsync('DELETE FROM review_logs');
    await db.runAsync('DELETE FROM mountain_sessions');
    await db.runAsync('DELETE FROM vocab');
    await db.runAsync('DELETE FROM settings');

    // Insert settings
    for (const s of payload.tables.settings) {
      await db.runAsync('INSERT INTO settings (key, value) VALUES (?, ?)', [s.key, s.value]);
    }
    // Prevent restored older backups (that predate core_seed_version) from re-seeding
    await db.runAsync(
      "INSERT OR IGNORE INTO settings (key, value) VALUES ('core_seed_version', ?)",
      [String(CURRENT_CORE_SEED_VERSION)],
    );
    // Backfill any missing default settings
    for (const [key, value] of DEFAULT_SETTINGS_ENTRIES) {
      await db.runAsync('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)', [key, value]);
    }

    // Insert vocab preserving explicit IDs
    for (const v of payload.tables.vocab) {
      await db.runAsync(
        `INSERT INTO vocab (
          id, serial, serial_num, letter, word, word_normalized,
          meaning_en, meaning_bn, synonyms_json, antonyms_json, examples_json,
          category, source, year, status, ease_factor, interval_days, repetitions,
          due_at, last_reviewed_at, lapses, is_leech, first_learned_at,
          mountain_group, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          v.id,
          v.serial,
          v.serial_num,
          v.letter,
          v.word,
          v.word_normalized,
          v.meaning_en,
          v.meaning_bn,
          v.synonyms_json,
          v.antonyms_json,
          v.examples_json,
          v.category,
          canonicalizeTokens(v.source),
          canonicalizeTokens(v.year),
          v.status,
          v.ease_factor,
          v.interval_days,
          v.repetitions,
          v.due_at,
          v.last_reviewed_at,
          v.lapses,
          v.is_leech,
          v.first_learned_at,
          v.mountain_group,
          v.created_at,
          v.updated_at,
        ],
      );
    }

    // Insert mountain_sessions preserving explicit IDs
    for (const m of payload.tables.mountain_sessions) {
      await db.runAsync(
        `INSERT INTO mountain_sessions (
          id, session_date, mountain_group, total_words, knew_count, forgot_count, completed_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          m.id,
          m.session_date,
          m.mountain_group,
          m.total_words,
          m.knew_count,
          m.forgot_count,
          m.completed_at,
        ],
      );
    }

    // Insert review_logs preserving explicit IDs
    for (const r of payload.tables.review_logs) {
      await db.runAsync(
        `INSERT INTO review_logs (id, vocab_id, mode, rating, reviewed_at)
         VALUES (?, ?, ?, ?, ?)`,
        [r.id, r.vocab_id, r.mode, r.rating, r.reviewed_at],
      );
    }
  });
}
