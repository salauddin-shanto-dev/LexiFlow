import coreLexiconData from '../../assets/data/core_lexicon.json';
import { analyzeImportBatch } from '../domain/importer';
import { formatSerial } from '../domain/normalize';
import type { VocabRow } from '../types/vocab';
import type { DbAdapter } from './adapter';
import { CURRENT_CORE_SEED_VERSION } from './schema';

export interface SeedResult {
  seeded: boolean;
  inserted: number;
  merged: number;
  skipped: number;
}

export async function seedCoreLexiconIfNeeded(
  db: DbAdapter,
  seedItems: readonly unknown[] = coreLexiconData as readonly unknown[],
  now: Date = new Date(),
): Promise<SeedResult> {
  const versionRow = await db.getFirstAsync<{ value: string }>(
    "SELECT value FROM settings WHERE key = 'core_seed_version'",
  );
  const currentVersion = versionRow ? Number.parseInt(versionRow.value, 10) : 0;

  if (Number.isFinite(currentVersion) && currentVersion >= CURRENT_CORE_SEED_VERSION) {
    return { seeded: false, inserted: 0, merged: 0, skipped: 0 };
  }

  const nowIso = now.toISOString();

  return db.withWriteTransaction(async () => {
    const existingRows = await db.getAllAsync<VocabRow>('SELECT * FROM vocab');
    const dryRun = analyzeImportBatch(seedItems, existingRows);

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

    await db.runAsync(
      `INSERT INTO settings (key, value) VALUES ('core_seed_version', ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
      [String(CURRENT_CORE_SEED_VERSION)],
    );

    return {
      seeded: true,
      inserted: dryRun.newRows.length,
      merged: dryRun.mergePatches.length,
      skipped: dryRun.skippedCount,
    };
  });
}
