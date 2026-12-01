import { describe, expect, it } from 'vitest';
import type { SchoolAvailabilitySlot } from '~/types/schools/schoolAvailabilitySlots';
import {
    buildSchoolDay,
    type SchoolDaySchedule,
} from './managerSchoolScheduleDay';

const anna = { id: 'one', firstName: 'Anna', lastName: 'Kowalska' };
const jan = { id: 'two', firstName: 'Jan', lastName: 'Kowalski' };
const date = '2026-07-13';
const now = Date.parse('2026-07-13T12:59:00Z');
const slot = (person = jan): SchoolAvailabilitySlot => ({
    instructorId: person.id,
    instructorFirstName: person.firstName,
    instructorLastName: person.lastName,
    date,
    startTime: '15:00',
    endTime: '16:00',
});
const schedule: SchoolDaySchedule = {
    instructors: [jan, anna],
    failedInstructorIds: [],
    items: [
        {
            id: 'crossing',
            kind: 'lesson',
            type: 'PRACTICE',
            status: 'SCHEDULED',
            startTime: '2026-07-12T21:30:00Z',
            endTime: '2026-07-12T22:30:00Z',
            instructor: anna,
        },
        {
            id: 'late',
            kind: 'lesson',
            type: 'PRACTICE',
            status: 'SCHEDULED',
            startTime: '2026-07-13T19:45:00Z',
            endTime: '2026-07-13T20:30:00Z',
            instructor: anna,
        },
    ],
};

describe('school day timeline', () => {
    it('clips a crossing lesson at Polish midnight, extends the shared axis and preserves an instructor with no lessons', () => {
        const day = buildSchoolDay(date, schedule, [slot()], now);

        expect(day.hours[0]).toBe('00:00');
        expect(day.hours.at(-1)).toBe('22:00');
        expect(
            day.columns.map((x) => [
                x.instructor.id,
                x.entries.map((entry) => entry.time),
            ]),
        ).toEqual([
            ['one', ['00:00–00:30', '21:45–22:30']],
            ['two', ['15:00–16:00']],
        ]);
    });
    it('exposes the original finished and future lessons to both day action layouts, excluding availability', () => {
        const day = buildSchoolDay(date, schedule, [slot()], now);
        const movable = day.columns.flatMap(({ entries }) =>
            entries.flatMap((entry) =>
                entry.actionLesson ? [entry.actionLesson] : [],
            ),
        );

        expect(movable).toEqual(schedule.items);
    });
    it('keeps options per instructor and spaces overlapping times in one column', () => {
        const shifted = { ...slot(), startTime: '15:30', endTime: '16:30' };
        const day = buildSchoolDay(
            date,
            schedule,
            [slot(), slot(anna), slot(), shifted],
            now,
        );

        expect(day.selectableSlots.map((s) => s.instructorId)).toEqual([
            'one',
            'two',
            'two',
        ]);
        expect(day.columns[1]?.entries.map((x) => [x.lane, x.lanes])).toEqual([
            [0, 2],
            [1, 2],
        ]);
    });
    it('omits past slots and never offers slots for a failed instructor', () => {
        const day = buildSchoolDay(
            date,
            { ...schedule, failedInstructorIds: [jan.id] },
            [slot(), { ...slot(anna), startTime: '14:30' }],
            now,
        );

        expect(day.selectableSlots).toEqual([]);
        expect(day.columns[1]?.failed).toBe(true);
    });
    it('shows vehicle conflicts in time order on mobile and in the instructor column without making them bookable', () => {
        const blocked: SchoolAvailabilitySlot = {
            ...slot(jan),
            endTime: '16:30',
            availability: 'blocked',
            reasonCode: 'NO_VEHICLE_FOR_FULL_SLOT',
        };
        const available: SchoolAvailabilitySlot = {
            ...slot(anna),
            startTime: '16:00',
            endTime: '17:30',
            availability: 'available',
        };
        const day = buildSchoolDay(
            date,
            schedule,
            [available, blocked],
            now,
            90,
        );

        expect(day.visibleSlots).toEqual([blocked, available]);
        expect(day.selectableSlots).toEqual([available]);
        expect(
            day.columns.find((column) => column.instructor.id === jan.id)
                ?.entries,
        ).toEqual([
            expect.objectContaining({ slot: blocked, time: '15:00–16:30' }),
        ]);
        expect(
            buildSchoolDay(date, schedule, [blocked], now, 60).visibleSlots,
        ).toEqual([]);
        expect(
            buildSchoolDay(
                date,
                schedule,
                [blocked],
                Date.parse('2026-07-13T13:00:00Z'),
            ).visibleSlots,
        ).toEqual([]);
        expect(
            buildSchoolDay(
                date,
                { ...schedule, failedInstructorIds: [jan.id] },
                [blocked],
                now,
            ).visibleSlots,
        ).toEqual([]);
    });
    it('shares the exact minute limit between the list and the grid', () => {
        const options = [slot(), { ...slot(), endTime: '16:30' }];
        const day = buildSchoolDay(date, schedule, options, now, 60);

        expect(day.selectableSlots).toEqual([options[0]]);
        expect(
            day.columns.flatMap((column) =>
                column.entries
                    .filter((entry) => entry.slot)
                    .map((entry) => entry.slot),
            ),
        ).toEqual([options[0]]);
        expect(
            buildSchoolDay(date, schedule, options, now, 30).selectableSlots,
        ).toEqual([]);
        expect(
            buildSchoolDay(date, schedule, options, now, 90).selectableSlots,
        ).toHaveLength(2);
    });
    it('uses elapsed hours across a Warsaw daylight-saving transition', () => {
        const day = buildSchoolDay(
            '2026-03-29',
            {
                ...schedule,
                items: [
                    {
                        ...schedule.items[0]!,
                        startTime: '2026-03-28T23:00:00Z',
                        endTime: '2026-03-29T03:00:00Z',
                    },
                ],
            },
            [],
            now,
        );

        expect(day.hours.slice(0, 4)).toEqual([
            '00:00',
            '01:00',
            '03:00',
            '04:00',
        ]);
    });
});
