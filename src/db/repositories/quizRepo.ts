import type { DbAdapter, SqlParam } from '../adapter';
import { buildTokenMatchSql } from '../../domain/normalize';
import type { VocabEntry, VocabRow } from '../../types/vocab';
import { hydrateVocabRow } from './vocabRepo';

export interface QuizFilterOptions {
  category?: string | null;
  source?: string | null;
  year?: string | null;
  learnedOnly?: boolean;
}

export async function getQuizTargetPool(
  db: DbAdapter,
  filters: QuizFilterOptions = {},
): Promise<VocabEntry[]> {
  const clauses: string[] = [];
  const params: SqlParam[] = [];

  if (filters.category) {
    clauses.push('category = ?');
    params.push(filters.category.trim());
  }

  if (filters.source) {
    clauses.push(buildTokenMatchSql('source'));
    params.push(filters.source.trim());
  }

  if (filters.year) {
    clauses.push(buildTokenMatchSql('year'));
    params.push(filters.year.trim());
  }

  if (filters.learnedOnly) {
    clauses.push("status != 'new'");
  }

  const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
  const rows = await db.getAllAsync<VocabRow>(
    `SELECT * FROM vocab ${whereSql} ORDER BY serial_num ASC, id ASC`,
    params,
  );
  return rows.map(hydrateVocabRow);
}

export async function getAllVocabForDistractors(db: DbAdapter): Promise<VocabEntry[]> {
  const rows = await db.getAllAsync<VocabRow>('SELECT * FROM vocab ORDER BY id ASC');
  return rows.map(hydrateVocabRow);
}

export async function recordQuizReview(
  db: DbAdapter,
  vocabId: number,
  isCorrect: boolean,
  now: Date = new Date(),
): Promise<void> {
  const nowIso = now.toISOString();
  await db.withWriteTransaction(async () => {
    await db.runAsync(
      `INSERT INTO review_logs (vocab_id, mode, rating, reviewed_at)
       VALUES (?, 'quiz', ?, ?)`,
      [vocabId, isCorrect ? 'correct' : 'wrong', nowIso],
    );
  });
}
