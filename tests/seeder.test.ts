/// <reference types="node" />
import fs from 'node:fs';
import path from 'node:path';
import { dryRunImport, exportAllTables, restoreAllTables } from '../src/db/repositories/dataRepo';
import { getSettings } from '../src/db/repositories/settingsRepo';
import {
  createWord,
  deleteWord,
  getWordById,
  queryLibrary,
  recordSm2Review,
} from '../src/db/repositories/vocabRepo';
import { seedCoreLexiconIfNeeded } from '../src/db/seeder';
import { parseImportJsonText } from '../src/domain/importer';
import { createTestDb } from './helpers/sqliteTestAdapter';

describe('First-launch core lexicon auto-seeder', () => {
  test('seeds 1,249 entries in serial_num order, skips subsequent launches, and preserves user deletions', async () => {
    const { db, close } = createTestDb();
    try {
      const t0 = new Date('2027-01-01T10:00:00.000Z');
      const res1 = await seedCoreLexiconIfNeeded(db, undefined, t0);
      expect(res1).toEqual({
        seeded: true,
        inserted: 1249,
        merged: 0,
        skipped: 0,
      });

      const settings = await getSettings(db);
      expect(settings.core_seed_version).toBe(1);

      const all = await queryLibrary(db);
      expect(all).toHaveLength(1249);
      expect(all[0].serial_num).toBe(1);
      expect(all[1248].serial_num).toBe(1249);

      // Delete a word intentionally
      const deletedId = all[0].id;
      await deleteWord(db, deletedId);

      // Second launch must skip in O(1) and NOT resurrect the deleted word
      const res2 = await seedCoreLexiconIfNeeded(db, undefined, t0);
      expect(res2).toEqual({ seeded: false, inserted: 0, merged: 0, skipped: 0 });
      expect(await getWordById(db, deletedId)).toBeNull();
      expect((await queryLibrary(db)).length).toBe(1248);
    } finally {
      close();
    }
  });

  test('upgrades existing DB non-destructively without altering SM-2/Mountain and stays idempotent with manual re-import', async () => {
    const { db, close } = createTestDb();
    try {
      const t0 = new Date('2027-01-01T10:00:00.000Z');
      // Pre-existing user word that matches an entry in core_lexicon.json ("Abattoir")
      const existing = await createWord(
        db,
        {
          word: 'Abattoir',
          meaning_en: 'My custom note',
          meaning_bn: '',
          synonyms: ['custom_syn'],
          category: 'Editorial',
          source: 'Daily Star',
        },
        t0,
      );
      const reviewed = await recordSm2Review(db, existing.id, 'easy', t0);
      expect(reviewed.mountain_group).toBe(1);
      expect(reviewed.repetitions).toBe(1);

      const seedRes = await seedCoreLexiconIfNeeded(db, undefined, t0);
      expect(seedRes.seeded).toBe(true);
      expect(seedRes.inserted).toBe(1248);
      expect(seedRes.merged).toBe(1);

      // Existing word kept custom English meaning, filled blank Bangla meaning, unioned synonyms/source, and preserved SM-2 + Mountain
      const after = (await getWordById(db, existing.id))!;
      expect(after.meaning_en).toBe('My custom note');
      expect(after.meaning_bn.length).toBeGreaterThan(0);
      expect(after.synonyms).toContain('custom_syn');
      expect(after.source).toContain('Daily Star');
      expect(after.mountain_group).toBe(1);
      expect(after.first_learned_at).toBe(t0.toISOString());
      expect(after.repetitions).toBe(1);
      expect(after.ease_factor).toBe(2.65);

      // Manual re-import of dataset/bcs_core_vocab_complete.json reports 0 New / 0 Merged / 1249 Skipped
      const datasetPath = path.resolve(__dirname, '../dataset/bcs_core_vocab_complete.json');
      const rawItems = parseImportJsonText(fs.readFileSync(datasetPath, 'utf8'));
      const dry = await dryRunImport(db, rawItems);
      expect(dry.newCount).toBe(0);
      expect(dry.mergedCount).toBe(0);
      expect(dry.skippedCount).toBe(1249);
    } finally {
      close();
    }
  });

  test('restoreAllTables guards older backups lacking core_seed_version from re-seeding', async () => {
    const src = createTestDb();
    const dst = createTestDb();
    try {
      const t0 = new Date('2027-01-01T10:00:00.000Z');
      await createWord(src.db, { word: 'OnlyWord', meaning_en: 'one', meaning_bn: 'এক' }, t0);

      const backup = await exportAllTables(src.db, t0);
      // Simulate an older v1 backup that predates core_seed_version
      backup.tables.settings = backup.tables.settings.filter((s) => s.key !== 'core_seed_version');

      await restoreAllTables(dst.db, backup);

      const settings = await getSettings(dst.db);
      expect(settings.core_seed_version).toBe(1);

      const seedRes = await seedCoreLexiconIfNeeded(dst.db, undefined, t0);
      expect(seedRes.seeded).toBe(false);
      expect((await queryLibrary(dst.db)).map((w) => w.word)).toEqual(['OnlyWord']);
    } finally {
      src.close();
      dst.close();
    }
  });
});
