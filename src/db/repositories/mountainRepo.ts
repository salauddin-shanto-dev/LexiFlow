import type { DbAdapter } from '../adapter';
import type {
  MountainOutcome,
  MountainSessionRow,
  VocabEntry,
  VocabRow,
} from '../../types/vocab';
import { hydrateVocabRow } from './vocabRepo';

export interface MountainGroupSummary {
  group: number;
  wordCount: number;
  revisedToday: boolean;
  todayKnew: number | null;
  todayForgot: number | null;
  todayCompletedAt: string | null;
}

export interface MountainOverview {
  groups: MountainGroupSummary[];
  totalGroups: number;
  revisedTodayCount: number;
  totalLearnedWords: number;
}

export async function getMountainOverview(
  db: DbAdapter,
  localDateStr: string,
): Promise<MountainOverview> {
  const groupRows = await db.getAllAsync<{ mountain_group: number; word_count: number }>(
    `SELECT mountain_group, COUNT(*) AS word_count
     FROM vocab
     WHERE mountain_group IS NOT NULL
     GROUP BY mountain_group
     ORDER BY mountain_group DESC`,
  );

  const sessionRows = await db.getAllAsync<MountainSessionRow>(
    'SELECT * FROM mountain_sessions WHERE session_date = ?',
    [localDateStr],
  );
  const sessionByGroup = new Map<number, MountainSessionRow>();
  for (const s of sessionRows) {
    sessionByGroup.set(s.mountain_group, s);
  }

  let revisedTodayCount = 0;
  let totalLearnedWords = 0;

  const groups: MountainGroupSummary[] = groupRows.map((g) => {
    totalLearnedWords += g.word_count;
    const session = sessionByGroup.get(g.mountain_group);
    if (session) revisedTodayCount += 1;
    return {
      group: g.mountain_group,
      wordCount: g.word_count,
      revisedToday: Boolean(session),
      todayKnew: session ? session.knew_count : null,
      todayForgot: session ? session.forgot_count : null,
      todayCompletedAt: session ? session.completed_at : null,
    };
  });

  return {
    groups,
    totalGroups: groups.length,
    revisedTodayCount,
    totalLearnedWords,
  };
}

export async function getMountainGroupWords(
  db: DbAdapter,
  group: number,
): Promise<VocabEntry[]> {
  const rows = await db.getAllAsync<VocabRow>(
    `SELECT * FROM vocab
     WHERE mountain_group = ?
     ORDER BY first_learned_at ASC, serial_num ASC, id ASC`,
    [group],
  );
  return rows.map(hydrateVocabRow);
}

export async function recordMountainReview(
  db: DbAdapter,
  vocabId: number,
  outcome: MountainOutcome,
  now: Date = new Date(),
  syncSm2: boolean = true,
): Promise<void> {
  const nowIso = now.toISOString();

  await db.withWriteTransaction(async () => {
    await db.runAsync(
      `INSERT INTO review_logs (vocab_id, mode, rating, reviewed_at)
       VALUES (?, 'mountain', ?, ?)`,
      [vocabId, outcome, nowIso],
    );

    if (outcome === 'forgot' && syncSm2) {
      await db.runAsync(
        `UPDATE vocab
         SET due_at = ?,
             status = 'learning',
             updated_at = ?
         WHERE id = ?`,
        [nowIso, nowIso, vocabId],
      );
    }
  });
}

export async function finishMountainSession(
  db: DbAdapter,
  localDateStr: string,
  group: number,
  totalWords: number,
  knewCount: number,
  forgotCount: number,
  now: Date = new Date(),
): Promise<void> {
  const nowIso = now.toISOString();

  await db.withWriteTransaction(async () => {
    await db.runAsync(
      `INSERT INTO mountain_sessions (
        session_date, mountain_group, total_words, knew_count, forgot_count, completed_at
      ) VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(session_date, mountain_group) DO UPDATE SET
        total_words = excluded.total_words,
        knew_count = excluded.knew_count,
        forgot_count = excluded.forgot_count,
        completed_at = excluded.completed_at`,
      [localDateStr, group, totalWords, knewCount, forgotCount, nowIso],
    );
  });
}
