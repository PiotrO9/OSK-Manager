import { describe, expect, it } from 'vitest';
import {
    buildManagerLessonBookingSubmitBody,
    filterManagerLessonBookingQualifiedInstructors,
    filterManagerLessonBookingCourses,
    formatManagerLessonBookingSlotWhenLabel,
    readManagerLessonBookingFetchStatusCode,
} from '~/utils/lessons/managerLessonBookingDialog';
import type { InstructorListItem } from '~/types/instructors/instructor';
import type {
    LessonBookingSlotContext,
    StudentCourseWithKind,
} from '~/types/lessons/lessonBooking';

const slotCtx: LessonBookingSlotContext = {
    date: '2026-06-26',
    startTime: '09:00',
    endTime: '10:00',
    schoolId: 'school-1',
    availableInstructors: [
        { id: 'instructor-a', firstName: 'Anna', lastName: 'Nowak' },
        { id: 'instructor-b', firstName: 'Jan', lastName: 'Kowalski' },
    ],
};

const practicalCourse: StudentCourseWithKind = {
    id: 'course-1',
    name: 'Kurs B',
    category: 'B',
    status: 'ACTIVE',
    kind: 'PRACTICAL',
};

describe('manager lesson booking dialog helpers', () => {
    it('formats the Polish calendar day and slot times, retaining raw dates when needed', () => {
        expect(formatManagerLessonBookingSlotWhenLabel(slotCtx)).toBe(
            'piątek, 26 czerwca 2026, 09:00–10:00',
        );
        expect(formatManagerLessonBookingSlotWhenLabel(null)).toBe('');
        expect(
            formatManagerLessonBookingSlotWhenLabel({
                ...slotCtx,
                date: 'brak-daty',
            }),
        ).toBe('brak-daty, 09:00–10:00');
    });

    it('filters booking courses to practical, extra, and unknown kind', () => {
        expect(
            filterManagerLessonBookingCourses([
                practicalCourse,
                { ...practicalCourse, id: 'course-2', kind: 'EXTRA' },
                { ...practicalCourse, id: 'course-3', kind: null },
                { ...practicalCourse, id: 'course-4', kind: 'THEORY_GROUP' },
            ]),
        ).toEqual([
            practicalCourse,
            { ...practicalCourse, id: 'course-2', kind: 'EXTRA' },
            { ...practicalCourse, id: 'course-3', kind: null },
        ]);
    });

    it('keeps only instructors qualified for the selected course category', () => {
        function instructor(
            id: string,
            firstName: string,
            code?: string,
        ): InstructorListItem {
            return {
                id,
                firstName,
                lastName: 'Nowak',
                email: '',
                avatarUrl: null,
                qualifiedCourseTypes:
                    code === undefined
                        ? undefined
                        : [{ id: 'course-type', code, name: 'Kategoria' }],
            };
        }

        const instructors = [
            instructor('first', 'Anna', ' B '),
            instructor('other-category', 'Adam', 'A'),
            instructor('lowercase', 'Maria', 'b'),
            instructor('no-qualifications', 'Ewa'),
            instructor('empty-code', 'Ela', ' '),
            instructor('substitute', 'Jan', 'B'),
        ];
        const filter = (selectedCourse: StudentCourseWithKind | null) =>
            filterManagerLessonBookingQualifiedInstructors({
                selectedCourse,
                schoolInstructors: instructors,
            });

        expect(filter({ ...practicalCourse, category: ' B ' })).toEqual([
            { id: 'first', firstName: 'Anna', lastName: 'Nowak' },
            { id: 'substitute', firstName: 'Jan', lastName: 'Nowak' },
        ]);
        expect(
            filter({ ...practicalCourse, category: 'b' }).map(({ id }) => id),
        ).toEqual(['lowercase']);
        expect(filter({ ...practicalCourse, category: ' ' })).toEqual([]);
        expect(filter(null)).toEqual([]);
    });

    it('builds the lesson create payload from selected ids and slot context', () => {
        expect(
            buildManagerLessonBookingSubmitBody({
                slotCtx,
                studentUserId: 'student-1',
                courseId: 'course-1',
                instructorId: 'instructor-a',
                vehicleId: 'vehicle-1',
            }),
        ).toMatchObject({
            ok: true,
            body: {
                courseId: 'course-1',
                studentId: 'student-1',
                instructorId: 'instructor-a',
                lessonType: 'PRACTICE',
                vehicleId: 'vehicle-1',
            },
        });
    });

    it('extracts conflict status code from fetch-like errors', () => {
        expect(
            readManagerLessonBookingFetchStatusCode({ statusCode: 409 }),
        ).toBe(409);
        expect(
            readManagerLessonBookingFetchStatusCode(new Error('x')),
        ).toBeUndefined();
    });
});
