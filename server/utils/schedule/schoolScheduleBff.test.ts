import type { H3Event } from 'h3';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { bffUpstreamInstructorsList } from '../instructors/instructorsBff';
import { upstreamRequest } from '~~/server/utils/upstream/upstreamRequest';
import { bffScheduleManagerGet } from './scheduleBff';
import { bffAggregateSchoolSchedule } from './schoolScheduleBff';

vi.mock('../instructors/instructorsBff');
vi.mock('~~/server/utils/upstream/upstreamRequest');
vi.mock('./scheduleBff');

describe('school schedule aggregation', () => {
    const event = {} as H3Event;
    const base = 'https://api.example.test';
    const school = 'school-1';
    const day = '2026-07-13';
    const read = () =>
        bffAggregateSchoolSchedule(event, base, school, day, day);

    beforeEach(() => {
        vi.resetAllMocks();
    });

    it('retains a complete roster and scoped instructor identity even on partial failure', async () => {
        const instructors = ['busy', 'empty', 'second-busy', 'unavailable'].map(
            (id) => ({
                id,
                firstName: 'Jan',
                lastName: 'Kowalski',
            }),
        );

        vi.mocked(bffUpstreamInstructorsList).mockResolvedValue({
            success: true,
            data: {
                instructors: instructors.map((row) => ({
                    ...row,
                    email: 'private@example.test',
                })),
            },
        });
        vi.mocked(bffScheduleManagerGet).mockImplementation(
            async (_event, _base, query) => {
                const params = new URLSearchParams(query);
                const instructorId = params.get('instructorId')!;

                expect(Object.fromEntries(params)).toEqual({
                    dateFrom: day,
                    dateTo: day,
                    schoolId: school,
                    instructorId,
                });

                if (instructorId === 'unavailable')
                    throw new Error('Temporarily unavailable');

                const items =
                    instructorId === 'empty'
                        ? []
                        : [
                              {
                                  kind:
                                      instructorId === 'busy'
                                          ? 'lesson'
                                          : 'instructor_event',
                                  id: `${instructorId}-item`,
                                  type: 'PRACTICE',
                                  status: 'SCHEDULED',
                                  startTime: '2026-07-13T13:00:00Z',
                                  endTime: '2026-07-13T14:00:00Z',
                              },
                          ];

                return { success: true, data: { items } };
            },
        );
        vi.mocked(upstreamRequest).mockImplementation(
            async (_event, _base, options) => {
                if (
                    !options.path.includes('/empty/') &&
                    !options.path.includes('/busy/')
                )
                    throw new Error('Availability unavailable');

                const data = {
                    available: false,
                    reason: options.path.includes('/empty/')
                        ? 'day_off'
                        : 'leave',
                };

                return {
                    data,
                    response: new Response(),
                    envelope: { success: true, data },
                };
            },
        );
        const { data } = await read();

        expect(data.instructors.map((row) => row.id)).toEqual(
            instructors.map((row) => row.id),
        );
        expect(data.instructors.map((row) => row.absence)).toEqual([
            'leave',
            'day_off',
            undefined,
            undefined,
        ]);
        expect(data.failedInstructorIds).toEqual(['unavailable']);
        expect(data.items.map((item) => item.instructor?.id)).toEqual([
            'busy',
            'second-busy',
        ]);
        expect(bffScheduleManagerGet).toHaveBeenCalledTimes(4);
    });

    it('distinguishes an empty school from an invalid upstream roster', async () => {
        const list = vi.mocked(bffUpstreamInstructorsList);

        list.mockResolvedValueOnce({
            success: true,
            data: { instructors: [] },
        });
        await expect(read()).resolves.toEqual({
            success: true,
            data: { instructors: [], items: [], failedInstructorIds: [] },
        });
        list.mockResolvedValueOnce({ success: true, data: null });
        await expect(read()).rejects.toMatchObject({ statusCode: 502 });
        expect(bffScheduleManagerGet).not.toHaveBeenCalled();
    });
});
