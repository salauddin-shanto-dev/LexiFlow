import type {
  ImportDryRunResult,
  ImportInvalidRow,
  ImportMergePatch,
  ImportPreparedNewRow,
  VocabRow,
} from '../types/vocab';
import {
  canonicalizeTokens,
  extractLetter,
  formatSerial,
  normalizeWord,
  parseJsonStringArray,
  parseSerialNum,
  unionStringArray,
  unionTokens,
} from './normalize';

function asStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return unionStringArray(
    value.filter((v): v is string => typeof v === 'string'),
    [],
  );
}

function asOptionalString(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function arraysEqual(a: readonly string[], b: readonly string[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

export function parseImportJsonText(jsonText: string): unknown[] {
  const parsed: unknown = JSON.parse(jsonText);
  if (!Array.isArray(parsed)) {
    throw new Error('Import file must contain a JSON array of vocabulary objects.');
  }
  return parsed;
}

export function analyzeImportBatch(
  rawItems: readonly unknown[],
  existingRows: readonly VocabRow[],
): ImportDryRunResult {
  const invalidRows: ImportInvalidRow[] = [];
  const batchByNormalized = new Map<string, ImportPreparedNewRow>();

  // Step 1: Validate & deduplicate within the incoming batch first
  for (let i = 0; i < rawItems.length; i++) {
    const raw = rawItems[i];
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      invalidRows.push({ index: i, reason: 'Entry is not a JSON object' });
      continue;
    }

    const obj = raw as Record<string, unknown>;
    const rawWord = typeof obj.word === 'string' ? obj.word.trim() : '';
    const wordNormalized = normalizeWord(rawWord);
    if (!wordNormalized) {
      invalidRows.push({ index: i, reason: 'Missing or empty word field' });
      continue;
    }

    const serialNum = parseSerialNum(
      typeof obj.serial === 'string' || typeof obj.serial === 'number' ? obj.serial : null,
    );
    const serial = serialNum !== null ? formatSerial(serialNum) : null;
    const rawLetter = asOptionalString(obj.letter);
    const letter = rawLetter ? extractLetter(rawLetter) : extractLetter(rawWord);
    const meaningEn = typeof obj.meaning_en === 'string' ? obj.meaning_en.trim() : '';
    const meaningBn = typeof obj.meaning_bn === 'string' ? obj.meaning_bn.trim() : '';
    const synonyms = asStringArray(obj.synonyms);
    const antonyms = asStringArray(obj.antonyms);
    const examples = asStringArray(obj.examples);
    const category = asOptionalString(obj.category) ?? 'Editorial';
    const source = canonicalizeTokens(asOptionalString(obj.source));
    const year = canonicalizeTokens(asOptionalString(obj.year));

    const prev = batchByNormalized.get(wordNormalized);
    if (!prev) {
      batchByNormalized.set(wordNormalized, {
        serial,
        serial_num: serialNum,
        letter,
        word: rawWord,
        word_normalized: wordNormalized,
        meaning_en: meaningEn,
        meaning_bn: meaningBn,
        synonyms,
        antonyms,
        examples,
        category,
        source,
        year,
      });
    } else {
      // Merge duplicate inside incoming batch non-destructively
      prev.meaning_en = prev.meaning_en || meaningEn;
      prev.meaning_bn = prev.meaning_bn || meaningBn;
      prev.synonyms = unionStringArray(prev.synonyms, synonyms);
      prev.antonyms = unionStringArray(prev.antonyms, antonyms);
      prev.examples = unionStringArray(prev.examples, examples);
      prev.source = unionTokens(prev.source, source);
      prev.year = unionTokens(prev.year, year);
    }
  }

  // Step 2: Compare deduplicated incoming entries against existing DB rows
  const existingByNorm = new Map<string, VocabRow>();
  for (const row of existingRows) {
    existingByNorm.set(row.word_normalized, row);
  }

  const newRows: ImportPreparedNewRow[] = [];
  const mergePatches: ImportMergePatch[] = [];
  let skippedCount = 0;

  for (const incoming of batchByNormalized.values()) {
    const existing = existingByNorm.get(incoming.word_normalized);
    if (!existing) {
      newRows.push(incoming);
      continue;
    }

    const existingSynonyms = parseJsonStringArray(existing.synonyms_json);
    const existingAntonyms = parseJsonStringArray(existing.antonyms_json);
    const existingExamples = parseJsonStringArray(existing.examples_json);
    const existingSource = canonicalizeTokens(existing.source);
    const existingYear = canonicalizeTokens(existing.year);

    const nextMeaningEn = existing.meaning_en.trim() || incoming.meaning_en;
    const nextMeaningBn = existing.meaning_bn.trim() || incoming.meaning_bn;
    const nextSynonyms = unionStringArray(existingSynonyms, incoming.synonyms);
    const nextAntonyms = unionStringArray(existingAntonyms, incoming.antonyms);
    const nextExamples = unionStringArray(existingExamples, incoming.examples);
    const nextSource = unionTokens(existingSource, incoming.source);
    const nextYear = unionTokens(existingYear, incoming.year);

    const changed =
      nextMeaningEn !== existing.meaning_en ||
      nextMeaningBn !== existing.meaning_bn ||
      !arraysEqual(nextSynonyms, existingSynonyms) ||
      !arraysEqual(nextAntonyms, existingAntonyms) ||
      !arraysEqual(nextExamples, existingExamples) ||
      nextSource !== existingSource ||
      nextYear !== existingYear;

    if (changed) {
      mergePatches.push({
        existingId: existing.id,
        word: existing.word,
        word_normalized: existing.word_normalized,
        meaning_en: nextMeaningEn,
        meaning_bn: nextMeaningBn,
        synonyms: nextSynonyms,
        antonyms: nextAntonyms,
        examples: nextExamples,
        source: nextSource,
        year: nextYear,
      });
    } else {
      skippedCount += 1;
    }
  }

  return {
    totalInputRows: rawItems.length,
    uniqueValidRows: batchByNormalized.size,
    newCount: newRows.length,
    mergedCount: mergePatches.length,
    skippedCount,
    invalidCount: invalidRows.length,
    newRows,
    mergePatches,
    invalidRows,
  };
}
