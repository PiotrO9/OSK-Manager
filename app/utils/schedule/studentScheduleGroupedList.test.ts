import { describe, expect, it } from 'vitest';
import type { ScheduleLessonItem } from '~/types/schedule/schedule';
import {
    buildStudentScheduleDayGroups,
    displayStudentScheduleTimeRange,
    getStudentScheduleDateKeyFromIso,
    getStudentScheduleItemDescription,
    getStudentScheduleItemTitle,
    getStudentScheduleStatusLabel,
    getStudentScheduleStatusTone,
    isStudentScheduleCancellableLesson,
    studentCancellationMessage,
} from './studentScheduleGroupedList';

const item = (
    overrides: Partial<ScheduleLessonItem> = {},
): ScheduleLessonItem => ({
    id: 'lesson-1',
    kind: 'lesson',
    type: 'PRACTICE',
    status: 'SCHEDULED',
    startTime: '2026-09-05T08:00:00.000Z',
    endTime: '2026-09-05T09:00:00.000Z',
    instructor: {
        id: 'instructor-1',
        firstName: 'Adam',
        lastName: 'Nowak',
    },
    student: undefined,
    vehicle: {
        id: 'vehicle-1',
        name: 'Toyota',
        registrationNumber: 'KR12345',
    },
    participantCount: null,
    ...overrides,
});

describe('student schedule grouped list utilities', () => {
    it.each([
        [1, '1 uczestnik'],
        [2, '2 uczestników'],
        [5, '5 uczestników'],
    ] as const)('formats %i theory participants', (participantCount, label) => {
        expect(
            getStudentScheduleItemDescription(
                item({ type: 'THEORY', vehicle: undefined, participantCount }),
            ),
        ).toBe(label);
    });
    it('builds stable date keys and time ranges', () => {
        expect(getStudentScheduleDateKeyFromIso(item().startTime)).toBe(
            '2026-09-05',
        );
        expect(getStudentScheduleDateKeyFromIso('invalid-date')).toBe(
            'invalid-da',
        );
        expect(displayStudentScheduleTimeRange(item())).toMatch(
            /^\d{2}:\d{2} - \d{2}:\d{2}$/,
        );
    });

    it.each([
        [
            '2026-07-14T22:30:00Z',
            '2026-07-14T23:30:00Z',
            '2026-07-15',
            'środa, 15 lipca',
            '00:30 - 01:30',
        ],
        [
            '2026-01-15T15:00:00Z',
            '2026-01-15T16:30:00Z',
            '2026-01-15',
            'czwartek, 15 stycznia',
            '16:00 - 17:30',
        ],
    ])(
        'groups and labels %s using the Polish schedule day',
        (startTime, endTime, date, label, timeRange) => {
            const lesson = item({ startTime, endTime });

            expect(buildStudentScheduleDayGroups([lesson])).toEqual([
                { date, label, items: [lesson] },
            ]);
            expect(displayStudentScheduleTimeRange(lesson)).toBe(timeRange);
        },
    );

    it('groups schedule items by day and sorts days and items', () => {
        const groups = buildStudentScheduleDayGroups([
            item({
                id: 'later',
                startTime: '2026-09-06T10:00:00.000Z',
                endTime: '2026-09-06T11:00:00.000Z',
            }),
            item({
                id: 'second',
                startTime: '2026-09-05T09:00:00.000Z',
                endTime: '2026-09-05T10:00:00.000Z',
            }),
            item({
                id: 'first',
                startTime: '2026-09-05T08:00:00.000Z',
                endTime: '2026-09-05T09:00:00.000Z',
            }),
        ]);

        expect(groups.map((group) => group.date)).toEqual([
            '2026-09-05',
            '2026-09-06',
        ]);
        expect(groups[0]?.items.map((entry) => entry.id)).toEqual([
            'first',
            'second',
        ]);
    });

    it('formats item title, description and status presentation', () => {
        expect(getStudentScheduleItemTitle(item())).toBe(
            'Jazda praktyczna - Adam Nowak',
        );
        expect(getStudentScheduleItemDescription(item())).toBe(
            'Toyota (KR12345)',
        );
        expect(
            getStudentScheduleItemDescription(
                item({
                    type: 'THEORY',
                    vehicle: undefined,
                    participantCount: 12,
                }),
            ),
        ).toBe('12 uczestników');
        expect(getStudentScheduleStatusLabel('DONE')).toBe('Zakończone');
        expect(getStudentScheduleStatusLabel('NO_SHOW')).toBe('Nieobecność');
        expect(getStudentScheduleStatusTone('NO_SHOW')).toBe('warning');
    });

    it('shows Warsaw time and allows the exact positive deadline, including across DST', () => {
        const deadline = '2026-03-28T13:00:00Z';
        const scheduled = item({
            startTime: '2026-03-29T13:00:00Z',
            studentCancellation: { deadline, noticeHours: 24, allowed: true },
        });

        expect(
            studentCancellationMessage(scheduled, new Date(deadline)),
        ).toContain('14:00 włącznie');
        expect(
            studentCancellationMessage(
                scheduled,
                new Date(Date.parse(deadline) + 1),
            ),
        ).toContain('skontaktuj się z biurem');
        expect(
            studentCancellationMessage(
                {
                    ...scheduled,
                    studentCancellation: {
                        deadline,
                        noticeHours: 24,
                        allowed: false,
                    },
                },
                new Date('2026-03-28T12:00:00Z'),
            ),
        ).toContain('skontaktuj się z biurem');
    });
    it('allows cancellation only for future scheduled practice lessons when enabled', () => {
        expect(
            isStudentScheduleCancellableLesson({
                item: item(),
                studentLessonCancelEnabled: true,
                now: new Date('2026-09-01T00:00:00.000Z'),
            }),
        ).toBe(true);
        expect(
            isStudentScheduleCancellableLesson({
                item: item({ type: 'THEORY' }),
                studentLessonCancelEnabled: true,
                now: new Date('2026-09-01T00:00:00.000Z'),
            }),
        ).toBe(false);
        expect(
            isStudentScheduleCancellableLesson({
                item: item(),
                studentLessonCancelEnabled: false,
                now: new Date('2026-09-01T00:00:00.000Z'),
            }),
        ).toBe(false);
        expect(
            isStudentScheduleCancellableLesson({
                item: item(),
                studentLessonCancelEnabled: true,
                now: new Date('2026-09-05T08:00:00.000Z'),
            }),
        ).toBe(false);
    });
});
