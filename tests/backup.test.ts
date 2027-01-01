import { exportAllTables, restoreAllTables } from '../src/db/repositories/dataRepo';
import { finishMountainSession, recordMountainReview } from '../src/db/repositories/mountainRepo';
import { recordQuizReview } from '../src/db/repositories/quizRepo';
import { getSettings, updateSetting } from '../src/db/repositories/settingsRepo';
import { createWord, recordSm2Review } from '../src/db/repositories/vocabRepo';
import {
  formatBackupFilename,
  parseBackupJsonText,
  validateBackupPayload,
} from '../src/domain/backup';
import { createTestDb } from './helpers/sqliteTestAdapter';

describe('4-table Backup & Restore round-trip', () => {
  test('exports all 4 tables and restores them atomically with exact equality', async () => {
    const src = createTestDb();
    const dst = createTestDb();
    try {
      const t0 = new Date('2027-01-01T09:00:00.000Z');
      await updateSetting(src.db, 'daily_new_limit', 18);
      await updateSetting(src.db, 'theme', 'dark');

      const w1 = await createWord(
        src.db,
        {
          word: 'Capricious',
          meaning_en: 'Given to sudden changes of mood',
          meaning_bn: 'খেয়ালি',
          synonyms: ['fickle'],
          antonyms: ['steadfast'],
          examples: ['Capricious weather'],
          category: 'One-Word',
          source: 'Daily Star',
          year: '40th',
        },
        t0,
      );
      const w2 = await createWord(
        src.db,
        {
          word: 'Ephemeral',
          meaning_en: 'Short-lived',
          meaning_bn: 'ক্ষণস্থায়ী',
          category: 'Editorial',
          source: 'Journal',
        },
        t0,
      );

      await recordSm2Review(src.db, w1.id, 'good', t0);
      await recordMountainReview(src.db, w1.id, 'knew', t0, true);
      await recordQuizReview(src.db, w2.id, false, t0);
      await finishMountainSession(src.db, '2027-01-01', 1, 1, 1, 0, t0);

      const exported = await exportAllTables(src.db, t0);
      expect(exported.app).toBe('LexiFlow');
      expect(exported.schema_version).toBe(1);
      expect(exported.tables.vocab).toHaveLength(2);
      expect(exported.tables.review_logs).toHaveLength(3);
      expect(exported.tables.mountain_sessions).toHaveLength(1);
      expect(exported.tables.settings.length).toBeGreaterThanOrEqual(6);

      // Seed destination with stale data that must be wiped on restore
      await createWord(dst.db, { word: 'StaleWord', meaning_en: 'old', meaning_bn: 'পুরনো' }, t0);

      const jsonStr = JSON.stringify(exported);
      const parsed = parseBackupJsonText(jsonStr);
      await restoreAllTables(dst.db, parsed);

      const reExported = await exportAllTables(dst.db, t0);
      expect(reExported.tables).toEqual(exported.tables);
    } finally {
      src.close();
      dst.close();
    }
  });

  test('rejects invalid payloads, unsupported schema_version, and broken FK references without mutating DB', async () => {
    const { db, close } = createTestDb();
    try {
      const t0 = new Date('2027-01-01T09:00:00.000Z');
      await createWord(db, { word: 'SafeWord', meaning_en: 'keep me', meaning_bn: 'রাখো' }, t0);

      expect(() => parseBackupJsonText('{bad json')).toThrow(/not valid JSON/);

      expect(() =>
        validateBackupPayload({
          app: 'LexiFlow',
          schema_version: 99,
          exported_at: t0.toISOString(),
          tables: { vocab: [], review_logs: [], mountain_sessions: [], settings: [] },
        }),
      ).toThrow(/Unsupported backup schema_version/);

      expect(() =>
        validateBackupPayload({
          app: 'LexiFlow',
          schema_version: 1,
          exported_at: t0.toISOString(),
          tables: { vocab: [], review_logs: [], settings: [] },
        }),
      ).toThrow(/mountain_sessions/);

      const brokenFk = {
        app: 'LexiFlow',
        schema_version: 1,
        exported_at: t0.toISOString(),
        tables: {
          vocab: [],
          review_logs: [{ id: 1, vocab_id: 999, mode: 'sm2', rating: 'good', reviewed_at: t0.toISOString() }],
          mountain_sessions: [],
          settings: [],
        },
      };
      expect(() => validateBackupPayload(brokenFk)).toThrow(/review_logs references missing vocab_id/);

      // Ensure DB was never touched
      const rows = await db.getAllAsync<{ word: string }>('SELECT word FROM vocab');
      expect(rows.map((r) => r.word)).toEqual(['SafeWord']);

      expect(formatBackupFilename(new Date(2027, 0, 2, 14, 5, 9))).toBe(
        'lexiflow-backup-20270102-140509.json',
      );
    } finally {
      close();
    }
  });

  test('restoring an older backup without tts_language/tts_rate succeeds and backfills defaults', async () => {
    const src = createTestDb();
    const dst = createTestDb();
    try {
      const t0 = new Date('2027-01-01T09:00:00.000Z');
      await createWord(src.db, { word: 'Legacy', meaning_en: 'old', meaning_bn: 'পুরনো' }, t0);
      const exported = await exportAllTables(src.db, t0);
      exported.tables.settings = exported.tables.settings.filter(
        (s) => s.key !== 'tts_language' && s.key !== 'tts_rate',
      );

      await restoreAllTables(dst.db, exported);
      const restoredSettings = await getSettings(dst.db);
      expect(restoredSettings.tts_language).toBe('en-US');
      expect(restoredSettings.tts_rate).toBe(0.9);
    } finally {
      src.close();
      dst.close();
    }
  });
});
