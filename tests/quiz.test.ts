import {
  getAllVocabForDistractors,
  getQuizTargetPool,
  recordQuizReview,
} from '../src/db/repositories/quizRepo';
import { createWord, recordSm2Review } from '../src/db/repositories/vocabRepo';
import { countEligibleQuizWords, generateQuizSession } from '../src/domain/quiz';
import { createTestDb } from './helpers/sqliteTestAdapter';

function seededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

describe('Quiz MCQ generator & quizRepo', () => {
  test('auto-skips empty antonyms (Abattoir / Ecological) and guarantees zero distractor overlap', async () => {
    const { db, close } = createTestDb();
    try {
      const now = new Date('2027-01-01T10:00:00.000Z');
      await createWord(
        db,
        {
          word: 'Abattoir',
          meaning_en: 'A slaughterhouse',
          meaning_bn: 'কসাইখানা',
          synonyms: ['slaughterhouse', 'shambles'],
          antonyms: [],
          category: 'One-Word',
          source: 'Source A',
        },
        now,
      );
      await createWord(
        db,
        {
          word: 'Ecological',
          meaning_en: 'Relating to the environment',
          meaning_bn: 'পরিবেশগত',
          synonyms: ['environmental'],
          antonyms: [],
          category: 'One-Word',
          source: 'Source A',
        },
        now,
      );
      await createWord(
        db,
        {
          word: 'Capricious',
          meaning_en: 'Given to sudden changes of mood',
          meaning_bn: 'খেয়ালি',
          synonyms: ['fickle', 'whimsical'],
          antonyms: ['steadfast', 'consistent'],
          category: 'Synonym/Antonym',
          source: 'Source A, Source B',
          year: '40th',
        },
        now,
      );
      await createWord(
        db,
        {
          word: 'Benevolent',
          meaning_en: 'Well-meaning and kindly',
          meaning_bn: 'দয়ালু',
          synonyms: ['kind', 'charitable'],
          antonyms: ['malevolent', 'cruel'],
          category: 'Synonym/Antonym',
          source: 'Source B',
          year: '44th',
        },
        now,
      );
      await createWord(
        db,
        {
          word: 'Ephemeral',
          meaning_en: 'Lasting for a very short time',
          meaning_bn: 'ক্ষণস্থায়ী',
          synonyms: ['transient', 'fleeting'],
          antonyms: ['permanent', 'enduring'],
          category: 'Synonym/Antonym',
          source: 'Source B',
          year: '4th',
        },
        now,
      );

      const all = await getAllVocabForDistractors(db);

      // Antonym mode must skip Abattoir & Ecological (only 3 eligible)
      expect(countEligibleQuizWords(all, 'antonym')).toBe(3);
      const antQuestions = generateQuizSession(all, all, 'antonym', 10, seededRng(42));
      expect(antQuestions).toHaveLength(3);
      expect(antQuestions.map((q) => q.word)).not.toContain('Abattoir');
      expect(antQuestions.map((q) => q.word)).not.toContain('Ecological');

      // Verify zero distractor overlap with target word, synonyms, or antonyms
      const byId = new Map(all.map((w) => [w.id, w]));
      for (const q of antQuestions) {
        expect(q.options).toHaveLength(4);
        expect(q.options[q.correctIndex]).toBe(q.correctAnswer);
        const entry = byId.get(q.vocabId)!;
        const forbidden = new Set(
          [entry.word, ...entry.synonyms, ...entry.antonyms].map((s) => s.toLowerCase()),
        );
        const distractors = q.options.filter((_, idx) => idx !== q.correctIndex);
        expect(new Set(distractors.map((d) => d.toLowerCase())).size).toBe(3);
        for (const d of distractors) {
          expect(forbidden.has(d.toLowerCase())).toBe(false);
        }
      }

      // Mixed mode produces valid 4-option questions and never picks antonym for Abattoir/Ecological
      const mixed = generateQuizSession(all, all, 'mixed', 10, seededRng(99));
      expect(mixed).toHaveLength(5);
      for (const q of mixed) {
        if (q.word === 'Abattoir' || q.word === 'Ecological') {
          expect(q.kind).not.toBe('antonym');
        }
        expect(q.options).toHaveLength(4);
      }

      // quizRepo filters + learnedOnly + review_logs recording
      const learnedTarget = all.find((w) => w.word === 'Capricious')!;
      await recordSm2Review(db, learnedTarget.id, 'good', now);

      const learnedPool = await getQuizTargetPool(db, { learnedOnly: true });
      expect(learnedPool.map((w) => w.word)).toEqual(['Capricious']);

      const year4Pool = await getQuizTargetPool(db, { year: '4th' });
      expect(year4Pool.map((w) => w.word)).toEqual(['Ephemeral']);

      await recordQuizReview(db, learnedTarget.id, true, now);
      const log = await db.getFirstAsync<{ mode: string; rating: string }>(
        "SELECT mode, rating FROM review_logs WHERE vocab_id = ? AND mode = 'quiz'",
        [learnedTarget.id],
      );
      expect(log).toEqual({ mode: 'quiz', rating: 'correct' });
    } finally {
      close();
    }
  });
});
