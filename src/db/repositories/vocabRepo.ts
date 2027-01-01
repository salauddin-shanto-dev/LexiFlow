import type { DbAdapter, SqlParam } from '../adapter';
import { computeNextMountainGroup, getLocalDayBoundsIso } from '../../domain/mountain';
import {
  buildTokenMatchSql,
  canonicalizeTokens,
  extractLetter,
  formatSerial,
  normalizeWord,
  parseJsonStringArray,
  parseSerialNum,
  parseTokens,
  unionStringArray,
  unionTokens,
} from '../../domain/normalize';
import { calculateSm2Update } from '../../domain/sm2';
import type {
  Sm2Rating,
  VocabEntry,
  VocabInput,
  VocabRow,
  VocabStatus,
} from '../../types/vocab';
import { getSettings } from './settingsRepo';

export function hydrateVocabRow(row: VocabRow): VocabEntry {
  return {
    id: row.id,
    serial: row.serial,
    serial_num: row.serial_num,
    letter: row.letter,
    word: row.word,
    word_normalized: row.word_normalized,
    meaning_en: row.meaning_en,
    meaning_bn: row.meaning_bn,
    synonyms: parseJsonStringArray(row.synonyms_json),
    antonyms: parseJsonStringArray(row.antonyms_json),
    examples: parseJsonStringArray(row.examples_json),
    category: row.category,
    source: row.source,
    year: row.year,
    status: row.status,
    ease_factor: row.ease_factor,
    interval_days: row.interval_days,
    repetitions: row.repetitions,
    due_at: row.due_at,
    last_reviewed_at: row.last_reviewed_at,
    lapses: row.lapses,
    is_leech: row.is_leech === 1,
    first_learned_at: row.first_learned_at,
    mountain_group: row.mountain_group,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

export interface StudyQueueResult {
  queue: VocabEntry[];
  dueCount: number;
  newCount: number;
  reviewedTodayCount: number;
  newLearnedTodayCount: number;
  dailyNewLimit: number;
}

export async function getStudyQueue(
  db: DbAdapter,
  now: Date = new Date(),
): Promise<StudyQueueResult> {
  const settings = await getSettings(db);
  const nowIso = now.toISOString();
  const { startIso, endIso } = getLocalDayBoundsIso(now);

  const dueRows = await db.getAllAsync<VocabRow>(
    `SELECT * FROM vocab
     WHERE status != 'new' AND due_at IS NOT NULL AND due_at <= ?
     ORDER BY due_at ASC, id ASC`,
    [nowIso],
  );

  const learnedTodayRow = await db.getFirstAsync<{ cnt: number }>(
    `SELECT COUNT(*) AS cnt FROM vocab
     WHERE first_learned_at IS NOT NULL
       AND first_learned_at >= ? AND first_learned_at < ?`,
    [startIso, endIso],
  );
  const newLearnedTodayCount = learnedTodayRow?.cnt ?? 0;

  const remainingNew = Math.max(0, settings.daily_new_limit - newLearnedTodayCount);
  const newRows =
    remainingNew > 0
      ? await db.getAllAsync<VocabRow>(
          `SELECT * FROM vocab
           WHERE status = 'new'
           ORDER BY serial_num ASC, id ASC
           LIMIT ?`,
          [remainingNew],
        )
      : [];

  const reviewedTodayRow = await db.getFirstAsync<{ cnt: number }>(
    `SELECT COUNT(*) AS cnt FROM review_logs
     WHERE mode = 'sm2' AND reviewed_at >= ? AND reviewed_at < ?`,
    [startIso, endIso],
  );

  const dueEntries = dueRows.map(hydrateVocabRow);
  const newEntries = newRows.map(hydrateVocabRow);

  return {
    queue: [...dueEntries, ...newEntries],
    dueCount: dueEntries.length,
    newCount: newEntries.length,
    reviewedTodayCount: reviewedTodayRow?.cnt ?? 0,
    newLearnedTodayCount,
    dailyNewLimit: settings.daily_new_limit,
  };
}

export async function recordSm2Review(
  db: DbAdapter,
  vocabId: number,
  rating: Sm2Rating,
  now: Date = new Date(),
): Promise<VocabEntry> {
  const nowIso = now.toISOString();

  return db.withWriteTransaction(async () => {
    const existing = await db.getFirstAsync<VocabRow>('SELECT * FROM vocab WHERE id = ?', [
      vocabId,
    ]);
    if (!existing) {
      throw new Error(`Vocab entry not found: ${vocabId}`);
    }

    const sm2 = calculateSm2Update(
      {
        status: existing.status,
        ease_factor: existing.ease_factor,
        interval_days: existing.interval_days,
        repetitions: existing.repetitions,
        lapses: existing.lapses,
        is_leech: existing.is_leech === 1,
      },
      rating,
      now,
    );

    let candidateGroup: number | null = existing.mountain_group;
    if (candidateGroup === null) {
      const sizeRow = await db.getFirstAsync<{ value: string }>(
        "SELECT value FROM settings WHERE key = 'mountain_group_size'",
      );
      const parsedSize = sizeRow ? Number.parseInt(sizeRow.value, 10) : 15;
      const groupSize = Number.isFinite(parsedSize) && parsedSize >= 1 ? parsedSize : 15;

      const latest = await db.getFirstAsync<{ mountain_group: number; cnt: number }>(
        `SELECT mountain_group, COUNT(*) AS cnt
         FROM vocab
         WHERE mountain_group IS NOT NULL
         GROUP BY mountain_group
         ORDER BY mountain_group DESC
         LIMIT 1`,
      );
      candidateGroup = computeNextMountainGroup(
        latest ? latest.mountain_group : null,
        latest ? latest.cnt : 0,
        groupSize,
      );
    }

    await db.runAsync(
      `UPDATE vocab
       SET status = ?,
           ease_factor = ?,
           interval_days = ?,
           repetitions = ?,
           due_at = ?,
           last_reviewed_at = ?,
           lapses = ?,
           is_leech = ?,
           first_learned_at = COALESCE(first_learned_at, ?),
           mountain_group = COALESCE(mountain_group, ?),
           updated_at = ?
       WHERE id = ?`,
      [
        sm2.status,
        sm2.ease_factor,
        sm2.interval_days,
        sm2.repetitions,
        sm2.due_at,
        sm2.last_reviewed_at,
        sm2.lapses,
        sm2.is_leech ? 1 : 0,
        nowIso,
        candidateGroup,
        nowIso,
        vocabId,
      ],
    );

    await db.runAsync(
      `INSERT INTO review_logs (vocab_id, mode, rating, reviewed_at)
       VALUES (?, 'sm2', ?, ?)`,
      [vocabId, rating, nowIso],
    );

    const updated = await db.getFirstAsync<VocabRow>('SELECT * FROM vocab WHERE id = ?', [
      vocabId,
    ]);
    if (!updated) {
      throw new Error(`Failed to reload vocab entry after review: ${vocabId}`);
    }
    return hydrateVocabRow(updated);
  });
}

export interface LibraryFilters {
  search?: string;
  letter?: string | null;
  category?: string | null;
  source?: string | null;
  year?: string | null;
  status?: VocabStatus | null;
  isLeech?: boolean;
}

function escapeLike(raw: string): string {
  return raw.replace(/[\\%_]/g, '\\$&');
}

export async function queryLibrary(
  db: DbAdapter,
  filters: LibraryFilters = {},
): Promise<VocabEntry[]> {
  const clauses: string[] = [];
  const params: SqlParam[] = [];

  const search = filters.search?.trim();
  if (search) {
    const pattern = `%${escapeLike(search.toLowerCase())}%`;
    clauses.push(
      `(lower(word) LIKE ? ESCAPE '\\'
        OR lower(meaning_en) LIKE ? ESCAPE '\\'
        OR lower(meaning_bn) LIKE ? ESCAPE '\\'
        OR lower(synonyms_json) LIKE ? ESCAPE '\\'
        OR lower(antonyms_json) LIKE ? ESCAPE '\\')`,
    );
    params.push(pattern, pattern, pattern, pattern, pattern);
  }

  if (filters.letter) {
    clauses.push('letter = ?');
    params.push(filters.letter.trim().toUpperCase());
  }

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

  if (filters.status) {
    clauses.push('status = ?');
    params.push(filters.status);
  }

  if (filters.isLeech) {
    clauses.push('is_leech = 1');
  }

  const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
  const rows = await db.getAllAsync<VocabRow>(
    `SELECT * FROM vocab ${whereSql} ORDER BY serial_num ASC, id ASC`,
    params,
  );
  return rows.map(hydrateVocabRow);
}

export async function getWordById(db: DbAdapter, id: number): Promise<VocabEntry | null> {
  const row = await db.getFirstAsync<VocabRow>('SELECT * FROM vocab WHERE id = ?', [id]);
  return row ? hydrateVocabRow(row) : null;
}

export async function findWordByNormalized(
  db: DbAdapter,
  word: string,
): Promise<VocabEntry | null> {
  const normalized = normalizeWord(word);
  if (!normalized) return null;
  const row = await db.getFirstAsync<VocabRow>(
    'SELECT * FROM vocab WHERE word_normalized = ?',
    [normalized],
  );
  return row ? hydrateVocabRow(row) : null;
}

export async function createWord(
  db: DbAdapter,
  input: VocabInput,
  now: Date = new Date(),
): Promise<VocabEntry> {
  const word = input.word.trim();
  const wordNormalized = normalizeWord(word);
  if (!wordNormalized) {
    throw new Error('Word cannot be empty');
  }
  const nowIso = now.toISOString();

  return db.withWriteTransaction(async () => {
    const dup = await db.getFirstAsync<{ id: number }>(
      'SELECT id FROM vocab WHERE word_normalized = ?',
      [wordNormalized],
    );
    if (dup) {
      throw new Error(`Duplicate word already exists: ${word}`);
    }

    let serialNum = parseSerialNum(input.serial);
    if (serialNum === null) {
      const maxRow = await db.getFirstAsync<{ max_num: number | null }>(
        'SELECT MAX(serial_num) AS max_num FROM vocab',
      );
      serialNum = (maxRow?.max_num ?? 0) + 1;
    }

    const serial = formatSerial(serialNum);
    const letter = input.letter?.trim() ? extractLetter(input.letter) : extractLetter(word);
    const synonyms = unionStringArray(input.synonyms ?? [], []);
    const antonyms = unionStringArray(input.antonyms ?? [], []);
    const examples = unionStringArray(input.examples ?? [], []);
    const category = input.category?.trim() || 'Editorial';
    const source = canonicalizeTokens(input.source);
    const year = canonicalizeTokens(input.year);

    const res = await db.runAsync(
      `INSERT INTO vocab (
        serial, serial_num, letter, word, word_normalized,
        meaning_en, meaning_bn, synonyms_json, antonyms_json, examples_json,
        category, source, year, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        serial,
        serialNum,
        letter,
        word,
        wordNormalized,
        input.meaning_en.trim(),
        input.meaning_bn.trim(),
        JSON.stringify(synonyms),
        JSON.stringify(antonyms),
        JSON.stringify(examples),
        category,
        source,
        year,
        nowIso,
        nowIso,
      ],
    );

    const created = await db.getFirstAsync<VocabRow>('SELECT * FROM vocab WHERE id = ?', [
      res.lastInsertRowId,
    ]);
    if (!created) {
      throw new Error('Failed to load newly created vocab entry');
    }
    return hydrateVocabRow(created);
  });
}

export async function updateWord(
  db: DbAdapter,
  id: number,
  patch: Partial<VocabInput>,
  now: Date = new Date(),
): Promise<VocabEntry> {
  const nowIso = now.toISOString();

  return db.withWriteTransaction(async () => {
    const existing = await db.getFirstAsync<VocabRow>('SELECT * FROM vocab WHERE id = ?', [id]);
    if (!existing) {
      throw new Error(`Vocab entry not found: ${id}`);
    }

    const nextWord = patch.word !== undefined ? patch.word.trim() : existing.word;
    const nextNormalized = normalizeWord(nextWord);
    if (!nextNormalized) {
      throw new Error('Word cannot be empty');
    }

    if (nextNormalized !== existing.word_normalized) {
      const collision = await db.getFirstAsync<{ id: number }>(
        'SELECT id FROM vocab WHERE word_normalized = ? AND id != ?',
        [nextNormalized, id],
      );
      if (collision) {
        throw new Error(`Another entry already uses the word: ${nextWord}`);
      }
    }

    const nextLetter =
      patch.letter !== undefined
        ? extractLetter(patch.letter)
        : patch.word !== undefined
          ? extractLetter(nextWord)
          : existing.letter;

    const nextMeaningEn =
      patch.meaning_en !== undefined ? patch.meaning_en.trim() : existing.meaning_en;
    const nextMeaningBn =
      patch.meaning_bn !== undefined ? patch.meaning_bn.trim() : existing.meaning_bn;
    const nextSynonyms =
      patch.synonyms !== undefined
        ? JSON.stringify(unionStringArray(patch.synonyms, []))
        : existing.synonyms_json;
    const nextAntonyms =
      patch.antonyms !== undefined
        ? JSON.stringify(unionStringArray(patch.antonyms, []))
        : existing.antonyms_json;
    const nextExamples =
      patch.examples !== undefined
        ? JSON.stringify(unionStringArray(patch.examples, []))
        : existing.examples_json;
    const nextCategory =
      patch.category !== undefined ? patch.category.trim() || existing.category : existing.category;
    const nextSource =
      patch.source !== undefined ? canonicalizeTokens(patch.source) : existing.source;
    const nextYear = patch.year !== undefined ? canonicalizeTokens(patch.year) : existing.year;

    await db.runAsync(
      `UPDATE vocab
       SET word = ?,
           word_normalized = ?,
           letter = ?,
           meaning_en = ?,
           meaning_bn = ?,
           synonyms_json = ?,
           antonyms_json = ?,
           examples_json = ?,
           category = ?,
           source = ?,
           year = ?,
           updated_at = ?
       WHERE id = ?`,
      [
        nextWord,
        nextNormalized,
        nextLetter,
        nextMeaningEn,
        nextMeaningBn,
        nextSynonyms,
        nextAntonyms,
        nextExamples,
        nextCategory,
        nextSource,
        nextYear,
        nowIso,
        id,
      ],
    );

    const updated = await db.getFirstAsync<VocabRow>('SELECT * FROM vocab WHERE id = ?', [id]);
    if (!updated) {
      throw new Error(`Failed to reload vocab entry: ${id}`);
    }
    return hydrateVocabRow(updated);
  });
}

export async function mergeIntoExistingWord(
  db: DbAdapter,
  existingId: number,
  incoming: VocabInput,
  now: Date = new Date(),
): Promise<VocabEntry> {
  const nowIso = now.toISOString();

  return db.withWriteTransaction(async () => {
    const existing = await db.getFirstAsync<VocabRow>('SELECT * FROM vocab WHERE id = ?', [
      existingId,
    ]);
    if (!existing) {
      throw new Error(`Vocab entry not found: ${existingId}`);
    }

    const meaningEn = existing.meaning_en.trim() || incoming.meaning_en.trim();
    const meaningBn = existing.meaning_bn.trim() || incoming.meaning_bn.trim();
    const synonyms = unionStringArray(
      parseJsonStringArray(existing.synonyms_json),
      incoming.synonyms ?? [],
    );
    const antonyms = unionStringArray(
      parseJsonStringArray(existing.antonyms_json),
      incoming.antonyms ?? [],
    );
    const examples = unionStringArray(
      parseJsonStringArray(existing.examples_json),
      incoming.examples ?? [],
    );
    const source = unionTokens(existing.source, incoming.source);
    const year = unionTokens(existing.year, incoming.year);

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
        meaningEn,
        meaningBn,
        JSON.stringify(synonyms),
        JSON.stringify(antonyms),
        JSON.stringify(examples),
        source,
        year,
        nowIso,
        existingId,
      ],
    );

    const updated = await db.getFirstAsync<VocabRow>('SELECT * FROM vocab WHERE id = ?', [
      existingId,
    ]);
    if (!updated) {
      throw new Error(`Failed to reload merged vocab entry: ${existingId}`);
    }
    return hydrateVocabRow(updated);
  });
}

export async function toggleLeech(
  db: DbAdapter,
  id: number,
  now: Date = new Date(),
): Promise<VocabEntry> {
  const nowIso = now.toISOString();

  return db.withWriteTransaction(async () => {
    await db.runAsync(
      `UPDATE vocab
       SET is_leech = CASE WHEN is_leech = 1 THEN 0 ELSE 1 END,
           updated_at = ?
       WHERE id = ?`,
      [nowIso, id],
    );
    const updated = await db.getFirstAsync<VocabRow>('SELECT * FROM vocab WHERE id = ?', [id]);
    if (!updated) {
      throw new Error(`Vocab entry not found: ${id}`);
    }
    return hydrateVocabRow(updated);
  });
}

export async function deleteWord(db: DbAdapter, id: number): Promise<void> {
  await db.withWriteTransaction(async () => {
    await db.runAsync('DELETE FROM vocab WHERE id = ?', [id]);
  });
}

export interface DistinctFilterTokens {
  letters: string[];
  categories: string[];
  sources: string[];
  years: string[];
}

export async function getDistinctFilterTokens(db: DbAdapter): Promise<DistinctFilterTokens> {
  const letterRows = await db.getAllAsync<{ letter: string }>(
    'SELECT DISTINCT letter FROM vocab ORDER BY letter ASC',
  );
  const categoryRows = await db.getAllAsync<{ category: string }>(
    'SELECT DISTINCT category FROM vocab ORDER BY category ASC',
  );
  const sourceRows = await db.getAllAsync<{ source: string | null }>(
    'SELECT DISTINCT source FROM vocab WHERE source IS NOT NULL',
  );
  const yearRows = await db.getAllAsync<{ year: string | null }>(
    'SELECT DISTINCT year FROM vocab WHERE year IS NOT NULL',
  );

  const sourceSet = new Map<string, string>();
  for (const r of sourceRows) {
    for (const token of parseTokens(r.source)) {
      const key = token.toLowerCase();
      if (!sourceSet.has(key)) sourceSet.set(key, token);
    }
  }

  const yearSet = new Map<string, string>();
  for (const r of yearRows) {
    for (const token of parseTokens(r.year)) {
      const key = token.toLowerCase();
      if (!yearSet.has(key)) yearSet.set(key, token);
    }
  }

  return {
    letters: letterRows.map((r) => r.letter),
    categories: categoryRows.map((r) => r.category),
    sources: Array.from(sourceSet.values()).sort((a, b) => a.localeCompare(b)),
    years: Array.from(yearSet.values()).sort((a, b) => a.localeCompare(b)),
  };
}
