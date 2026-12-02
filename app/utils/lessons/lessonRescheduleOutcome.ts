import type { ManagerLessonDetail } from '~/types/lessons/managerLesson';

type LessonPeriod = Pick<ManagerLessonDetail, 'startTime' | 'endTime'>;
type LessonState = Pick<
    ManagerLessonDetail,
    | 'startTime'
    | 'endTime'
    | 'status'
    | 'vehicleId'
    | 'instructorId'
    | 'studentId'
    | 'courseId'
>;

function samePeriod(left: LessonPeriod, right: LessonPeriod): boolean {
    return (
        Date.parse(left.startTime) === Date.parse(right.startTime) &&
        Date.parse(left.endTime) === Date.parse(right.endTime)
    );
}

export function classifyLessonRescheduleOutcome({
    original,
    current,
    requested,
    conflict,
}: {
    original: LessonState;
    current: LessonState;
    requested: LessonPeriod;
    conflict: boolean;
}): 'moved' | 'changed' | 'conflict' | 'unchanged' {
    const sameResources =
        current.vehicleId === original.vehicleId &&
        current.instructorId === original.instructorId &&
        current.studentId === original.studentId &&
        current.courseId === original.courseId;

    if (
        !conflict &&
        sameResources &&
        current.status === 'SCHEDULED' &&
        samePeriod(current, requested)
    )
        return 'moved';

    if (
        !sameResources ||
        current.status !== original.status ||
        !samePeriod(current, original)
    )
        return 'changed';

    return conflict ? 'conflict' : 'unchanged';
}
