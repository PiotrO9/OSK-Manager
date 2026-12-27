import {
    mockCoursesDelete,
    mockCoursesGetById,
    mockCoursesListPayload,
    mockCoursesPatchInstructor,
    mockCoursesPatchDetails,
    mockCoursesPushCreate,
    mockInstructorQualifiedForCategory,
} from '~~/server/utils/courses/mockCoursesList';
import { mockInstructorBelongsToSchool } from '~~/server/utils/instructors/mockInstructorsList';
import type { BffCourseCreateBody } from './parseCourseCreateBody';
import type { BffCoursePatchInstructorBody } from './parseCoursePatchBody';

function dataSuccess(data: unknown): { success: true; data: unknown } {
    return { success: true, data };
}

export function bffMockCoursesDelete(id: string): { success: true } {
    if (!mockCoursesDelete(id)) {
        throw createError({ statusCode: 404, message: 'Kurs nie istnieje.' });
    }

    return { success: true };
}

export function bffMockCoursesList(schoolId: string): {
    success: true;
    data: unknown;
} {
    return dataSuccess(mockCoursesListPayload(schoolId));
}

export function bffMockCoursesGetById(id: string): {
    success: true;
    data: unknown;
} {
    const course = mockCoursesGetById(id);

    if (!course) {
        throw createError({
            statusCode: 404,
            message: 'Kurs nie istnieje.',
        });
    }

    return dataSuccess({ course });
}

export function bffMockCoursesCreate(body: BffCourseCreateBody): {
    success: true;
    data: unknown;
} {
    const instructorId = body.instructorId;

    if (typeof instructorId === 'string' && instructorId.length > 0) {
        if (!mockInstructorBelongsToSchool(body.schoolId, instructorId)) {
            throw createError({
                statusCode: 400,
                message:
                    'Wybrany instruktor nie jest przypisany do tej szkoły jazdy.',
            });
        }

        if (
            !mockInstructorQualifiedForCategory(
                body.schoolId,
                instructorId,
                body.category,
            )
        ) {
            throw createError({
                statusCode: 400,
                message: 'Instructor is not qualified for this course category',
            });
        }
    }

    const created = mockCoursesPushCreate(body.schoolId, {
        name: body.name,
        category: body.category,
        kind: body.kind,
        totalHours: body.totalHours,
        capacity:
            body.kind === 'THEORY_GROUP'
                ? body.capacity !== undefined
                    ? body.capacity
                    : null
                : null,
        theoryStartDate:
            body.kind === 'THEORY_GROUP'
                ? (body.theoryStartDate ?? null)
                : null,
        theoryEndDate:
            body.kind === 'THEORY_GROUP' ? (body.theoryEndDate ?? null) : null,
        instructorId:
            typeof instructorId === 'string' && instructorId.length > 0
                ? instructorId
                : null,
    });

    return dataSuccess(created);
}

export function bffMockCoursesPatch(
    id: string,
    record: BffCoursePatchInstructorBody,
): { success: true; data: unknown } {
    const existing = mockCoursesGetById(id);

    if (!existing)
        throw createError({ statusCode: 404, message: 'Kurs nie istnieje.' });

    if (record.name !== undefined && existing.name !== record.expectedName)
        throw createError({
            statusCode: 409,
            message: 'Nazwa kursu zmieniła się od otwarcia formularza.',
        });

    if (record.instructorId) {
        if (
            !mockInstructorBelongsToSchool(
                existing.schoolId,
                record.instructorId,
            )
        ) {
            throw createError({
                statusCode: 400,
                message:
                    'Wybrany instruktor nie jest przypisany do szkoły tego kursu.',
            });
        }

        if (
            !mockInstructorQualifiedForCategory(
                existing.schoolId,
                record.instructorId,
                record.category ?? existing.category,
            )
        ) {
            throw createError({
                statusCode: 400,
                message: 'Instructor is not qualified for this course category',
            });
        }
    }

    const detailPatch = {
        ...(record.name !== undefined ? { name: record.name } : {}),
        ...(record.category !== undefined ? { category: record.category } : {}),
        ...(record.kind !== undefined ? { type: record.kind } : {}),
        ...(record.totalHours !== undefined
            ? { totalHours: record.totalHours }
            : {}),
        ...(record.capacity !== undefined ? { capacity: record.capacity } : {}),
        ...(record.theoryStartDate !== undefined
            ? { theoryStartDate: record.theoryStartDate }
            : {}),
        ...(record.theoryEndDate !== undefined
            ? { theoryEndDate: record.theoryEndDate }
            : {}),
    };

    if (
        Object.keys(detailPatch).length &&
        !mockCoursesPatchDetails(id, detailPatch)
    ) {
        throw createError({ statusCode: 404, message: 'Kurs nie istnieje.' });
    }

    if (!('instructorId' in record)) return bffMockCoursesGetById(id);

    const patchResult = mockCoursesPatchInstructor(
        id,
        record.instructorId as string | null,
    );

    if (patchResult.outcome === 'course_not_found') {
        throw createError({
            statusCode: 404,
            message: 'Kurs nie istnieje.',
        });
    }

    if (patchResult.outcome === 'instructor_not_in_school') {
        throw createError({
            statusCode: 400,
            message:
                'Wybrany instruktor nie jest przypisany do szkoły tego kursu.',
        });
    }

    if (patchResult.outcome === 'instructor_not_qualified') {
        throw createError({
            statusCode: 400,
            message: 'Instructor is not qualified for this course category',
        });
    }

    return dataSuccess({ course: patchResult.course });
}
