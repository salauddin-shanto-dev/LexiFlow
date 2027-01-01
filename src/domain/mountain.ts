export function computeNextMountainGroup(
  latestGroup: number | null,
  latestGroupCount: number,
  groupSize: number,
): number {
  const safeSize = Math.max(1, Math.floor(groupSize));
  if (latestGroup === null || latestGroup < 1) {
    return 1;
  }
  if (latestGroupCount < safeSize) {
    return latestGroup;
  }
  return latestGroup + 1;
}

export function getLocalDateString(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getLocalDayBoundsIso(date: Date = new Date()): {
  startIso: string;
  endIso: string;
} {
  const start = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 0, 0, 0, 0);
  const end = new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1, 0, 0, 0, 0);
  return {
    startIso: start.toISOString(),
    endIso: end.toISOString(),
  };
}

function parseLocalDayIndex(localDateStr: string): number {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(localDateStr.trim());
  if (!match) return 0;
  const year = Number.parseInt(match[1], 10);
  const month = Number.parseInt(match[2], 10);
  const day = Number.parseInt(match[3], 10);
  const utcMs = Date.UTC(year, month - 1, day);
  return Math.floor(utcMs / 86_400_000);
}

export function selectSmartRotationGroups(
  allGroupNumbers: readonly number[],
  localDateStr: string,
): number[] {
  const uniqueDesc = Array.from(
    new Set(allGroupNumbers.filter((g) => Number.isInteger(g) && g >= 1)),
  ).sort((a, b) => b - a);

  if (uniqueDesc.length <= 9) {
    return uniqueDesc;
  }

  const recentFour = uniqueDesc.slice(0, 4);
  const olderAsc = uniqueDesc.slice(4).sort((a, b) => a - b);

  const dayIndex = parseLocalDayIndex(localDateStr);
  const countToPick = Math.min(5, olderAsc.length);
  const startOffset = ((dayIndex * 5) % olderAsc.length + olderAsc.length) % olderAsc.length;

  const pickedOlder: number[] = [];
  for (let i = 0; i < countToPick; i++) {
    pickedOlder.push(olderAsc[(startOffset + i) % olderAsc.length]);
  }

  return [...recentFour, ...pickedOlder.sort((a, b) => b - a)];
}
