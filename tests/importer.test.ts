/// <reference types="node" />
import fs from 'node:fs';
import path from 'node:path';
import { commitImportBatch, dryRunImport } from '../src/db/repositories/dataRepo';
import { getWordById, queryLibrary, recordSm2Review } from '../src/db/repositories/vocabRepo';
import { parseImportJsonText } from '../src/domain/importer';
import { createTestDb } from './helpers/sqliteTestAdapter';

describe('Smart JSON Importer (1,249-row real dataset & non-destructive merge)', () => {
  test('imports real 1,249-row dataset in serial_num order and re-imports idempotently without touching SM-2/Mountain', async () => {
    const datasetPath = path.resolve(__dirname, '../dataset/bcs_core_vocab_complete.json');
    const jsonText = fs.readFileSync(datasetPath, 'utf8');
    const rawItems = parseImportJsonText(jsonText);
    expect(rawItems).toHaveLength(1249);

    const { db, close } = createTestDb();
    try {
      const t0 = new Date('2027-01-01T10:00:00.000Z');
      const dry1 = await dryRunImport(db, rawItems);
      expect(dry1.newCount).toBe(1249);
      expect(dry1.mergedCount).toBe(0);
      expect(dry1.skippedCount).toBe(0);
      expect(dry1.invalidCount).toBe(0);

      const committed1 = await commitImportBatch(db, dry1, t0);
      expect(committed1).toEqual({ inserted: 1249, merged: 0, skipped: 0 });

      // Verify serial_num 1..1249 ordering
      const all = await queryLibrary(db);
      expect(all).toHaveLength(1249);
      expect(all[0].serial_num).toBe(1);
      expect(all[1248].serial_num).toBe(1249);

      // Mutate SM-2 & Mountain on first card
      const firstWord = all[0];
      const reviewed = await recordSm2Review(db, firstWord.id, 'easy', t0);
      expect(reviewed.status).toBe('learning');
      expect(reviewed.mountain_group).toBe(1);
      expect(reviewed.repetitions).toBe(1);
      expect(reviewed.ease_factor).toBe(2.65);

      // Re-import exact same file -> 0 New / 0 Merged / 1249 Skipped
      const dry2 = await dryRunImport(db, rawItems);
      expect(dry2.newCount).toBe(0);
      expect(dry2.mergedCount).toBe(0);
      expect(dry2.skippedCount).toBe(1249);
      expect(dry2.invalidCount).toBe(0);

      // Non-destructive merge: add new synonym & source token to firstWord
      const mergeInput = [
        {
          word: firstWord.word.toUpperCase(),
          meaning_en: 'Should not overwrite existing meaning',
          meaning_bn: 'ওভাররাইট হবে না',
          synonyms: ['brand_new_synonym'],
          antonyms: [],
          examples: ['A brand new example sentence.'],
          source: 'Custom Journal',
          year: '2027 Edition',
        },
        { bad: 'invalid row' },
      ];
      const dry3 = await dryRunImport(db, mergeInput);
      expect(dry3.newCount).toBe(0);
      expect(dry3.mergedCount).toBe(1);
      expect(dry3.skippedCount).toBe(0);
      expect(dry3.invalidCount).toBe(1);

      await commitImportBatch(db, dry3, new Date('2027-01-02T10:00:00.000Z'));

      const afterMerge = (await getWordById(db, firstWord.id))!;
      // Existing meaning preserved, new synonym/example/source/year unioned
      expect(afterMerge.meaning_en).toBe(firstWord.meaning_en);
      expect(afterMerge.synonyms).toContain('brand_new_synonym');
      expect(afterMerge.examples).toContain('A brand new example sentence.');
      expect(afterMerge.source).toContain('Custom Journal');
      expect(afterMerge.year).toContain('2027 Edition');

      // SM-2 & Mountain state completely untouched!
      expect(afterMerge.status).toBe('learning');
      expect(afterMerge.mountain_group).toBe(1);
      expect(afterMerge.first_learned_at).toBe(t0.toISOString());
      expect(afterMerge.repetitions).toBe(1);
      expect(afterMerge.ease_factor).toBe(2.65);
    } finally {
      close();
    }
  });
});
