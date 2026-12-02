import type { H3Event } from 'h3';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { upstreamRequest } from '~~/server/utils/upstream/upstreamRequest';
import { bffAggregateSchoolSchedule } from './schoolScheduleBff';

vi.mock('~~/server/utils/upstream/upstreamRequest');

describe('school schedule', () => {
    beforeEach(() => vi.resetAllMocks());
    it.each([
        [3, '2026-07-13'],
        [10, '2026-07-13'],
        [3, '2026-07-19'],
        [10, '2026-07-19'],
    ] as const)(
        'makes one scoped request for %i instructors through %s',
        async (count, dateTo) => {
            const instructors = Array.from({ length: count }, (_, i) => ({
                id: String(i),
                firstName: 'Jan',
                lastName: 'Kowalski',
            }));
            const data = { instructors, items: [], failedInstructorIds: ['2'] };

            vi.mocked(upstreamRequest).mockResolvedValue({
                data,
                envelope: { success: true, data },
                response: new Response(),
            });
            const event = {} as H3Event;

            expect(
                await bffAggregateSchoolSchedule(
                    event,
                    'base',
                    'school',
                    '2026-07-13',
                    dateTo,
                ),
            ).toEqual({ success: true, data });
            expect(upstreamRequest).toHaveBeenCalledExactlyOnceWith(
                event,
                'base',
                expect.objectContaining({
                    path: '/schedule/school',
                    query: {
                        schoolId: 'school',
                        dateFrom: '2026-07-13',
                        dateTo,
                    },
                }),
            );
        },
    );
    it('rejects a missing roster instead of displaying an empty school', async () => {
        vi.mocked(upstreamRequest).mockResolvedValue({
            data: { items: [] },
            envelope: { success: true },
            response: new Response(),
        });
        await expect(
            bffAggregateSchoolSchedule(
                {} as H3Event,
                'base',
                'school',
                '2026-07-13',
                '2026-07-13',
            ),
        ).rejects.toThrow('Invalid school schedule');
    });
});
