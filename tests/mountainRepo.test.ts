import {
  finishMountainSession,
  getMountainGroupWords,
  getMountainOverview,
  recordMountainReview,
} from '../src/db/repositories/mountainRepo';
import { updateSetting } from '../src/db/repositories/settingsRepo';
import { createWord, getWordById, recordSm2Review } from '../src/db/repositories/vocabRepo';
import { createTestDb } from './helpers/sqliteTestAdapter';

describe('mountainRepo SQL integration', () => {
  test('overview tracks groups, word order, and daily session upserts', async () => {
    const { db, close } = createTestDb();
    try {
      await updateSetting(db, 'mountain_group_size', 2);
      const t1 = new Date('2027-01-01T08:00:00.000Z');
      const t2 = new Date('2027-01-01T08:01:00.000Z');
      const t3 = new Date('2027-01-01T08:02:00.000Z');

      const w1 = await createWord(db, { word: 'First', meaning_en: '1', meaning_bn: '১' }, t1);
      const w2 = await createWord(db, { word: 'Second', meaning_en: '2', meaning_bn: '২' }, t1);
      const w3 = await createWord(db, { word: 'Third', meaning_en: '3', meaning_bn: '৩' }, t1);

      await recordSm2Review(db, w1.id, 'good', t1);
      await recordSm2Review(db, w2.id, 'good', t2);
      await recordSm2Review(db, w3.id, 'good', t3);

      const g1Words = await getMountainGroupWords(db, 1);
      expect(g1Words.map((w) => w.word)).toEqual(['First', 'Second']);

      const before = await getMountainOverview(db, '2027-01-01');
      expect(before.totalGroups).toBe(2);
      expect(before.revisedTodayCount).toBe(0);
      expect(before.totalLearnedWords).toBe(3);

      await finishMountainSession(db, '2027-01-01', 1, 2, 1, 1, t3);
      // Upsert same date + group updates counts rather than throwing UNIQUE error
      await finishMountainSession(db, '2027-01-01', 1, 2, 2, 0, t3);

      const after = await getMountainOverview(db, '2027-01-01');
      expect(after.revisedTodayCount).toBe(1);
      const group1 = after.groups.find((g) => g.group === 1);
      expect(group1?.revisedToday).toBe(true);
      expect(group1?.todayKnew).toBe(2);
      expect(group1?.todayForgot).toBe(0);
    } finally {
      close();
    }
  });

  test('recordMountainReview Forgot syncs due_at & status without altering repetitions/EF/group', async () => {
    const { db, close } = createTestDb();
    try {
      const t0 = new Date('2027-01-01T08:00:00.000Z');
      const w = await createWord(db, { word: 'Steadfast', meaning_en: 'firm', meaning_bn: 'দৃঢ়' }, t0);

      // Push word to mastered state (easy x3 -> mastered)
      await recordSm2Review(db, w.id, 'easy', t0);
      await recordSm2Review(db, w.id, 'easy', new Date('2027-01-05T08:00:00.000Z'));
      const mastered = await recordSm2Review(db, w.id, 'easy', new Date('2027-01-19T08:00:00.000Z'));
      expect(mastered.status).toBe('mastered');
      expect(mastered.repetitions).toBe(3);
      const prevEf = mastered.ease_factor;
      const prevGroup = mastered.mountain_group;

      // Forgot with syncSm2 = false -> leaves vocab untouched
      const tSyncOff = new Date('2027-01-20T09:00:00.000Z');
      await recordMountainReview(db, w.id, 'forgot', tSyncOff, false);
      const afterOff = (await getWordById(db, w.id))!;
      expect(afterOff.status).toBe('mastered');
      expect(afterOff.due_at).toBe(mastered.due_at);

      // Forgot with syncSm2 = true -> sets due_at = now & status = 'learning', preserves reps/EF/group
      const tSyncOn = new Date('2027-01-20T10:00:00.000Z');
      await recordMountainReview(db, w.id, 'forgot', tSyncOn, true);
      const afterOn = (await getWordById(db, w.id))!;
      expect(afterOn.status).toBe('learning');
      expect(afterOn.due_at).toBe(tSyncOn.toISOString());
      expect(afterOn.repetitions).toBe(3);
      expect(afterOn.ease_factor).toBe(prevEf);
      expect(afterOn.mountain_group).toBe(prevGroup);

      // Both mountain reviews logged
      const logs = await db.getAllAsync<{ mode: string; rating: string }>(
        "SELECT mode, rating FROM review_logs WHERE vocab_id = ? AND mode = 'mountain'",
        [w.id],
      );
      expect(logs).toHaveLength(2);
    } finally {
      close();
    }
  });
});
