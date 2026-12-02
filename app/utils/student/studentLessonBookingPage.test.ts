import { describe, expect, it } from 'vitest';
import type { SchoolAvailabilitySlot } from '~/types/schools/schoolAvailabilitySlots';
import {
    canStudentBookSlotWithCourseHours,
    connectStudentLessonBookingAdjacentSlots,
    filterStudentLessonBookableSlots,
    formatStudentLessonBookingWeekRangeCompactLabel,
    isStudentLessonBookingNextWeekDisabled,
    isStudentLessonBookingPrevWeekDisabled,
    positionStudentLessonBookingOverlappingSlots,
} from './studentLessonBookingPage';
import { getMonday } from '~/utils/date/weeklyCalendarDates';

const slot: SchoolAvailabilitySlot = {
    instructorId: '11111111-1111-4111-8111-111111111111',
    instructorFirstName: 'Jan',
    instructorLastName: 'Kowalski',
    date: '2026-09-30',
    startTime: '10:00',
    endTime: '11:00',
};

describe('studentLessonBookingPage utils', () => {
    it('connects only touching slots for the same instructor on the same day', () => {
        const second = { ...slot, startTime: '11:00', endTime: '12:00' };
        const gap = { ...slot, startTime: '13:00', endTime: '14:00' };
        const nextInstructor = {
            ...slot,
            instructorId: 'other',
            startTime: '14:00',
            endTime: '15:00',
        };
        const nextDay = {
            ...nextInstructor,
            date: '2026-10-01',
            startTime: '15:00',
            endTime: '16:00',
        };
        const connected = connectStudentLessonBookingAdjacentSlots([
            nextDay,
            second,
            nextInstructor,
            slot,
            gap,
        ]);

        expect(connected).toEqual([
            { slot, joinsPrevious: false, joinsNext: true },
            { slot: second, joinsPrevious: true, joinsNext: false },
            { slot: gap, joinsPrevious: false, joinsNext: false },
            { slot: nextInstructor, joinsPrevious: false, joinsNext: false },
            { slot: nextDay, joinsPrevious: false, joinsNext: false },
        ]);
    });

    it('filters out past slots on the current day', () => {
        const now = new Date('2026-09-30T12:30:00');
        const filtered = filterStudentLessonBookableSlots(
            [
                slot,
                { ...slot, startTime: '13:00', endTime: '14:00' },
                { ...slot, date: '2026-09-29' },
            ],
            now,
        );

        expect(filtered).toHaveLength(1);
        expect(filtered[0]?.startTime).toBe('13:00');
    });

    it('allows selecting a full slot with a 30-minute final balance', () => {
        expect(
            canStudentBookSlotWithCourseHours(
                { remainingBookableMinutes: 30 },
                { startTime: '10:00', endTime: '11:00' },
            ),
        ).toBe(true);
    });

    it('formats week ranges across one or two months', () => {
        expect(
            formatStudentLessonBookingWeekRangeCompactLabel(
                new Date(2026, 9, 5),
            ),
        ).toBe('5–11 października');
        expect(
            formatStudentLessonBookingWeekRangeCompactLabel(
                new Date(2026, 8, 28),
            ),
        ).toBe('28 września – 4 października');
    });

    it('places overlapping instructors in separate lanes', () => {
        const positioned = positionStudentLessonBookingOverlappingSlots([
            slot,
            {
                ...slot,
                instructorId: '22222222-2222-4222-8222-222222222222',
                instructorFirstName: 'Anna',
            },
            {
                ...slot,
                instructorId: '33333333-3333-4333-8333-333333333333',
                startTime: '11:00',
                endTime: '12:00',
            },
        ]);

        expect(
            positioned.map(({ laneIndex, laneCount }) => ({
                laneIndex,
                laneCount,
            })),
        ).toEqual([
            { laneIndex: 0, laneCount: 2 },
            { laneIndex: 1, laneCount: 2 },
            { laneIndex: 0, laneCount: 1 },
        ]);
    });

    it('disables previous week navigation on the current week', () => {
        const today = new Date('2026-09-30T10:00:00');
        const currentWeek = getMonday(today);

        expect(isStudentLessonBookingPrevWeekDisabled(currentWeek, today)).toBe(
            true,
        );
        expect(isStudentLessonBookingNextWeekDisabled(currentWeek, today)).toBe(
            false,
        );
    });
});
