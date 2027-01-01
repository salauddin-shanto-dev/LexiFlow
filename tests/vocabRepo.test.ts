import { getSettings, updateSetting } from '../src/db/repositories/settingsRepo';
import {
  createWord,
  deleteWord,
  getDistinctFilterTokens,
  getStudyQueue,
  queryLibrary,
  recordSm2Review,
  toggleLeech,
  updateWord,
} from '../src/db/repositories/vocabRepo';
import { createTestDb } from './helpers/sqliteTestAdapter';

describe('settingsRepo & vocabRepo SQL integration', () => {
  test('settingsRepo reads defaults and persists updates', async () => {
    const { db, close } = createTestDb();
    try {
      const defaults = await getSettings(db);
      expect(defaults).toEqual({
        daily_new_limit: 10,
        mountain_group_size: 15,
        mountain_sync_sm2: true,
        theme: 'system',
        one_word_front_mode: 'meaning',
        schema_version: 1,
        core_seed_version: 0,
        tts_language: 'en-US',
        tts_rate: 0.9,
      });

      await updateSetting(db, 'daily_new_limit', 20);
      await updateSetting(db, 'mountain_sync_sm2', false);
      await updateSetting(db, 'theme', 'dark');
      await updateSetting(db, 'tts_language', 'en-GB');
      await updateSetting(db, 'tts_rate', 0.75);

      const updated = await getSettings(db);
      expect(updated.daily_new_limit).toBe(20);
      expect(updated.mountain_sync_sm2).toBe(false);
      expect(updated.theme).toBe('dark');
      expect(updated.tts_language).toBe('en-GB');
      expect(updated.tts_rate).toBe(0.75);

      // Existing-DB compatibility: deleting TTS keys falls back safely to defaults
      await db.runAsync("DELETE FROM settings WHERE key IN ('tts_language', 'tts_rate')");
      const fallback = await getSettings(db);
      expect(fallback.tts_language).toBe('en-US');
      expect(fallback.tts_rate).toBe(0.9);
    } finally {
      close();
    }
  });

  test('Study queue orders due cards first then new cards by serial_num ASC, respects daily_new_limit', async () => {
    const { db, close } = createTestDb();
    try {
      await updateSetting(db, 'daily_new_limit', 2);
      const t0 = new Date('2027-01-01T10:00:00.000Z');

      const w10 = await createWord(
        db,
        { serial: '0010', word: 'Zebra', meaning_en: 'm10', meaning_bn: 'ব১০' },
        t0,
      );
      const w2 = await createWord(
        db,
        { serial: '0002', word: 'Alpha', meaning_en: 'm2', meaning_bn: 'ব২' },
        t0,
      );
      const w10000 = await createWord(
        db,
        { serial: '10000', word: 'Mega', meaning_en: 'm10000', meaning_bn: 'ব১০০০০' },
        t0,
      );

      // Initially new cards ordered by serial_num ASC, limited to 2 (w2, w10)
      const q1 = await getStudyQueue(db, t0);
      expect(q1.dueCount).toBe(0);
      expect(q1.newCount).toBe(2);
      expect(q1.queue.map((w) => w.id)).toEqual([w2.id, w10.id]);

      // Review w2 with Again (due in +10m)
      await recordSm2Review(db, w2.id, 'again', t0);

      // 11 minutes later: w2 is due, 1 new word already learned today so only 1 new remains (w10)
      const t1 = new Date('2027-01-01T10:11:00.000Z');
      const q2 = await getStudyQueue(db, t1);
      expect(q2.dueCount).toBe(1);
      expect(q2.newCount).toBe(1);
      expect(q2.queue.map((w) => w.id)).toEqual([w2.id, w10.id]);

      // Review w10 -> daily new limit (2) reached for today, so w10000 waits until tomorrow
      await recordSm2Review(db, w10.id, 'good', t1);
      const q3 = await getStudyQueue(db, t1);
      expect(q3.newCount).toBe(0);
      expect(q3.queue.map((w) => w.id)).toEqual([w2.id]);

      // Next day: w10000 enters queue
      const nextDay = new Date('2027-01-02T10:15:00.000Z');
      const q4 = await getStudyQueue(db, nextDay);
      expect(q4.queue.some((w) => w.id === w10000.id)).toBe(true);
    } finally {
      close();
    }
  });

  test('First-learn Mountain assignment is atomic, rolls over at mountain_group_size, and stays immutable', async () => {
    const { db, close } = createTestDb();
    try {
      await updateSetting(db, 'mountain_group_size', 2);
      const now = new Date('2027-01-01T08:00:00.000Z');

      const w1 = await createWord(db, { word: 'One', meaning_en: '1', meaning_bn: '১' }, now);
      const w2 = await createWord(db, { word: 'Two', meaning_en: '2', meaning_bn: '২' }, now);
      const w3 = await createWord(db, { word: 'Three', meaning_en: '3', meaning_bn: '৩' }, now);

      const r1 = await recordSm2Review(db, w1.id, 'again', now);
      const r2 = await recordSm2Review(db, w2.id, 'good', now);
      const r3 = await recordSm2Review(db, w3.id, 'easy', now);

      expect(r1.mountain_group).toBe(1);
      expect(r1.first_learned_at).toBe(now.toISOString());
      expect(r2.mountain_group).toBe(1);
      expect(r3.mountain_group).toBe(2);

      // Changing group size & re-reviewing w1 must NEVER change its group or first_learned_at
      await updateSetting(db, 'mountain_group_size', 50);
      const later = new Date('2027-01-02T08:00:00.000Z');
      const r1Again = await recordSm2Review(db, w1.id, 'good', later);
      expect(r1Again.mountain_group).toBe(1);
      expect(r1Again.first_learned_at).toBe(now.toISOString());
    } finally {
      close();
    }
  });

  test('queryLibrary filters accurately, toggleLeech flips, and deleteWord cascades review_logs', async () => {
    const { db, close } = createTestDb();
    try {
      const now = new Date('2027-01-01T09:00:00.000Z');
      const w1 = await createWord(
        db,
        {
          word: 'Capricious',
          meaning_en: 'Given to sudden changes of mood',
          meaning_bn: 'খেয়ালি',
          synonyms: ['fickle', 'whimsical'],
          category: 'One-Word',
          source: 'Daily Star, Alpha',
          year: '44th',
        },
        now,
      );
      await createWord(
        db,
        {
          word: 'Abattoir',
          meaning_en: 'Slaughterhouse',
          meaning_bn: 'কসাইখানা',
          category: 'Editorial',
          source: 'Beta',
          year: '4th',
        },
        now,
      );

      // Search across Bangla & synonyms
      expect((await queryLibrary(db, { search: 'খেয়ালি' })).map((w) => w.word)).toEqual([
        'Capricious',
      ]);
      expect((await queryLibrary(db, { search: 'whimsical' })).map((w) => w.word)).toEqual([
        'Capricious',
      ]);

      // Exact comma-token year filter: 4th must NOT match 44th
      expect((await queryLibrary(db, { year: '4th' })).map((w) => w.word)).toEqual(['Abattoir']);
      expect((await queryLibrary(db, { source: 'Daily Star' })).map((w) => w.word)).toEqual([
        'Capricious',
      ]);

      const tokens = await getDistinctFilterTokens(db);
      expect(tokens.sources).toEqual(['Alpha', 'Beta', 'Daily Star']);
      expect(tokens.years).toEqual(['44th', '4th']);

      // Inline update & leech toggle
      const edited = await updateWord(db, w1.id, { meaning_en: 'Fickle and unpredictable' }, now);
      expect(edited.meaning_en).toBe('Fickle and unpredictable');

      const leeched = await toggleLeech(db, w1.id, now);
      expect(leeched.is_leech).toBe(true);
      expect((await queryLibrary(db, { isLeech: true })).map((w) => w.id)).toEqual([w1.id]);

      // Review + delete verifies ON DELETE CASCADE on review_logs
      await recordSm2Review(db, w1.id, 'good', now);
      const beforeLogs = await db.getFirstAsync<{ cnt: number }>(
        'SELECT COUNT(*) AS cnt FROM review_logs WHERE vocab_id = ?',
        [w1.id],
      );
      expect(beforeLogs?.cnt).toBe(1);

      await deleteWord(db, w1.id);
      const afterLogs = await db.getFirstAsync<{ cnt: number }>(
        'SELECT COUNT(*) AS cnt FROM review_logs WHERE vocab_id = ?',
        [w1.id],
      );
      expect(afterLogs?.cnt).toBe(0);
    } finally {
      close();
    }
  });
});
