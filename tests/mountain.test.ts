import {
  computeNextMountainGroup,
  getLocalDateString,
  getLocalDayBoundsIso,
  selectSmartRotationGroups,
} from '../src/domain/mountain';

describe('Mountain group rollover and Smart Rotation', () => {
  test('computeNextMountainGroup handles empty DB, filling, rollover, and size clamping', () => {
    expect(computeNextMountainGroup(null, 0, 15)).toBe(1);
    expect(computeNextMountainGroup(1, 0, 15)).toBe(1);
    expect(computeNextMountainGroup(1, 14, 15)).toBe(1);
    expect(computeNextMountainGroup(1, 15, 15)).toBe(2);
    expect(computeNextMountainGroup(3, 20, 15)).toBe(4);
    expect(computeNextMountainGroup(2, 1, 0)).toBe(3); // clamped to 1
  });

  test('getLocalDateString and getLocalDayBoundsIso produce consistent 24h local bounds', () => {
    const sample = new Date(2027, 0, 15, 14, 30, 0);
    expect(getLocalDateString(sample)).toBe('2027-01-15');

    const { startIso, endIso } = getLocalDayBoundsIso(sample);
    expect(new Date(startIso).getTime()).toBeLessThanOrEqual(sample.getTime());
    expect(new Date(endIso).getTime()).toBeGreaterThan(sample.getTime());
  });

  test('selectSmartRotationGroups returns all groups when <= 9', () => {
    expect(selectSmartRotationGroups([1, 2, 3, 4, 5], '2027-01-01')).toEqual([5, 4, 3, 2, 1]);
    expect(selectSmartRotationGroups([1, 2, 3, 4, 5, 6, 7, 8, 9], '2027-01-01')).toEqual([
      9, 8, 7, 6, 5, 4, 3, 2, 1,
    ]);
  });

  test('selectSmartRotationGroups picks 4 most recent + 5 deterministic older groups and rotates across days', () => {
    const groups = Array.from({ length: 16 }, (_, i) => i + 1); // 1..16
    const day1a = selectSmartRotationGroups(groups, '2027-01-01');
    const day1b = selectSmartRotationGroups(groups, '2027-01-01');
    const day2 = selectSmartRotationGroups(groups, '2027-01-02');
    const day3 = selectSmartRotationGroups(groups, '2027-01-03');

    // Stable within same local day
    expect(day1a).toEqual(day1b);
    expect(day1a).toHaveLength(9);
    expect(new Set(day1a).size).toBe(9);

    // Always includes top 4 most recent groups (16, 15, 14, 13)
    expect(day1a.slice(0, 4)).toEqual([16, 15, 14, 13]);
    expect(day2.slice(0, 4)).toEqual([16, 15, 14, 13]);
    expect(day3.slice(0, 4)).toEqual([16, 15, 14, 13]);

    // Older 5 rotate across dates
    expect(day1a.slice(4)).not.toEqual(day2.slice(4));
    expect(day2.slice(4)).not.toEqual(day3.slice(4));
  });

  test('selectSmartRotationGroups handles deletion gaps gracefully', () => {
    // e.g. groups 2 and 7 were deleted
    const groupsWithGaps = [1, 3, 4, 5, 6, 8, 9, 10, 11, 12, 13];
    const selected = selectSmartRotationGroups(groupsWithGaps, '2027-01-05');
    expect(selected).toHaveLength(9);
    expect(selected.slice(0, 4)).toEqual([13, 12, 11, 10]);
    expect(new Set(selected).size).toBe(9);
    for (const g of selected) {
      expect(groupsWithGaps).toContain(g);
    }
  });
});
