import type { ScheduleLessonItem } from '~/types/schedule/schedule';

export function canRescheduleLesson(
    item: ScheduleLessonItem,
    now = Date.now(),
): boolean {
    return (
        (item.kind === undefined || item.kind === 'lesson') &&
        item.type === 'PRACTICE' &&
        isManagerLessonCancellable(item.status, item.startTime, now)
    );
}

export function isManagerLessonEditable(
    status: string,
    endTime: string,
    now = Date.now(),
): boolean {
    const end = Date.parse(endTime);

    return (
        status.trim().toUpperCase() === 'SCHEDULED' &&
        Number.isFinite(end) &&
        end > now
    );
}

export function isManagerLessonCancellable(
    status: string,
    startTime: string,
    now = Date.now(),
): boolean {
    const start = Date.parse(startTime);

    return (
        status.trim().toUpperCase() === 'SCHEDULED' &&
        Number.isFinite(start) &&
        start > now
    );
}

export function getManagerScheduleLessonAction(
    lesson: ScheduleLessonItem,
    now = Date.now(),
): 'reschedule' | 'no-show' | null {
    if (canRescheduleLesson(lesson, now)) return 'reschedule';

    const start = Date.parse(lesson.startTime);
    const end = Date.parse(lesson.endTime);

    if (
        (lesson.kind === 'lesson' || lesson.kind === undefined) &&
        lesson.type === 'PRACTICE' &&
        lesson.status === 'SCHEDULED' &&
        start < end &&
        end <= now
    )
        return 'no-show';

    return null;
}
