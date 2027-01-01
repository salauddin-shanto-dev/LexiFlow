import { calculateSm2Update, formatIntervalPreview, type Sm2State } from '../src/domain/sm2';

const baseNew: Sm2State = {
  status: 'new',
  ease_factor: 2.5,
  interval_days: 0,
  repetitions: 0,
  lapses: 0,
  is_leech: false,
};

const fixedNow = new Date('2027-01-01T12:00:00.000Z');

describe('SM-2 spaced repetition engine', () => {
  test('Again resets repetitions/interval, sets due_at +10m, lowers EF, increments lapses', () => {
    const res = calculateSm2Update(
      { ...baseNew, status: 'learning', repetitions: 3, interval_days: 15, ease_factor: 2.5, lapses: 1 },
      'again',
      fixedNow,
    );
    expect(res.repetitions).toBe(0);
    expect(res.interval_days).toBe(0);
    expect(res.ease_factor).toBe(2.3);
    expect(res.lapses).toBe(2);
    expect(res.is_leech).toBe(false);
    expect(res.status).toBe('learning');
    expect(res.due_at).toBe('2027-01-01T12:10:00.000Z');
  });

  test('Leech triggers at 5th lapse and remains sticky', () => {
    const atFifth = calculateSm2Update({ ...baseNew, lapses: 4 }, 'again', fixedNow);
    expect(atFifth.lapses).toBe(5);
    expect(atFifth.is_leech).toBe(true);

    const afterGood = calculateSm2Update(atFifth, 'good', fixedNow);
    expect(afterGood.is_leech).toBe(true);
  });

  test('Ease factor never drops below 1.3 floor', () => {
    const afterAgain = calculateSm2Update({ ...baseNew, ease_factor: 1.35 }, 'again', fixedNow);
    expect(afterAgain.ease_factor).toBe(1.3);

    const afterHard = calculateSm2Update({ ...baseNew, ease_factor: 1.35 }, 'hard', fixedNow);
    expect(afterHard.ease_factor).toBe(1.3);
  });

  test('Hard schedules 1 day for rep 0 and 1.2x interval for rep > 0', () => {
    const firstHard = calculateSm2Update(baseNew, 'hard', fixedNow);
    expect(firstHard.interval_days).toBe(1);
    expect(firstHard.ease_factor).toBe(2.35);
    expect(firstHard.status).toBe('learning');
    expect(firstHard.due_at).toBe('2027-01-02T12:00:00.000Z');

    const laterHard = calculateSm2Update(
      { ...baseNew, status: 'learning', repetitions: 2, interval_days: 10, ease_factor: 2.5 },
      'hard',
      fixedNow,
    );
    expect(laterHard.interval_days).toBe(12);
    expect(laterHard.ease_factor).toBe(2.35);
    expect(laterHard.status).toBe('learning');
  });

  test('Good follows 1d -> 6d -> round(interval * ef) and transitions to mastered at >= 21d', () => {
    const r1 = calculateSm2Update(baseNew, 'good', fixedNow);
    expect(r1.repetitions).toBe(1);
    expect(r1.interval_days).toBe(1);
    expect(r1.status).toBe('learning');

    const r2 = calculateSm2Update(r1, 'good', fixedNow);
    expect(r2.repetitions).toBe(2);
    expect(r2.interval_days).toBe(6);
    expect(r2.status).toBe('learning');

    const r3 = calculateSm2Update(r2, 'good', fixedNow);
    expect(r3.repetitions).toBe(3);
    expect(r3.interval_days).toBe(15);
    expect(r3.status).toBe('learning');

    const r4 = calculateSm2Update(r3, 'good', fixedNow);
    expect(r4.repetitions).toBe(4);
    expect(r4.interval_days).toBe(38);
    expect(r4.status).toBe('mastered');
  });

  test('Easy schedules 4d on rep 1, increases EF by +0.15, and multiplies by 1.3x thereafter', () => {
    const r1 = calculateSm2Update(baseNew, 'easy', fixedNow);
    expect(r1.repetitions).toBe(1);
    expect(r1.interval_days).toBe(4);
    expect(r1.ease_factor).toBe(2.65);
    expect(r1.status).toBe('learning');

    const r2 = calculateSm2Update(r1, 'easy', fixedNow);
    expect(r2.repetitions).toBe(2);
    expect(r2.interval_days).toBe(Math.round(4 * 2.65 * 1.3)); // 14
    expect(r2.ease_factor).toBe(2.8);
    expect(r2.status).toBe('learning');

    const r3 = calculateSm2Update(r2, 'easy', fixedNow);
    expect(r3.interval_days).toBe(Math.round(14 * 2.8 * 1.3)); // 51
    expect(r3.status).toBe('mastered');
  });

  test('formatIntervalPreview formats concise hints', () => {
    expect(formatIntervalPreview(baseNew, 'again')).toBe('10m');
    expect(formatIntervalPreview(baseNew, 'hard')).toBe('1d');
    expect(formatIntervalPreview(baseNew, 'good')).toBe('1d');
    expect(formatIntervalPreview(baseNew, 'easy')).toBe('4d');
  });
});
