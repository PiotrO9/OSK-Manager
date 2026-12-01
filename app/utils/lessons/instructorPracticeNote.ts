import type { ScheduleLessonItem } from '~/types/schedule/schedule';

export function canOpenInstructorPracticeNote(
    lesson: ScheduleLessonItem,
    now: Date,
): boolean {
    return (
        lesson.kind === 'lesson' &&
        lesson.type === 'PRACTICE' &&
        (lesson.status === 'COMPLETED' ||
            (lesson.status === 'SCHEDULED' &&
                Date.parse(lesson.startTime) > now.getTime()))
    );
}
