import { describe, expect, it } from 'vitest';
import {
    exactRescheduleTimes,
    suggestRescheduleTimes,
} from './lessonRescheduleTimes';

const day = '2026-12-09';
const original = '2026-12-07T09:00:00Z';
const originalEnd = '2026-12-07T10:30:00Z';
const hours = [8, 9, 10, 11, 12, 13, 14, 15];
const hm = (h: number, m = 0) =>
    `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
const options = hours.map((h) => ({
    startTime: hm(h),
    endTimes: [hm(h + 1), hm(h + 1, 30)],
}));

describe('lesson reschedule times', () => {
    it.each([0, 1, 3, 4, 8])(
        'offers up to three distinct starts for %i options',
        (n) => {
            const all = exactRescheduleTimes(
                day,
                options.slice(0, n),
                original,
                originalEnd,
            );
            const suggestions = suggestRescheduleTimes(all, '10:00').map(
                (t) => t.start,
            );

            expect(all).toHaveLength(n);
            expect(suggestions).toHaveLength(Math.min(3, n));
            expect(suggestions).toEqual([...new Set(suggestions)].sort());

            if (n >= 3) expect(suggestions).toContain('10:00');
        },
    );
    it('breaks ties by earlier start and offers a spread across the day', () => {
        const all = exactRescheduleTimes(day, options, original, originalEnd);

        expect(
            suggestRescheduleTimes(all, '10:30').map((t) => t.start),
        ).toEqual(['08:00', '10:00', '15:00']);
    });
    it('excludes original, shorter windows and duplicates, and permits partial overlap', () => {
        const slots = [
            { startTime: '10:00', endTimes: ['11:30'] },
            { startTime: '10:30', endTimes: ['12:00'] },
            { startTime: '12:00', endTimes: ['13:00'] },
        ];
        const result = exactRescheduleTimes(
            '2026-12-07',
            [...slots, ...slots],
            original,
            originalEnd,
        );

        expect(result.map((t) => [t.start, t.end])).toEqual([
            ['10:30', '12:00'],
        ]);
    });
    it('preserves 70 minutes when the school offers the precise end', () => {
        const result = exactRescheduleTimes(
            day,
            [{ startTime: '14:00', endTimes: ['15:10'] }],
            original,
            '2026-12-07T10:10:00Z',
        );

        expect(result[0]).toMatchObject({
            start: '14:00',
            end: '15:10',
            endTime: '2026-12-09T14:10:00.000Z',
        });
    });
    it('returns no alternatives when only the current draft period is available', () => {
        const result = exactRescheduleTimes(
            '2026-12-07',
            [{ startTime: '10:00', endTimes: ['11:30'] }],
            original,
            originalEnd,
        );

        expect(result).toEqual([]);
    });
    it('rejects an ambiguous Warsaw start', () => {
        expect(
            exactRescheduleTimes(
                '2026-10-25',
                [{ startTime: '02:15', endTimes: ['03:45'] }],
                original,
                originalEnd,
            ),
        ).toEqual([]);
    });
});
