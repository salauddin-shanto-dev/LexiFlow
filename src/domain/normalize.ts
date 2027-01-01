export function normalizeWord(word: string): string {
  return word.trim().toLowerCase().replace(/\s+/g, ' ');
}

export function parseSerialNum(serial: string | number | null | undefined): number | null {
  if (typeof serial === 'number') {
    return Number.isInteger(serial) && serial > 0 ? serial : null;
  }
  if (typeof serial !== 'string') return null;
  const trimmed = serial.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const parsed = Number.parseInt(trimmed, 10);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

export function formatSerial(serialNum: number): string {
  const safe = Math.max(1, Math.floor(serialNum));
  return String(safe).padStart(4, '0');
}

export function extractLetter(word: string): string {
  const match = word.trim().match(/[A-Za-z]/);
  return match ? match[0].toUpperCase() : '#';
}

export function parseTokens(raw: string | null | undefined): string[] {
  if (!raw) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of raw.split(',')) {
    const trimmed = part.trim().replace(/\s+/g, ' ');
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(trimmed);
    }
  }
  return out;
}

export function canonicalizeTokens(raw: string | null | undefined): string | null {
  const tokens = parseTokens(raw);
  return tokens.length > 0 ? tokens.join(', ') : null;
}

export function unionTokens(
  existing: string | null | undefined,
  incoming: string | null | undefined,
): string | null {
  const merged = unionStringArray(parseTokens(existing), parseTokens(incoming));
  return merged.length > 0 ? merged.join(', ') : null;
}

export function unionStringArray(
  existing: readonly string[],
  incoming: readonly string[],
): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  const pushAll = (items: readonly string[]) => {
    for (const item of items) {
      if (typeof item !== 'string') continue;
      const trimmed = item.trim().replace(/\s+/g, ' ');
      if (!trimmed) continue;
      const key = trimmed.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        out.push(trimmed);
      }
    }
  };
  pushAll(existing);
  pushAll(incoming);
  return out;
}

export function parseJsonStringArray(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return unionStringArray(
      parsed.filter((item): item is string => typeof item === 'string'),
      [],
    );
  } catch {
    return [];
  }
}

export function buildTokenMatchSql(column: 'source' | 'year'): string {
  return `instr(',' || replace(lower(coalesce(${column}, '')), ', ', ',') || ',', ',' || lower(trim(?)) || ',') > 0`;
}
