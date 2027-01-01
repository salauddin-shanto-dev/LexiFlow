import type { QuizMode, VocabEntry } from '../types/vocab';

export type ResolvedQuestionKind = 'meaning' | 'synonym' | 'antonym';

export interface QuizQuestion {
  vocabId: number;
  word: string;
  meaning_en: string;
  meaning_bn: string;
  kind: ResolvedQuestionKind;
  prompt: string;
  options: string[];
  correctIndex: number;
  correctAnswer: string;
}

function shuffle<T>(items: readonly T[], rng: () => number): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

function norm(s: string): string {
  return s.trim().toLowerCase().replace(/\s+/g, ' ');
}

function getEligibleKinds(entry: VocabEntry, mode: QuizMode): ResolvedQuestionKind[] {
  if (mode === 'meaning') {
    return entry.meaning_en.trim() ? ['meaning'] : [];
  }
  if (mode === 'synonym') {
    return entry.synonyms.length > 0 ? ['synonym'] : [];
  }
  if (mode === 'antonym') {
    return entry.antonyms.length > 0 ? ['antonym'] : [];
  }
  // mixed
  const kinds: ResolvedQuestionKind[] = [];
  if (entry.meaning_en.trim()) kinds.push('meaning');
  if (entry.synonyms.length > 0) kinds.push('synonym');
  if (entry.antonyms.length > 0) kinds.push('antonym');
  return kinds;
}

export function countEligibleQuizWords(pool: readonly VocabEntry[], mode: QuizMode): number {
  let count = 0;
  for (const entry of pool) {
    if (getEligibleKinds(entry, mode).length > 0) count += 1;
  }
  return count;
}

function buildExcludedSet(target: VocabEntry, correctAnswer: string): Set<string> {
  const excluded = new Set<string>();
  excluded.add(norm(target.word));
  excluded.add(norm(correctAnswer));
  if (target.meaning_en.trim()) excluded.add(norm(target.meaning_en));
  for (const s of target.synonyms) excluded.add(norm(s));
  for (const a of target.antonyms) excluded.add(norm(a));
  return excluded;
}

function pickDistractors(
  target: VocabEntry,
  kind: ResolvedQuestionKind,
  correctAnswer: string,
  distractorPool: readonly VocabEntry[],
  rng: () => number,
): string[] | null {
  const excluded = buildExcludedSet(target, correctAnswer);
  const candidates: string[] = [];
  const seen = new Set<string>();

  const shuffledPool = shuffle(distractorPool, rng);

  for (const item of shuffledPool) {
    if (item.id === target.id) continue;

    const rawValues: string[] =
      kind === 'meaning'
        ? [item.meaning_en]
        : [item.word, ...item.synonyms, ...item.antonyms];

    for (const raw of rawValues) {
      const trimmed = raw.trim();
      if (!trimmed) continue;
      const key = norm(trimmed);
      if (excluded.has(key) || seen.has(key)) continue;
      seen.add(key);
      candidates.push(trimmed);
      if (candidates.length === 3) {
        return candidates;
      }
      // For synonym/antonym, take at most one candidate per distractor entry to keep variety high
      if (kind !== 'meaning') break;
    }
  }

  return candidates.length === 3 ? candidates : null;
}

export function generateQuizSession(
  targetPool: readonly VocabEntry[],
  distractorPool: readonly VocabEntry[],
  mode: QuizMode,
  batchSize: number,
  rng: () => number = Math.random,
): QuizQuestion[] {
  if (distractorPool.length < 4 || batchSize <= 0) {
    return [];
  }

  const shuffledTargets = shuffle(targetPool, rng);
  const questions: QuizQuestion[] = [];

  for (const target of shuffledTargets) {
    if (questions.length >= batchSize) break;

    const eligibleKinds = getEligibleKinds(target, mode);
    if (eligibleKinds.length === 0) continue;

    const kind = eligibleKinds[Math.floor(rng() * eligibleKinds.length)];

    let correctAnswer: string;
    let prompt: string;

    if (kind === 'meaning') {
      correctAnswer = target.meaning_en.trim();
      prompt = `Select the closest meaning for "${target.word}"`;
    } else if (kind === 'synonym') {
      correctAnswer = target.synonyms[Math.floor(rng() * target.synonyms.length)];
      prompt = `Select a synonym for "${target.word}"`;
    } else {
      correctAnswer = target.antonyms[Math.floor(rng() * target.antonyms.length)];
      prompt = `Select an antonym for "${target.word}"`;
    }

    const distractors = pickDistractors(target, kind, correctAnswer, distractorPool, rng);
    if (!distractors) continue;

    const options = shuffle([correctAnswer, ...distractors], rng);
    const correctIndex = options.indexOf(correctAnswer);

    questions.push({
      vocabId: target.id,
      word: target.word,
      meaning_en: target.meaning_en,
      meaning_bn: target.meaning_bn,
      kind,
      prompt,
      options,
      correctIndex,
      correctAnswer,
    });
  }

  return questions;
}
