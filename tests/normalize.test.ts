import {
  buildTokenMatchSql,
  canonicalizeTokens,
  extractLetter,
  formatSerial,
  normalizeWord,
  parseSerialNum,
  parseTokens,
  unionStringArray,
  unionTokens,
} from '../src/domain/normalize';
import { createTestDb } from './helpers/sqliteTestAdapter';

describe('normalize utilities', () => {
  test('normalizes multi-word and hyphenated words consistently', () => {
    expect(normalizeWord('  Maiden   speech  ')).toBe('maiden speech');
    expect(normalizeWord('Cul-de-sac')).toBe('cul-de-sac');
    expect(normalizeWord('Dilly-dally')).toBe('dilly-dally');
  });

  test('extracts uppercase first alphabetic letter', () => {
    expect(extractLetter('Capricious')).toBe('C');
    expect(extractLetter('  abattoir')).toBe('A');
    expect(extractLetter('"Nota bene"')).toBe('N');
    expect(extractLetter('123')).toBe('#');
  });

  test('parses and formats serial_num safely past 9999', () => {
    expect(parseSerialNum('0025')).toBe(25);
    expect(parseSerialNum('10000')).toBe(10000);
    expect(parseSerialNum('abc')).toBeNull();
    expect(parseSerialNum('0')).toBeNull();

    expect(formatSerial(1)).toBe('0001');
    expect(formatSerial(25)).toBe('0025');
    expect(formatSerial(9999)).toBe('9999');
    expect(formatSerial(10000)).toBe('10000');

    const sorted = ['10000', '0002', '9999', '0001']
      .map((s) => ({ s, n: parseSerialNum(s)! }))
      .sort((a, b) => a.n - b.n)
      .map((x) => x.s);
    expect(sorted).toEqual(['0001', '0002', '9999', '10000']);
  });

  test('canonicalizes and unions comma-separated tokens and string arrays', () => {
    expect(parseTokens(' A,  b , a ,  ')).toEqual(['A', 'b']);
    expect(canonicalizeTokens('PYQ,Barrons 333, pyq ')).toBe('PYQ, Barrons 333');
    expect(canonicalizeTokens('   ')).toBeNull();
    expect(canonicalizeTokens(null)).toBeNull();

    expect(unionTokens('PYQ, 40th', 'pyq, 44th')).toBe('PYQ, 40th, 44th');
    expect(unionStringArray(['Fickle', 'whimsical'], ['fickle', 'erratic'])).toEqual([
      'Fickle',
      'whimsical',
      'erratic',
    ]);
  });

  test('SQLite instr() token matching prevents 4th/44th collisions and wildcard bugs', async () => {
    const { db, close } = createTestDb();
    try {
      const now = '2027-01-01T00:00:00.000Z';
      const insert = async (word: string, serialNum: number, source: string | null, year: string | null) => {
        await db.runAsync(
          `INSERT INTO vocab (
            serial, serial_num, letter, word, word_normalized,
            meaning_en, meaning_bn, synonyms_json, antonyms_json, examples_json,
            category, source, year, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, '', '', '[]', '[]', '[]', 'Synonym/Antonym', ?, ?, ?, ?)`,
          [
            formatSerial(serialNum),
            serialNum,
            extractLetter(word),
            word,
            normalizeWord(word),
            canonicalizeTokens(source),
            canonicalizeTokens(year),
            now,
            now,
          ],
        );
      };

      await insert('Alpha', 1, 'PYQ, Uttoron (Syn/Ant)', '44th, 40th BCS');
      await insert('Beta', 2, 'Uttoron (One-Word), 100%_Match', '4th');
      await insert('Gamma', 3, 'Source_B', null);

      const yearRows4th = await db.getAllAsync<{ word: string }>(
        `SELECT word FROM vocab WHERE ${buildTokenMatchSql('year')}`,
        ['4th'],
      );
      expect(yearRows4th.map((r) => r.word)).toEqual(['Beta']);

      const yearRows44th = await db.getAllAsync<{ word: string }>(
        `SELECT word FROM vocab WHERE ${buildTokenMatchSql('year')}`,
        ['44th'],
      );
      expect(yearRows44th.map((r) => r.word)).toEqual(['Alpha']);

      const yearRows40th = await db.getAllAsync<{ word: string }>(
        `SELECT word FROM vocab WHERE ${buildTokenMatchSql('year')}`,
        ['40th bcs'],
      );
      expect(yearRows40th.map((r) => r.word)).toEqual(['Alpha']);

      const srcParen = await db.getAllAsync<{ word: string }>(
        `SELECT word FROM vocab WHERE ${buildTokenMatchSql('source')}`,
        ['Uttoron (Syn/Ant)'],
      );
      expect(srcParen.map((r) => r.word)).toEqual(['Alpha']);

      // Wildcard characters % and _ must match literally, not as LIKE wildcards
      const srcPercent = await db.getAllAsync<{ word: string }>(
        `SELECT word FROM vocab WHERE ${buildTokenMatchSql('source')}`,
        ['100%_Match'],
      );
      expect(srcPercent.map((r) => r.word)).toEqual(['Beta']);

      const srcWildcardMiss = await db.getAllAsync<{ word: string }>(
        `SELECT word FROM vocab WHERE ${buildTokenMatchSql('source')}`,
        ['%'],
      );
      expect(srcWildcardMiss).toEqual([]);
    } finally {
      close();
    }
  });
});
