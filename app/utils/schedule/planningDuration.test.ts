import { describe, expect, it } from 'vitest';
import { getPlanningDurationOptions } from './planningDuration';

describe('practice planning durations', () => {
    const policy = { defaultMinutes: 90, minMinutes: 60, maxMinutes: 120 };

    it('respects school bounds and includes the exact remaining bookable duration', () => {
        expect(getPlanningDurationOptions(policy, 83)).toEqual([60, 75, 83]);
        expect(getPlanningDurationOptions(policy, 300)).toEqual([
            60, 75, 90, 105, 120,
        ]);
    });

    it('keeps a custom school default and hides ineligible package remainders', () => {
        expect(
            getPlanningDurationOptions({ ...policy, defaultMinutes: 80 }, 120),
        ).toContain(80);
        expect(getPlanningDurationOptions(policy, 45)).toEqual([]);
        expect(getPlanningDurationOptions(null, 120)).toEqual([]);
    });
});
