import { describe, expect, it } from 'vitest';
import type { CourseCreatePayload, CourseDetail } from '~/types/courses/course';
import { buildCoursePatchPayload } from './buildCoursePatchPayload';

const practical: CourseDetail = {
    id: 'course',
    schoolId: 'school',
    name: 'Kurs B',
    category: 'B',
    courseType: null,
    type: 'PRACTICAL',
    totalHours: 30,
    capacity: null,
    instructor: null,
};
const draft: CourseCreatePayload = {
    schoolId: 'school',
    name: 'Kurs B',
    category: 'B',
    kind: 'PRACTICAL',
    totalHours: 30,
};

describe('course edit changes', () => {
    it('guards only a changed name with its original value', () => {
        expect(
            buildCoursePatchPayload(practical, { ...draft, name: 'B2' }, ''),
        ).toEqual({ name: 'B2', expectedName: 'Kurs B' });
    });

    it('omits unchanged fields of practical and theory courses, including empty optional dates', () => {
        expect(buildCoursePatchPayload(practical, draft, '')).toEqual({});
        expect(
            buildCoursePatchPayload(
                { ...practical, type: 'THEORY_GROUP' },
                { ...draft, kind: 'THEORY_GROUP', theoryEndDate: null },
                '',
            ),
        ).toEqual({});
    });

    it('compares the resolved instructor profile and sends null when it is removed', () => {
        const assigned = {
            ...practical,
            instructor: { id: 'user', name: 'Jan Kowalski', avatarUrl: null },
        };

        expect(
            buildCoursePatchPayload(
                assigned,
                { ...draft, instructorId: 'profile' },
                'profile',
            ),
        ).toEqual({});
        expect(buildCoursePatchPayload(assigned, draft, 'profile')).toEqual({
            instructorId: null,
        });
    });

    it('clears theory fields when switching away from group theory', () => {
        expect(
            buildCoursePatchPayload(
                {
                    ...practical,
                    type: 'THEORY_GROUP',
                    capacity: 8,
                    theoryStartDate: '2026-09-10',
                    theoryEndDate: '2026-09-20',
                },
                draft,
                '',
            ),
        ).toEqual({
            kind: 'PRACTICAL',
            capacity: null,
            theoryStartDate: null,
            theoryEndDate: null,
        });
    });

    it('includes changed group settings when switching to group theory', () => {
        const settings = {
            kind: 'THEORY_GROUP' as const,
            capacity: 10,
            theoryStartDate: '2026-09-10',
            theoryEndDate: '2026-09-20',
        };

        expect(
            buildCoursePatchPayload(practical, { ...draft, ...settings }, ''),
        ).toEqual(settings);
    });
});
