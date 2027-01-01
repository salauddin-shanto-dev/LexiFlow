import type { Sm2Rating, VocabStatus } from '../types/vocab';

const MIN_EASE_FACTOR = 1.3;
const LEECH_LAPSE_THRESHOLD = 5;
const MASTERED_INTERVAL_DAYS = 21;
const TEN_MINUTES_MS = 10 * 60 * 1000;
const ONE_DAY_MS = 24 * 60 * 60 * 1000;

export interface Sm2State {
  status: VocabStatus;
  ease_factor: number;
  interval_days: number;
  repetitions: number;
  lapses: number;
  is_leech: boolean;
}

export interface Sm2UpdateResult extends Sm2State {
  due_at: string;
  last_reviewed_at: string;
}

function roundEase(ef: number): number {
  return Math.round(Math.max(MIN_EASE_FACTOR, ef) * 1000) / 1000;
}

export function calculateSm2Update(
  current: Sm2State,
  rating: Sm2Rating,
  now: Date = new Date(),
): Sm2UpdateResult {
  const nowIso = now.toISOString();
  const ef = current.ease_factor || 2.5;
  const prevInterval = current.interval_days || 0;
  const prevReps = current.repetitions || 0;
  const prevLapses = current.lapses || 0;
  const prevLeech = Boolean(current.is_leech);

  if (rating === 'again') {
    const lapses = prevLapses + 1;
    return {
      status: 'learning',
      ease_factor: roundEase(ef - 0.2),
      interval_days: 0,
      repetitions: 0,
      lapses,
      is_leech: prevLeech || lapses >= LEECH_LAPSE_THRESHOLD,
      due_at: new Date(now.getTime() + TEN_MINUTES_MS).toISOString(),
      last_reviewed_at: nowIso,
    };
  }

  if (rating === 'hard') {
    const interval_days =
      prevReps === 0 ? 1 : Math.max(1, Math.round(prevInterval * 1.2));
    return {
      status: 'learning',
      ease_factor: roundEase(ef - 0.15),
      interval_days,
      repetitions: prevReps,
      lapses: prevLapses,
      is_leech: prevLeech,
      due_at: new Date(now.getTime() + interval_days * ONE_DAY_MS).toISOString(),
      last_reviewed_at: nowIso,
    };
  }

  if (rating === 'good') {
    const repetitions = prevReps + 1;
    let interval_days: number;
    if (repetitions === 1) {
      interval_days = 1;
    } else if (repetitions === 2) {
      interval_days = 6;
    } else {
      interval_days = Math.max(1, Math.round(prevInterval * ef));
    }
    const status: VocabStatus =
      interval_days >= MASTERED_INTERVAL_DAYS ? 'mastered' : 'learning';
    return {
      status,
      ease_factor: roundEase(ef),
      interval_days,
      repetitions,
      lapses: prevLapses,
      is_leech: prevLeech,
      due_at: new Date(now.getTime() + interval_days * ONE_DAY_MS).toISOString(),
      last_reviewed_at: nowIso,
    };
  }

  // rating === 'easy'
  const repetitions = prevReps + 1;
  const interval_days =
    repetitions === 1
      ? 4
      : Math.max(1, Math.round(Math.max(1, prevInterval) * ef * 1.3));
  const status: VocabStatus =
    interval_days >= MASTERED_INTERVAL_DAYS ? 'mastered' : 'learning';
  return {
    status,
    ease_factor: roundEase(ef + 0.15),
    interval_days,
    repetitions,
    lapses: prevLapses,
    is_leech: prevLeech,
    due_at: new Date(now.getTime() + interval_days * ONE_DAY_MS).toISOString(),
    last_reviewed_at: nowIso,
  };
}

export function formatIntervalPreview(current: Sm2State, rating: Sm2Rating): string {
  if (rating === 'again') return '10m';
  const next = calculateSm2Update(current, rating, new Date(0));
  if (next.interval_days < 30) {
    return `${next.interval_days}d`;
  }
  const months = Math.round((next.interval_days / 30) * 10) / 10;
  return `${months}mo`;
}
