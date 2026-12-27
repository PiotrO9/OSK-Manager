import type {
    CourseDetail,
    CourseCreatePayload,
    CoursePatchPayload,
} from '~/types/courses/course';

export function buildCoursePatchPayload(
    current: CourseDetail,
    payload: CourseCreatePayload,
    initialInstructorId: string,
): CoursePatchPayload {
    const changes: CoursePatchPayload = {};

    if (payload.name !== current.name) {
        changes.name = payload.name;
        changes.expectedName = current.name;
    }

    if (payload.category !== current.category)
        changes.category = payload.category;

    if (payload.kind !== current.type) changes.kind = payload.kind;

    if (payload.totalHours !== current.totalHours)
        changes.totalHours = payload.totalHours;

    if ((payload.instructorId ?? null) !== (initialInstructorId || null)) {
        changes.instructorId = payload.instructorId ?? null;
    }

    if (payload.kind === 'THEORY_GROUP') {
        const capacity = payload.capacity ?? null;

        if (capacity !== current.capacity) changes.capacity = capacity;

        const startDate = payload.theoryStartDate ?? null;

        if (startDate !== (current.theoryStartDate ?? null))
            changes.theoryStartDate = startDate;

        const endDate = payload.theoryEndDate ?? null;

        if (endDate !== (current.theoryEndDate ?? null))
            changes.theoryEndDate = endDate;
    } else if (current.type === 'THEORY_GROUP') {
        changes.capacity = null;
        changes.theoryStartDate = null;
        changes.theoryEndDate = null;
    }

    return changes;
}
